"""O `(10)` — O ANEL DESENHA-SE? com o visualizador LIGADO, e COM ESPERA.

***O erro de instrumento `#15`, e o que ele escondia:***

    eu cliquei no `#vtr-visual-ligar` e li ** no mesmo instante **
    -> aria-pressed = ** false **  <<< e eu conclui «nao liga»

> ***"Com um espiao, e com espera: *pressed ** false -> true **, body ** desligado -> ligado **.
> *O interruptor FUNCIONA — *e eu li antes do tempo."***

***Esta sonda mede o que interessa: ***o CANVAS do anel, com o visualizador ligado.****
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

MEDIR = """(function(){
  var v = document.getElementById('vitrine');
  var c = document.getElementById('vitrine-visualizador');
  var out = {
    bodyVisualizador: document.body.dataset.visualizador || '(sem)',
    bodyDisco: document.body.dataset.disco || '(sem)',
    botaoPressionado: (document.getElementById('vtr-visual-ligar') || {}).getAttribute
                      ? document.getElementById('vtr-visual-ligar').getAttribute('aria-pressed') : '(sem)',
    // **Os quatro controlos, com o TEXTO que eles mostram.**
    controlos: {}
  };
  ['vtr-visual-ligar','vtr-visual-estilo','vtr-visual-forma','vtr-visual-sensibilidade'].forEach(function(id){
    var e = document.getElementById(id);
    out.controlos[id] = e ? {
      texto: (e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 20),
      title: e.getAttribute('title') || '(sem)',
      aria: e.getAttribute('aria-label') || '(sem)',
      pressed: e.getAttribute('aria-pressed') || '(sem)'
    } : '(sem)';
  });
  if (c) {
    var r = c.getBoundingClientRect();
    var cs = getComputedStyle(c);
    out.canvas = {
      rect: Math.round(r.width) + 'x' + Math.round(r.height),
      x: Math.round(r.x), y: Math.round(r.y),
      visivel: r.width > 2 && r.height > 2,
      display: cs.display, opacity: cs.opacity, zIndex: cs.zIndex,
      // **E as dimensoes REAIS do bitmap, que e onde o anel e desenhado.**
      larguraDoBitmap: c.width, alturaDoBitmap: c.height
    };
    // **E o pixel do centro - se o anel estiver desenhado, ele muda.**
    try {
      var ctx = c.getContext('2d');
      if (ctx && c.width > 0) {
        var d = ctx.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data;
        out.pixelDoCentro = d[0] + ',' + d[1] + ',' + d[2] + ',' + d[3];
      } else { out.pixelDoCentro = '(sem contexto ou bitmap vazio)'; }
    } catch (e) { out.pixelDoCentro = '** ' + String(e).slice(0, 40); }
  } else { out.canvas = '(sem canvas)'; }
  // **E o disco, para comparar as posicoes.**
  var d2 = document.querySelector('#vitrine .vtr-disco') || document.getElementById('vtr-capa');
  if (d2) {
    var rd = d2.getBoundingClientRect();
    out.disco = { quem: (d2.id || d2.className || d2.tagName).toString().slice(0, 26),
                  rect: Math.round(rd.width) + 'x' + Math.round(rd.height),
                  x: Math.round(rd.x), y: Math.round(rd.y), centro: Math.round(rd.x + rd.width / 2) + ',' + Math.round(rd.y + rd.height / 2) };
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

ev("(function(){ if (document.getElementById('vitrine').hidden) "
   "document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)

print("=" * 96)
print("  (10) O ANEL DESENHA-SE? — com espera, e com o visualizador ligado")
print("=" * 96)

print("\n  1. com o visualizador DESLIGADO:")
print(str(ev(MEDIR)))

print("\n  2. LIGO, e espero 2 segundos:")
ev("(function(){ document.getElementById('vtr-visual-ligar').click(); return 1; })()")
time.sleep(2.0)
print(str(ev(MEDIR)))

print("\n  3. e ponho a musica a tocar, porque o anel le o som:")
print("     " + str(ev("""(function(){
  var a = document.querySelector('audio');
  if (!a) return '** nao ha <audio>';
  a.muted = true;
  var p = a.play();
  if (p && p.catch) p.catch(function(e){});
  return 'pedi play · paused=' + a.paused + ' currentTime=' + Math.round(a.currentTime);
})()""")))
time.sleep(3.0)
print(str(ev(MEDIR)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - o `pixelDoCentro` e UM pixel: *o anel pode estar desenhado e nao passar por ali")
print("    - e o `play()` pode falhar sem gesto do utilizador")
ws.close()
