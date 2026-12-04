"""O `(3)` `(4)` `(8)` — so os filhos VISIVEIS, e o scroll do dialogo.

***O que eu ja sei, da medicao anterior:***

    o dialogo ....... 560x**977**  y=**24**  padding=**0px**  overflowY=auto
    o #source-form .. y=**-618**   altura=**3090**   <<< ** 3x maior que a janela **
    e o `28x1` ...... ** NAO e defeito: e um isca de password, escondida de proposito **

> ***"O `y=-618` continua por explicar: *o dialogo abre ja ROLADO, e por isso o
> operador ve o topo cortado."***

***Esta sonda mede:***
    1. o `scrollTop` do dialogo, e quem o pos
    2. os filhos VISIVEIS do formulario: o `y`, a altura, e o respiro entre eles
    3. as caixas visiveis: os `<select>`, os `<input>`, e os `<button>`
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
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js)\?v=(\d+)", h))))

MEDIR = """(function(){
  var d = document.getElementById('source-dialog');
  if (!d || !d.open) return JSON.stringify({ erro: 'o dialogo esta FECHADO' });
  var f = document.getElementById('source-form');
  var out = {
    dialogo: {
      rect: Math.round(d.getBoundingClientRect().width) + 'x' + Math.round(d.getBoundingClientRect().height),
      y: Math.round(d.getBoundingClientRect().y),
      scrollTop: Math.round(d.scrollTop),
      scrollHeight: d.scrollHeight,
      clientHeight: d.clientHeight,
      padding: getComputedStyle(d).padding
    },
    form: {
      y: Math.round(f.getBoundingClientRect().y),
      h: Math.round(f.getBoundingClientRect().height),
      display: getComputedStyle(f).display,
      gap: getComputedStyle(f).gap,
      padding: getComputedStyle(f).padding
    },
    filhosVisiveis: []
  };
  var ant = null;
  Array.prototype.forEach.call(f.children, function(g, i){
    var cs = getComputedStyle(g);
    if (cs.display === 'none' || cs.position === 'absolute') return;
    var r = g.getBoundingClientRect();
    out.filhosVisiveis.push({
      i: i,
      quem: (g.id || g.className || g.tagName).toString().slice(0, 34),
      y: Math.round(r.top), h: Math.round(r.height),
      respiroAntes: ant === null ? null : Math.round(r.top - ant),
      margem: cs.marginTop + '/' + cs.marginBottom,
      padding: cs.padding
    });
    ant = r.bottom;
  });
  // **E as caixas visiveis.**
  out.caixas = [];
  Array.prototype.forEach.call(d.querySelectorAll('select, input, textarea, button'), function(e, i){
    var cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.opacity === '0' || cs.position === 'absolute') return;
    if (i > 18) return;
    var r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    out.caixas.push({
      quem: (e.id || e.className || e.tagName).toString().slice(0, 28),
      tipo: e.tagName + (e.type ? ':' + e.type : ''),
      rect: Math.round(r.width) + 'x' + Math.round(r.height),
      y: Math.round(r.y),
      raio: cs.borderRadius, fundo: cs.backgroundColor,
      borda: cs.borderTopWidth + ' ' + cs.borderTopColor,
      fonte: cs.fontSize, alturaMin: cs.minHeight, padding: cs.padding
    });
  });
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

ev("(function(){ document.getElementById('source-settings').click(); return 1; })()")
time.sleep(1.2)

print("=" * 88)
print("  OS (3) (4) (8) — SO OS VISIVEIS")
print("=" * 88)
print()
d = ev(MEDIR)
print(d[:4600])

print()
print("  --- PROVA NEGATIVA ---")
print("    - escondi os filhos `display: none`, `opacity: 0` e `position: absolute`")
print("    - e nao medi o `:focus` de verdade, so o valor declarado")
ws.close()
