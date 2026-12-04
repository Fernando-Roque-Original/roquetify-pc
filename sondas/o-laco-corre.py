"""O `(10)` — O LACO CORRE? com um CONTADOR de quadros.

***O que eu ja sei, com prova:***

    as tres condicoes do `deveRodar()` ... ** todas verdadeiras **
      ligado ... "ligado"   ·   vitrine ... aberta   ·   som ... currentTime 106.21, readyState 4
    o `pintar` (o `umQuadro`) chama o `fonte()` a cada quadro
    e o `temNo` / `temContextoProprio` ... ** false / false **
    e o `motivo` ......................... ** null **

> ***"Se o `fonte()` fosse chamado, o `pendurar` ou punha o no ou guardava o motivo.
> *Nao fez nem um nem outro — *logo o `umQuadro` NUNCA CORRE."***

***E a unica prova disso e um CONTADOR.*** *Esta sonda instrumenta o `pintar`.*

***E mede o `laco` pelo outro lado:*** *o `agendar` e o `setInterval` de verdade, e
eu posso ver se ha um intervalo activo.*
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

# **O ESPIAO: conto as chamadas ao `getImageData`, que so o desenho faz.**
ESPIAO = """(function(){
  globalThis.__quadros = 0;
  var c = document.getElementById('vitrine-visualizador');
  if (!c) return '** sem canvas';
  var ctx = c.getContext('2d');
  if (!ctx || ctx.__espionado) return 'ja espionado';
  ctx.__espionado = true;
  // **Envolvo o `fillRect` e o `stroke`, que sao o que o desenho usa.**
  ['fillRect', 'stroke', 'fill', 'beginPath', 'arc', 'clearRect'].forEach(function(metodo){
    var orig = ctx[metodo];
    if (typeof orig !== 'function') return;
    ctx[metodo] = function(){
      globalThis.__quadros++;
      return orig.apply(this, arguments);
    };
  });
  return 'espiao instalado nas 6 operacoes de desenho';
})()"""

CONTAR = """JSON.stringify({
  quadrosDesenhados: globalThis.__quadros ?? '(sem espiao)',
  som: (function(){
    var a = document.getElementById('audio-player');
    return a ? { paused: a.paused, t: Math.round(a.currentTime) } : '(sem)';
  })(),
  visualizador: (globalThis.Roquetify && globalThis.Roquetify.visualizador)
    ? globalThis.Roquetify.visualizador() : '(sem)'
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

# **1. A tocar.**
ev("""(function(){
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (b) b.click(); return 1;
})()""")
time.sleep(4.5)

# **2. Vitrine e visualizador.**
ev("(function(){ if (document.getElementById('vitrine').hidden) "
   "document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)
ev("(function(){ if (document.body.dataset.visualizador !== 'ligado') "
   "document.getElementById('vtr-visual-ligar').click(); return 1; })()")
time.sleep(2.5)

print("=" * 96)
print("  (10) O LACO CORRE? — com um contador de quadros")
print("=" * 96)

print("\n  1. instalo o espiao nas operacoes de desenho:")
print("     " + str(ev(ESPIAO)))
time.sleep(0.3)

print("\n  2. e o contador, em tres instantes:")
for i in (1, 2, 3):
    time.sleep(2.0)
    print(f"     {i}: " + str(ev(CONTAR)))

print("\n  3. e o estado final, com a coroa:")
print("     " + str(ev("""JSON.stringify({
  quadros: globalThis.__quadros,
  coroa: (function(){
    var c = document.getElementById('vitrine-visualizador');
    if (!c || c.width < 2) return '(vazio)';
    var d = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    var t = 0; for (var i = 3; i < d.length; i += 16) if (d[i] > 8) t++;
    return t;
  })()
})""")))

print()
print("  --- PROVA NEGATIVA ---")
print("    - o espiao so apanha as 6 operacoes que eu envolvi: outras escapam")
print("    - e o `getImageData` NAO conta como desenho, logo o meu contador e do desenho")
ws.close()
