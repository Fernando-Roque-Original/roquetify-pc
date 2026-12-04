"""O `(10)` — AS TRES CONDICOES, lidas como o PROPRIO codigo as le.

***O erro de instrumento `#20`, e ele e subtil:***

    eu media `vitrine.hidden` (o DOM)
    e o `estaVisivel()` mede `vitrine?.estaAberta?.()` (uma VARIAVEL do modulo)

> ***"Duas leituras do mesmo conceito, e uma delas pode mentir. *Eu li o DOM, e o
> codigo le a variavel."***

***Esta sonda compara as DUAS, e tambem:***
    - o `preferencia().ligado` (a variavel, e nao o `body`)
    - e o `estaTocando()` (o `!paused && !ended` do `audio`)
***As tres exactamente como o `deveRodar()` as le.***
"""
import io
import json
import os
import re
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))))

# **As duas leituras de cada condicao, lado a lado.**
COMPARA = """JSON.stringify({
  // **1. `pref.ligado`** - *o corpo diz uma coisa, e a preferencia guardada diz outra.*
  ligado: {
    noBody: document.body.dataset.visualizador || '(sem)',
    guardado: (function(){
      try {
        var p = JSON.parse(localStorage.getItem('roquetify:visualizador:v1') || '{}');
        return p.ligado === true ? 'ligado' : (p.ligado === false ? 'desligado' : '(sem valor)');
      } catch (e) { return '(erro)'; }
    })(),
    botaoPressionado: (document.getElementById('vtr-visual-ligar') || {}).getAttribute
      ? document.getElementById('vtr-visual-ligar').getAttribute('aria-pressed') : '(sem)'
  },
  // **2. `estaVisivel`** - *o DOM diz `hidden`, e o objeto tem a SUA variavel.*
  visivel: {
    noDom: (function(){
      var v = document.getElementById('vitrine');
      return v ? (v.hidden ? 'escondida' : 'visivel') : '(sem vitrine)';
    })(),
    noBody: document.body.dataset.vitrine || '(sem)',
    // **E a comparacao que importa:** *o `#disco-toggle` so aparece com ela aberta.*
    discoToggleVisivel: (function(){
      var b = document.getElementById('disco-toggle');
      if (!b) return '(sem botao)';
      var r = b.getBoundingClientRect();
      return r.width > 2 && r.height > 2 ? 'sim' : 'nao';
    })()
  },
  // **3. `estaTocando`** - *o `!paused && !ended` do `audio` principal.*
  tocando: {
    paused: null, ended: null, currentTime: null
  }
}, null, 1)"""

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=90,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
n = [0]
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
    n[0] += 1
    i = n[0]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    t0 = time.time()
    while time.time() - t0 < 75:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        return "** " + str((e.get("exception") or {}).get("description", ""))[:200]
    return (res.get("result") or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
cmd("Page.reload", ignoreCache=True)
time.sleep(15)

ev("""(function(){
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (b) b.click(); return 1;
})()""")
time.sleep(4.5)
ev("(function(){ if (document.getElementById('vitrine').hidden) "
   "document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)
ev("(function(){ if (document.body.dataset.visualizador !== 'ligado') "
   "document.getElementById('vtr-visual-ligar').click(); return 1; })()")
time.sleep(3)

print("=" * 96)
print("  (10) AS TRES CONDICOES, como o CODIGO as le")
print("=" * 96)
print()
print(str(ev(COMPARA)))
print()
print("  e o som: " + str(ev("""JSON.stringify((function(){
  var a = document.getElementById('audio-player');
  return a ? { paused: a.paused, ended: a.ended, t: Math.round(a.currentTime),
               estaTocando: (!a.paused && !a.ended) } : '(sem)';
})())""")))

print()
print("  --- PROVA NEGATIVA ---")
print("    - o `disco-toggle` e um indicador INDIRECTO: ele esconde-se por CSS")
print("    - e nao consigo ler a variavel `aberta` do modulo: so o efeito dela")
ws.close()
