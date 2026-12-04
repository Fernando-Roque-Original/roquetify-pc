"""O `(10)` — O DIAGNOSTICO NOVO: `Roquetify.visualizador().motivo`.

***O que eu acrescentei:***

    motivoDoVisualizador  ... guarda a razao quando o `pendurar` falha
    Roquetify.visualizador()  ... expoe: temNo, temContextoProprio, motivo, canvas

> ***"Um `catch` vazio esconde exactamente o que eu preciso. *E foi por isso que
> eu andei seis rondas a adivinhar."***

***Esta sonda: ***
    1. poe uma faixa a tocar (e CONFIRMA `currentTime > 0`)
    2. abre a vitrine, liga o visualizador
    3. ** le o `motivo` **
    4. e mede a coroa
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

DIAG = """JSON.stringify({
  som: (function(){
    var a = document.getElementById('audio-player');
    return a ? { paused: a.paused, currentTime: Math.round(a.currentTime*100)/100,
                 readyState: a.readyState } : '(sem audio)';
  })(),
  visualizador: (globalThis.Roquetify && globalThis.Roquetify.visualizador)
    ? globalThis.Roquetify.visualizador() : '(sem funcao)',
  coroa: (function(){
    var c = document.getElementById('vitrine-visualizador');
    if (!c || c.width < 2) return '(canvas vazio)';
    try {
      var d = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      var t = 0, n = 0;
      for (var i = 3; i < d.length; i += 16) { n++; if (d[i] > 8) t++; }
      return { amostras: n, comTinta: t };
    } catch (e) { return '** ' + String(e).slice(0, 40); }
  })()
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

print("  1. a tocar uma faixa:")
ev("""(function(){
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (b) b.click();
  return 1;
})()""")
time.sleep(4.5)

print("  2. a abrir a vitrine e a ligar o visualizador:")
ev("(function(){ if (document.getElementById('vitrine').hidden) "
   "document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)
ev("(function(){ if (document.body.dataset.visualizador !== 'ligado') "
   "document.getElementById('vtr-visual-ligar').click(); return 1; })()")
time.sleep(3.0)

print()
print("=" * 96)
print("  (10) O DIAGNOSTICO")
print("=" * 96)
print()
print(str(ev(DIAG)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - o `motivo` so aparece depois de uma falha: se for `null`, nao falhou")
print("    - e o `amostrasDoPrimeiroQuadro` e lido uma vez, nao a cada quadro")
ws.close()
