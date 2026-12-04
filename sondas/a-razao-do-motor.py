"""O `(10)` — A CAUSA. E a app ja a DIZ: `motorDeCrossfade.motivo`.

***MEDIDO em 22/10/2026:***

    o canvas ... 464x464, display block, visivel
    o body ..... visualizador ** ligado **
    a musica ... ** a tocar ** (paused=false)
    e a tinta .. ** 0 ** em ** 53824 ** amostras

> ***"Tres das quatro condicoes passam. *A que falha e a `fonte()` - *que depende do
> `pendurarOVisualizadorNoGrafo()`, que depende do `motorDeCrossfade.contexto`."***

***E o `app.js` L7555 EXPoe A RAZAO:***

    motivo: motorDeCrossfade.motivo

***A app ja me diz PORQUE falhou - *e eu andei a adivinhar por deducao.***

***Esta sonda pergunta-lhe.***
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

PERGUNTA = """(function(){
  var out = {};
  // **1. Quantos `<audio>` existem, e o que cada um esta a fazer.**
  out.audios = [];
  document.querySelectorAll('audio').forEach(function(a, i){
    out.audios.push({
      i: i, id: a.id || '(sem)',
      src: String(a.currentSrc || a.src || '').slice(0, 60),
      paused: a.paused, muted: a.muted, volume: a.volume,
      // **E se ele ja tem uma fonte de media elemento ligada.**
      temFonte: !!a.__ligado
    });
  });
  // **2. E o motor de crossfade - se ele estiver exposto.**
  var m = globalThis.__motorDeCrossfade || globalThis.motorDeCrossfade;
  out.motor = m ? {
    disponivel: m.disponivel,
    motivo: m.motivo,
    temContexto: !!m.contexto
  } : '(nao exposto no window)';
  // **3. E procuro qualquer pista do diagnostico do app.**
  out.diagnostico = (typeof globalThis.diagnosticoDoAudio === 'function')
    ? globalThis.diagnosticoDoAudio()
    : '(sem funcao de diagnostico)';
  // **4. O estado do visualizador.**
  out.visualizador = {
    body: document.body.dataset.visualizador || '(sem)',
    canvasVisivel: (function(){
      var c = document.getElementById('vitrine-visualizador');
      if (!c) return '(sem canvas)';
      var r = c.getBoundingClientRect();
      return Math.round(r.width) + 'x' + Math.round(r.height);
    })()
  };
  // **5. E o AudioContext: existe algum?**
  out.temAudioContext = typeof AudioContext !== 'undefined' || typeof webkitAudioContext !== 'undefined';
  return JSON.stringify(out, null, 1);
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

ev("(function(){ if (document.getElementById('vitrine').hidden) "
   "document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)
ev("(function(){ var b=document.getElementById('vtr-visual-ligar'); "
   "if (document.body.dataset.visualizador !== 'ligado') b.click(); return 1; })()")
time.sleep(2)

print("=" * 96)
print("  (10) A CAUSA — e a app ja a DIZ")
print("=" * 96)
print()
print(str(ev(PERGUNTA)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - o motor pode nao estar no `window`: nesse caso leio `(nao exposto)`")
print("    - e o `temFonte` depende de um marcador que o app pode nao escrever")
ws.close()
