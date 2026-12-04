"""O `(6)` — *quais das faixas DELE tem letra, e qual nao.*

***A pergunta que decide o defeito:***

    *se o LRCLIB tem a letra de «Pos (Ao Vivo)», entao o defeito e NOSSO.*
    *se nao tem, entao o defeito e a MENSAGEM — que nao diz porque nem o que fazer.*

***E esta sonda responde com dados, uma faixa de cada vez.***
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from websocket import create_connection

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=60,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
c = {"n": 0}
resp = {}


def ler():
    while True:
        try:
            m = json.loads(ws.recv())
        except Exception:
            return
        if "id" in m:
            resp[m["id"]] = m


threading.Thread(target=ler, daemon=True).start()


def cmd(met, **p):
    c["n"] += 1
    i = c["n"]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    fim = time.time() + 90
    while time.time() < fim:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x, esperar=False):
    p = {"expression": x, "returnByValue": True, "userGesture": True}
    if esperar:
        p["awaitPromise"] = True
    r = cmd("Runtime.evaluate", **p)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        return "** " + str((e.get("exception") or {}).get("description", ""))[:120]
    v = (res.get("result") or {}).get("value")
    return "** NONE" if v is None else v


cmd("Runtime.enable")

print("=" * 100, flush=True)
print("  O `(6)` — A LETRA, FAIXA A FAIXA", flush=True)
print("=" * 100, flush=True)

# **A FILA dele, com titulo e artista, como o `pedirLetra` os monta.**
fila = ev("""JSON.stringify((function(){
  var out = [];
  /** ** a fila do `#queue-panel`, e os cartoes da vitrine ** */
  var ns = document.querySelectorAll('#queue-panel .queue-item, .vitrine-fila button, .album-card');
  ns.forEach(function(e){
    var t = e.querySelector('strong, .queue-name, .album-title, .track-name');
    var a = e.querySelector('span, .queue-artist, .album-artist, .track-artist');
    var nome = t ? t.textContent.trim() : '';
    if (!nome) return;
    out.push({ titulo: nome.slice(0, 44), artista: a ? a.textContent.trim().split('·')[0].trim().slice(0, 30) : '' });
  });
  /** ** E deduplico. ** */
  var vistos = {}, unicos = [];
  out.forEach(function(o){ var k = o.titulo + '|' + o.artista; if (!vistos[k]) { vistos[k] = 1; unicos.push(o); } });
  return unicos.slice(0, 10);
})())""")

if not fila or not fila.startswith("["):
    print(f"  ** nao consegui ler a fila: {fila}", flush=True)
else:
    itens = json.loads(fila)
    print(f"\n  a fila tem {len(itens)} faixas distintas. A consultar uma a uma:\n", flush=True)
    com = 0
    sem = 0
    for o in itens:
        termo = urllib.parse.urlencode({
            "track": o["titulo"], "artist": o["artista"], "album": "", "duration": "0",
        })
        x = ("(async function(){ try { var r = await fetch(" + json.dumps("/api/lyrics?" + termo) + ");"
             " var t = await r.text(); var d=null; try { d = JSON.parse(t); } catch(e){}"
             " return JSON.stringify({ s: r.status, letra: d ? !!d.lyrics : null,"
             " sin: d && d.lyrics ? !!d.lyrics.syncedLyrics : null,"
             " ins: d && d.lyrics ? !!d.lyrics.instrumental : null });"
             " } catch(e) { return '** ' + e.message.slice(0,60); } })()")
        r = ev(x, esperar=True)
        marca = "  "
        if r and r.startswith("{"):
            d = json.loads(r)
            if d.get("letra"):
                com += 1
                marca = "OK"
            else:
                sem += 1
                marca = "** SEM **"
        print(f"    {marca:10} {o['titulo'][:34]:36} {o['artista'][:22]:24} -> {str(r)[:70]}", flush=True)

    print(f"\n  ** com letra: {com} **  ·  ** sem letra: {sem} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - a duracao vai a `0`: o LRCLIB aceita, mas uma letra pode nao casar por causa dela", flush=True)
print("    - e isto nao prova que a letra NAO existe: prova o que ESTA consulta devolve", flush=True)
ws.close()
