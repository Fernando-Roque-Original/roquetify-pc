"""O `(10)` — O DESVIO DE `183px`. De onde vem?

***MEDIDO em 22/10/2026, com `sondas/os-tres-defeitos-do-print.py`:***

    o ANEL:  x 213  y  74   464x464     centro ** 445, 305 **
    o DISCO: x  72  y  60   380x380     centro ** 262, 250 **
    DESVIO:  x ** +183 **   y ** +55 **

***E o CSS diz:***
    .vitrine-capa-area { position: relative; }     <- o pai ESTA ancorado
    .vitrine-visualizador { position: absolute; top: 50%; left: 50%;
                            transform: translate(-50%,-50%) scale(1.22); }

> ***"Se o pai esta ancorado, o `top/left: 50%` devia dar o centro da AREA - *e o
> desvio diz que nao deu."***

***Esta sonda mede as CAIXAS todas:***
    - a `.vitrine-capa-area` (a area)
    - a `.vitrine-capa` (o disco)
    - e o canvas, com o `transform` aplicado
***E calcula onde o `absolute` o poe, para eu ver a conta.***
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

CAIXAS = """(function(){
  function f(e){
    if (!e) return '(sem)';
    var r = e.getBoundingClientRect();
    var cs = getComputedStyle(e);
    return { quem: (e.id || e.className || e.tagName).toString().slice(0, 30),
             x: Math.round(r.x), y: Math.round(r.y),
             w: Math.round(r.width), h: Math.round(r.height),
             centroX: Math.round(r.x + r.width/2), centroY: Math.round(r.y + r.height/2),
             pos: cs.position, display: cs.display, transform: cs.transform,
             offsetParent: e.offsetParent ? (e.offsetParent.id || e.offsetParent.className || e.offsetParent.tagName).toString().slice(0,26) : '(nenhum)',
             offsetLeft: e.offsetLeft, offsetTop: e.offsetTop };
  }
  var area = document.querySelector('.vitrine-capa-area');
  var canvas = document.getElementById('vitrine-visualizador');
  var disco = document.getElementById('vitrine-capa');
  var titulo = document.getElementById('vitrine-title');
  var out = { area: f(area), disco: f(disco), canvas: f(canvas), titulo: f(titulo) };
  // **A CONTA: onde o `absolute` poe o canvas?**
  if (canvas && canvas.offsetParent) {
    var op = canvas.offsetParent;
    var r = op.getBoundingClientRect();
    var cs = getComputedStyle(canvas);
    out.aConta = {
      offsetParent: (op.id || op.className || op.tagName).toString().slice(0, 30),
      pai_x: Math.round(r.x), pai_y: Math.round(r.y),
      pai_w: Math.round(r.width), pai_h: Math.round(r.height),
      top: cs.top, left: cs.left, width: cs.width, maxWidth: cs.maxWidth,
      // **Onde o `top:50%; left:50%` cai, ANTES do `translate`.**
      antesDoTranslate: {
        x: Math.round(r.x + r.width / 2),
        y: Math.round(r.y + r.height / 2)
      },
      // **E depois do `translate(-50%,-50%)`, com o tamanho do canvas.**
      depoisDoTranslate: {
        x: Math.round(r.x + r.width / 2 - canvas.getBoundingClientRect().width / 2),
        y: Math.round(r.y + r.height / 2 - canvas.getBoundingClientRect().height / 2)
      }
    };
  }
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

ev("""(function(){
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (b) b.click(); return 1;
})()""")
time.sleep(5.0)
ev("(function(){ if (document.getElementById('vitrine').hidden) "
   "document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2.0)
ev("(function(){ if (document.body.dataset.visualizador !== 'ligado') "
   "document.getElementById('vtr-visual-ligar').click(); return 1; })()")
time.sleep(2.5)

print("=" * 96)
print("  O DESVIO DE 183px — de onde vem?")
print("=" * 96)
print()
print(str(ev(CAIXAS)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - o `offsetParent` pode nao ser o pai visual: e o primeiro POSICIONADO")
print("    - e a conta ignora o `scale(1.22)`, que nao move o centro")
ws.close()
