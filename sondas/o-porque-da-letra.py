"""O `(6)` — PORQUE E QUE UMA FAIXA TEM LETRA E OUTRA NAO.

***O operador escreveu: «nenhuma letra encontrada».***

***E o print dele mostra a vitrine com «Pos (Ao Vivo)» e a mensagem
«Nenhuma letra encontrada para esta faixa».***

***Mas na ronda seguinte, «Cadeira Cativa (Ao Vivo)» tinha letra — *onze linhas
sincronizadas.***

> ***"Logo nao e «a letra nao funciona»: *e «a letra nao existe para ALGUMAS
> faixas» — *e a pergunta e **quais**, e **porque**."***

***Esta sonda pergunta a API `/api/lyrics` diretamente, com os metadados de cada
faixa, e compara as duas respostas.***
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
print("  O `(6)` — O QUE O `/api/lyrics` RESPONDE A CADA FAIXA", flush=True)
print("=" * 100, flush=True)

# **As faixas da FILA, com os metadados que o `pedirLetra` usa.**
FAIXAS = ev("""JSON.stringify((function(){
  var f = [];
  document.querySelectorAll('.queue-item, .track-row, .album-card').forEach(function(e){
    var t = (e.querySelector('strong, .track-name, .album-title') || {}).textContent;
    if (t) f.push(t.trim().slice(0, 40));
  });
  return f.slice(0, 10);
})())""")
print(f"\n  as faixas que a tela mostra: {FAIXAS}", flush=True)

# **A que esta a tocar agora, com os metadados completos.**
atual = ev("""JSON.stringify((function(){
  var a = document.getElementById('audio-player');
  return { titulo: (document.getElementById('player-title')||{}).textContent,
           artista: (document.getElementById('player-artist')||{}).textContent,
           duracao: a && isFinite(a.duration) ? Math.round(a.duration) : 0,
           estado: (document.getElementById('lyrics-status')||{}).textContent };
})())""")
print(f"\n  a faixa a tocar: {atual}", flush=True)

if atual and atual.startswith("{"):
    o = json.loads(atual)
    if o.get("titulo") and o["titulo"] != "Nenhuma faixa":
        # **A consulta, montada como o `app.js` a monta.**
        termo = urllib.parse.urlencode({
            "track": o["titulo"], "artist": (o.get("artista") or "").split("·")[0].strip(),
            "album": "", "duration": str(o.get("duracao") or 0),
        })
        url = "/api/lyrics?" + termo
        x = "(async function(){ try { var r = await fetch(" + json.dumps(url) + ");" \
            " var t = await r.text(); var d=null; try { d = JSON.parse(t); } catch(e){}" \
            " return JSON.stringify({ status: r.status, temLetra: d ? !!d.lyrics : null," \
            " synced: d && d.lyrics ? !!d.lyrics.syncedLyrics : null," \
            " plain: d && d.lyrics ? !!d.lyrics.plainLyrics : null," \
            " instrumental: d && d.lyrics ? d.lyrics.instrumental : null," \
            " inicio: t.slice(0,140) }); } catch(e) { return '** ' + e.message.slice(0,80); } })()"
        print(f"\n  a consulta montada: `{termo}`", flush=True)
        print(f"  a resposta: {ev(x, esperar=True)}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - isto consulta a API UMA vez, com os metadados da tela", flush=True)
print("    - nao prova que o LRCLIB nao tem a letra: prova o que ESTA consulta devolve", flush=True)
ws.close()
