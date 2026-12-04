"""O `(10)` — O CLIQUE CHEGA AO `#vtr-visual-ligar`?

***MEDIDO em 22/10/2026:***

    o listener existe ...... `app.js` L6880, e chama o `aplicarOVisualizador()`
    o clique ............... aria-pressed ** false ** -> continua ** false **
    e o `body` ............. data-visualizador ** desligado **

> ***"O listener esta la e o estado nao muda: *ou o clique nao chega, ou o
> `aplicarOVisualizador` escreve e algo desescreve."***

***Esta sonda instala DOIS espioes:***
    1. no PROPRIO botao (o `click`, em captura)
    2. no `document` (o `click`, em captura)
***E le o `visualizadorEstado` pelo `globalThis`, antes e depois.***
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

ESPIAO = """(function(){
  globalThis.__cliques = [];
  var alvo = document.getElementById('vtr-visual-ligar');
  if (!alvo) return '** sem botao';
  // **1. No proprio botao.**
  alvo.addEventListener('click', function(e){
    globalThis.__cliques.push({ onde: 'BOTAO', fase: 'captura', alvo: 'vtr-visual-ligar',
                                cancelado: e.defaultPrevented });
  }, { capture: true });
  // **2. E no `document`, para ver se o evento SOBE.**
  document.addEventListener('click', function(e){
    globalThis.__cliques.push({ onde: 'DOCUMENT', fase: 'captura',
                                alvo: (e.target.id || e.target.className || e.target.tagName).toString().slice(0, 24),
                                cancelado: e.defaultPrevented });
  }, { capture: true });
  // **3. E guardo o estado antes.**
  globalThis.__antes = JSON.stringify({
    pressed: alvo.getAttribute('aria-pressed'),
    body: document.body.dataset.visualizador || '(sem)'
  });
  return 'espiao instalado';
})()"""

LER = """JSON.stringify({
  cliques: globalThis.__cliques || [],
  antes: globalThis.__antes,
  depois: JSON.stringify({
    pressed: (document.getElementById('vtr-visual-ligar') || {}).getAttribute ?
             document.getElementById('vtr-visual-ligar').getAttribute('aria-pressed') : '(sem)',
    body: document.body.dataset.visualizador || '(sem)'
  }),
  estadoGlobal: (typeof visualizadorEstado !== 'undefined') ? JSON.stringify(visualizadorEstado) : '(nao no escopo)'
})"""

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

print("=" * 96)
print("  (10) O CLIQUE CHEGA AO `#vtr-visual-ligar`?")
print("=" * 96)
print("\n  " + str(ev(ESPIAO)))

print("\n  e o clique:")
print("  " + str(ev("(function(){ document.getElementById('vtr-visual-ligar').click(); "
                    "return 'cliquei'; })()")))
time.sleep(1.0)

d = ev(LER)
try:
    o = json.loads(d)
    print(f"\n  ANTES:  {o.get('antes')}")
    print(f"  DEPOIS: {o.get('depois')}")
    print(f"  e o estado global: {o.get('estadoGlobal')}")
    print(f"\n  e os cliques que o espiao viu ({len(o.get('cliques') or [])}):")
    for c in (o.get("cliques") or []):
        print(f"    {c}")
except Exception as e:
    print("  ** " + str(e)[:120])
    print(str(d)[:900])

print()
print("  --- PROVA NEGATIVA ---")
print("    - instalei o espiao DEPOIS do app carregar: nao vejo o que corre antes disto")
print("    - e o `visualizadorEstado` pode nao estar no escopo global")
ws.close()
