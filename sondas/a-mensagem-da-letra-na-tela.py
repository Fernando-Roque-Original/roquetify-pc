"""O `(6)` — *a mensagem NOVA, na tela, na faixa que nao tem letra.*

***O `(6)` esta corrigido no codigo: *a mensagem passa a distinguir `404` de falha.***

***E esta sonda poe a faixa «Pos (Ao Vivo)» — *a unica das dez que da `404` — *e le
o que a vitrine DIZ.***

> ***"Uma mensagem que existe no codigo e nao se le e o defeito do `#73` outra vez."***
"""
import json
import threading
import time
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
print("  O `(6)` — A MENSAGEM, NA TELA", flush=True)
print("=" * 100, flush=True)

# **PASSO 1: abro a vitrine. PASSO 2: confirmo.**
ev("(function(){ var v=document.getElementById('vitrine'); if (v && v.hidden) {"
   " var b=document.getElementById('vitrine-toggle'); if (b) b.click(); } return 1; })()")
time.sleep(2.5)
aberta = ev("(function(){ var v=document.getElementById('vitrine');"
            " return v ? (!v.hidden && getComputedStyle(v).display !== 'none') : false; })()")
print(f"\n  PASSO 2 — a vitrine aberta? ** {aberta} **", flush=True)

if not aberta:
    print("  ** nao abriu: nao meco nada.", flush=True)
else:
    # **PASSO 3: ponho a faixa que da `404`, pelo `id` dela na fila.**
    trocou = ev("""(function(){
      var alvo = null;
      document.querySelectorAll('#queue-panel .queue-item, .vitrine-fila button').forEach(function(e){
        var t = (e.textContent || '');
        if (!alvo && t.indexOf('Pós (Ao Vivo)') >= 0) alvo = e;
      });
      if (!alvo) return 'nao achei a faixa na fila';
      var b = alvo.querySelector('button') || alvo;
      b.click();
      return 'cliquei';
    })()""")
    print(f"  PASSO 3 — trocar para «Pós (Ao Vivo)»: ** {trocou} **", flush=True)
    time.sleep(7)

    # **PASSO 4: leio o que a vitrine DIZ, e o que o painel diz.**
    print("\n  PASSO 4 — o que a tela diz agora:", flush=True)
    LEITURA = (
        "JSON.stringify((function(){"
        " var st = document.getElementById('lyrics-status');"
        " var a = document.getElementById('audio-player');"
        " return { aTocar: (document.getElementById('player-title')||{}).textContent,"
        " duracao: a && isFinite(a.duration) ? Math.round(a.duration) : 0,"
        " estadoDaLETRA: st ? st.textContent : '(sem #lyrics-status)',"
        " linhasNaVitrine: document.querySelectorAll('#vitrine-letra .lyrics-line').length };"
        " })())"
    )
    print("  " + str(ev(LEITURA)), flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - se a fila nao tiver a faixa, a sonda diz e nao inventa", flush=True)
print("    - e a mensagem pode vir do PAINEL e nao da vitrine: os dois usam o mesmo `lyricsStatus`", flush=True)
ws.close()
