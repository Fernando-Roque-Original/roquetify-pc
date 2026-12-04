"""O `(10)` — AS TRES CONDICOES DO `deveRodar()`, uma a uma.

***O ultimo elo, no `visualizador-runtime.mjs`:***

    L186  function deveRodar() {
    L188    return Boolean(pref.ligado) && Boolean(estaVisivel?.()) && Boolean(estaTocando?.());
          }

    L113  if (!deveRodar?.()) { … }        <<< no ARRANQUE, desiste
    L132  id = agendar(passo, INTERVALO_MS)

> ***"O laco so arranca se as TRES forem verdadeiras no instante do `sincronizar()`.
> *E o `sincronizar()` so corre nos eventos `play`/`pause`/`ended`, e nos botoes."***

***Esta sonda mede as tres - e diz QUAL e falsa.***

***E mede o `vitrine.estaAberta()`, que e a que eu suspeito.***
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

CONDICOES = """(function(){
  var a = document.getElementById('audio-player');
  var v = document.getElementById('vitrine');
  return JSON.stringify({
    // **1. `pref.ligado`** - o `body` e a preferencia.
    ligadoNoBody: document.body.dataset.visualizador || '(sem)',
    // **2. `estaVisivel`** - a vitrine aberta.
    vitrineHidden: v ? v.hidden : '(sem vitrine)',
    bodyVitrine: document.body.dataset.vitrine || '(sem)',
    // **3. `estaTocando`** - o `!a.paused && !a.ended`.
    som: a ? { paused: a.paused, ended: a.ended, currentTime: Math.round(a.currentTime * 100) / 100,
               readyState: a.readyState } : '(sem audio)',
    // **E o laco: o canvas muda entre duas leituras?** *Se o laco corre, o desenho muda.*
    canvasAntes: (function(){
      var c = document.getElementById('vitrine-visualizador');
      if (!c || c.width < 2) return '(vazio)';
      try {
        var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        var s = 0;
        for (var i = 3; i < d.length; i += 64) s += d[i];
        return s;
      } catch (e) { return '** ' + String(e).slice(0, 30); }
    })()
  }, null, 1);
})()"""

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

print("=" * 96)
print("  (10) AS TRES CONDICOES DO `deveRodar()`")
print("=" * 96)

print("\n  A. ANTES de tudo:")
print("  " + str(ev(CONDICOES)))

print("\n  B. ponho a musica a tocar:")
ev("(function(){ var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle'); "
   "if (b) b.click(); return 1; })()")
time.sleep(4.0)
print("  " + str(ev(CONDICOES)))

print("\n  C. e abro a vitrine:")
ev("(function(){ if (document.getElementById('vitrine').hidden) "
   "document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)
print("  " + str(ev(CONDICOES)))

print("\n  D. e ligo o visualizador:")
ev("(function(){ if (document.body.dataset.visualizador !== 'ligado') "
   "document.getElementById('vtr-visual-ligar').click(); return 1; })()")
time.sleep(2.5)
print("  " + str(ev(CONDICOES)))

print("\n  E. e espero 3s, para ver se o laco mexe o canvas:")
ant = ev("""(function(){
  var c = document.getElementById('vitrine-visualizador');
  if (!c || c.width < 2) return -1;
  var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  var s = 0; for (var i = 3; i < d.length; i += 64) s += d[i];
  return s;
})()""")
time.sleep(3.0)
dep = ev("""(function(){
  var c = document.getElementById('vitrine-visualizador');
  if (!c || c.width < 2) return -1;
  var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  var s = 0; for (var i = 3; i < d.length; i += 64) s += d[i];
  return s;
})()""")
print(f"  a soma dos alfas: antes ** {ant} ** -> depois ** {dep} **")
print(f"  ** o laco esta a desenhar? {'SIM' if ant != dep else '** NAO — o canvas nao muda'}")

print()
print("  --- PROVA NEGATIVA ---")
print("    - a soma dos alfas pode ser igual com desenhos diferentes (pouco provavel)")
print("    - e nao instrumentei o `requestAnimationFrame` para contar os quadros")
ws.close()
