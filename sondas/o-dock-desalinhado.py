"""O `(1)` — O PLAYER INFERIOR DESALINHADO. *E a suspeita e a MINHA correccao.*

***O que eu fiz hoje, e que pode ter partido isto:***

    .primary-button, .secondary-button, .play-button { ** gap: 8px ** }
    .text-button { display: ** inline-flex **; align-items: center; gap: 8px }

> ***"Eu acrescentei `gap` a uma regra PARTILHADA, e so olhei para o botao do
> hero. *E o `.play-button` e o `.secondary-button` aparecem no dock."***

***Esta sonda mede o dock CONTROL0 A CONTROLO:***
    - o `x`, o `y`, a largura e a altura de cada um
    - o `display` e o `gap` que a CASCATA decidiu
    - ** e o alinhamento vertical entre eles **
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
  var barra = document.getElementById('player-bar') || document.querySelector('.player-bar, footer');
  if (!barra) return JSON.stringify({ erro: 'sem barra' });
  var rb = barra.getBoundingClientRect();
  var out = { barra: { x: Math.round(rb.x), y: Math.round(rb.y),
                       w: Math.round(rb.width), h: Math.round(rb.height) },
              controlos: [] };
  // **TODOS os botoes e controlos dentro da barra.**
  barra.querySelectorAll('button, input, a, [role=button]').forEach(function(b){
    var r = b.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return;
    var cs = getComputedStyle(b);
    out.controlos.push({
      quem: (b.id || b.className || b.tagName).toString().slice(0, 30),
      texto: (b.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 16) || b.type || '',
      x: Math.round(r.x), y: Math.round(r.y),
      w: Math.round(r.width), h: Math.round(r.height),
      meioY: Math.round(r.y + r.height / 2),
      display: cs.display, gap: cs.gap, padding: cs.padding,
      // **E o que mais me interessa: o centro vertical de cada um.**
      alinhadoAoCentroDaBarra: Math.round(r.y + r.height/2) - Math.round(rb.y + rb.height/2)
    });
  });
  // **E a barra de progresso, que e o que parece "desalinhado".**
  var prog = document.getElementById('player-progress');
  if (prog) {
    var rp = prog.getBoundingClientRect();
    out.progresso = { x: Math.round(rp.x), y: Math.round(rp.y),
                      w: Math.round(rp.width), h: Math.round(rp.height),
                      meioY: Math.round(rp.y + rp.height/2) };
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
cmd("Page.reload", ignoreCache=True)
time.sleep(9)

print("=" * 100, flush=True)
print("  O `(1)` — O PLAYER INFERIOR", flush=True)
print("=" * 100, flush=True)
try:
    print(str(ev(MEDIR)), flush=True)
except Exception as e:
    print("  ** " + str(e)[:120], flush=True)

print(flush=True)
print("  e as REGRAS que a cascata aplica aos controlos do dock:", flush=True)
try:
    print(str(ev("""JSON.stringify((function(){
  var out = [];
  ['player-toggle','player-prev','player-next','player-shuffle','player-repeat','player-favorite']
    .forEach(function(id){
      var b = document.getElementById(id);
      if (!b) return;
      var cs = getComputedStyle(b);
      out.push({ id: id, classes: (b.className||'').slice(0,40), display: cs.display,
                 gap: cs.gap, padding: cs.padding, w: Math.round(b.getBoundingClientRect().width),
                 minWidth: cs.minWidth });
    });
  return out;
})())""")), flush=True)
except Exception as e:
    print("  ** " + str(e)[:110], flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - so leio o que esta DENTRO da barra: um controlo fora dela escapa", flush=True)
print("    - e o 'alinhadoAoCentroDaBarra' compara com a barra TODA, que pode ter duas linhas", flush=True)
ws.close()
