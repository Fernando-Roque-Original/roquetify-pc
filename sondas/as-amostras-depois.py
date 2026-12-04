"""
AS AMOSTRAS — o ANTES e o DEPOIS, com print para OLHAR.

***O `antes` esta medido e registado:***
    o grupo ....... 476x**2838**
    as amostras ... 220x**2728**   grid-template-columns: 30px x 6
    a bola ........ **220x220**    grid-column: **1 / -1**
    o painel ...... scroll=**4029**

***E o `depois` tem de ser medido com a pagina RECARREGADA —*** *o erro da sonda
*anterior foi ler os numeros de antes do `reload` chegar.*

> ***"Recarregar a pagina ANTES de medir"** — *a licao `#3`, e eu falhei-a.*
"""
import base64
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

SAIDA = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP\sondas\prints"

ABRIR = """(function(){
  var d = document.getElementById('source-dialog');
  if (d && !d.open) d.showModal();
  var s = document.getElementById('appearance-accent');
  if (s) { s.value = 'custom'; s.dispatchEvent(new Event('change', { bubbles: true })); }
  return 1;
})()"""

MEDIR = """(function(){
  var out = [];
  // **1. o CSS que a pagina carregou** - *a RELACAO entre o disco e a pagina*
  var css = [];
  document.querySelectorAll('link[rel=stylesheet]').forEach(function(l){
    css.push(l.getAttribute('href'));
  });
  out.push('  o CSS da pagina: ' + css.join('  '));
  out.push('');

  var g = document.getElementById('appearance-custom-group');
  var c = document.getElementById('appearance-custom-swatches');
  var b = c ? c.querySelector('.cor-amostra') : null;

  function linha(nome, el) {
    if (!el) { out.push('  ' + nome + ': ** ausente'); return; }
    var r = el.getBoundingClientRect();
    var cs = getComputedStyle(el);
    out.push('  ' + nome + ': ' + Math.round(r.width) + 'x' + Math.round(r.height) +
             '   display=' + cs.display + '  columns=' + cs.gridTemplateColumns.slice(0, 44));
  }
  linha('o grupo .......', g);
  linha('as amostras ...', c);
  linha('a bola ........', b);
  if (b) {
    var cb = getComputedStyle(b);
    out.push('  e a bola: width=' + cb.width + '  grid-column=' + cb.gridColumn +
             '  aspect-ratio=' + cb.aspectRatio);
  }
  var i = document.getElementById('appearance-custom-accent');
  if (i) {
    var ri = i.getBoundingClientRect();
    out.push('  o campo .......: ' + Math.round(ri.width) + 'x' + Math.round(ri.height) +
             '  type=' + i.type);
  }
  var p = document.getElementById('source-dialog');
  if (p) {
    out.push('');
    out.push('  O PAINEL: scroll=' + p.scrollHeight + '  client=' + p.clientHeight);
    var corpo = p.querySelector('.appearance-controls');
    if (corpo) {
      var rc = corpo.getBoundingClientRect();
      out.push('  o bloco das aparencias: ' + Math.round(rc.width) + 'x' + Math.round(rc.height));
    }
  }
  return out.join(String.fromCharCode(10));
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
cmd("Emulation.setFocusEmulationEnabled", enabled=True)
cmd("Page.bringToFront")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)

# **E A LICAO: recarregar, e CONFIRMAR que recarregou.**
cmd("Page.reload", ignoreCache=True)
time.sleep(12)

print("=== O DEPOIS — com a pagina recarregada ===")
ev(ABRIR)
time.sleep(3)
print(str(ev(MEDIR)))

# **E o print, para OLHAR**
rect = ev("""(function(){
  var g = document.getElementById('appearance-custom-group');
  if (!g) return null;
  g.scrollIntoView({ block: 'center' });
  var r = g.getBoundingClientRect();
  return JSON.stringify([Math.max(0,Math.round(r.x)-12), Math.max(0,Math.round(r.y)-12),
                         Math.round(r.width)+24, Math.round(r.height)+24]);
})()""")
try:
    rc = json.loads(rect)
    s = cmd("Page.captureScreenshot", format="png", captureBeyondViewport=True,
            clip={"x": rc[0], "y": rc[1], "width": rc[2], "height": rc[3], "scale": 2})
    d = (s.get("result") or {}).get("data") or ""
    if len(d) > 800:
        p = os.path.join(SAIDA, "t-amostras-depois.png")
        with open(p, "wb") as f:
            f.write(base64.b64decode(d))
        print()
        print(f"  PRINT {p}  ({os.path.getsize(p)} bytes)")
    else:
        print(f"\n  ** o capture devolveu {len(d)} bytes — NAO gravei")
except Exception as e:
    print("  ** " + str(e)[:120])
ws.close()
