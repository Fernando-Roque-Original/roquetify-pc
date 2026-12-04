"""O `(1)` — O `transport` POR DENTRO. *E a colisao do titulo.*

***O que eu VI no print:***

    os botoes (`⏮ ⏸ ⏭ 🔀`) ....... alinhados, todos a mesma altura
    a barra de progresso ......... ** MUITO ABAIXO ** deles, `2:12 --- 2:55`
    a capa e o titulo ............ ** `Pós… Feli…` ** - *o titulo esta CORTADO*
    e o pedaco da capa ........... cai ** EM CIMA ** da barra de progresso

> ***"O `transport` mede `h 67` - *logo ele tem DUAS linhas: os botoes e a
> barra. *E o `now-playing` tem `h 109`, maior que ele."***

***Esta sonda mede:***
    - o `transport` e os FILHOS dele, um a um (botoes vs barra)
    - o `now-playing` e o que la dentro passa da caixa
    - e o `grid-template` de cada um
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
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))), flush=True)

MEDIR = """(function(){
  var dock = document.getElementById('player-dock');
  if (!dock || dock.hidden) return JSON.stringify({ erro: 'dock escondido' });
  var rd = dock.getBoundingClientRect();
  var out = { dock: { y: Math.round(rd.y), h: Math.round(rd.height),
                      grid: getComputedStyle(dock).gridTemplateColumns,
                      linhas: getComputedStyle(dock).gridTemplateRows,
                      gap: getComputedStyle(dock).gap,
                      padding: getComputedStyle(dock).padding } };
  // **1. O `transport`, e o que la esta dentro.**
  var t = dock.querySelector('.transport');
  if (t) {
    var rt = t.getBoundingClientRect();
    var ct = getComputedStyle(t);
    out.transport = { x: Math.round(rt.x), y: Math.round(rt.y),
                      w: Math.round(rt.width), h: Math.round(rt.height),
                      grid: ct.gridTemplateColumns, linhas: ct.gridTemplateRows,
                      gap: ct.gap, padding: ct.padding, display: ct.display };
    out.transportFilhos = [];
    Array.prototype.slice.call(t.children).forEach(function(f){
      var r = f.getBoundingClientRect();
      out.transportFilhos.push({ quem: (f.id || f.className).toString().slice(0, 30),
        x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
        meioY: Math.round(r.y + r.height/2), display: getComputedStyle(f).display,
        gap: getComputedStyle(f).gap });
    });
  }
  // **2. O `now-playing`, e o que PASSA da caixa.**
  var np = dock.querySelector('.now-playing');
  if (np) {
    var rn = np.getBoundingClientRect();
    out.nowPlaying = { x: Math.round(rn.x), y: Math.round(rn.y),
                       w: Math.round(rn.width), h: Math.round(rn.height),
                       fundoEm: Math.round(rn.y + rn.height) };
    out.nowPlayingFilhos = [];
    Array.prototype.slice.call(np.querySelectorAll('*')).forEach(function(f){
      var r = f.getBoundingClientRect();
      if (r.width < 10 || r.height < 10) return;
      out.nowPlayingFilhos.push({ quem: (f.id || f.className || f.tagName).toString().slice(0, 26),
        x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
        fundoEm: Math.round(r.y + r.height),
        texto: (f.textContent || '').replace(/\\s+/g,' ').trim().slice(0, 18) });
    });
  }
  return JSON.stringify(out, null, 1);
})()"""

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=60,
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
    while time.time() - t0 < 60:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        raise RuntimeError(str((e.get("exception") or {}).get("description", ""))[:110])
    if "value" not in (res.get("result") or {}):
        raise RuntimeError("sem valor")
    return res["result"]["value"]


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
# **Garanto som a tocar, senao o dock esconde-se.**
ev("""(function(){
  var a = document.getElementById('audio-player');
  if (a && a.paused) { var b = document.getElementById('player-toggle'); if (b) b.click(); }
  return 1;
})()""")
time.sleep(2)

print("=" * 100, flush=True)
print("  O `(1)` — O `transport` POR DENTRO", flush=True)
print("=" * 100, flush=True)
try:
    print(str(ev(MEDIR)), flush=True)
except Exception as e:
    print("  ** " + str(e)[:120], flush=True)

print(flush=True)
print("  e as REGRAS do CSS que tocam no dock:", flush=True)
print(str(ev("""JSON.stringify((function(){
  var out = [];
  ['.player-dock', '.now-playing', '.transport', '.player-tools'].forEach(function(sel){
    var e = document.querySelector(sel);
    if (!e) return;
    var cs = getComputedStyle(e);
    out.push({ seletor: sel, display: cs.display, grid: cs.gridTemplateColumns,
               linhas: cs.gridTemplateRows, gap: cs.gap, padding: cs.padding,
               alinhamento: cs.alignItems, overflow: cs.overflow, position: cs.position,
               altura: cs.height, minAltura: cs.minHeight });
  });
  return out;
})())""")), flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - leio os filhos DIRECTOS do transport e TODOS os netos do now-playing", flush=True)
print("    - e o 'passa da caixa' e por rectangulo: pode haver um filho escondido a contar", flush=True)
ws.close()
