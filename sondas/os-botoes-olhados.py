"""O `(5)` E O `(7)` — OS BOTOES, OLHADOS. *Medidos, e nunca vistos.*

***O que eu mudei neles:***

    `(5)`  os quatro botoes de accao ganharam `<svg data-icon>` (play, abrir, link, mais)
    `(7)`  os dois botoes do topo da Fila passaram de ** 16x27 ** para ** 44x44 **,
           e o `queue-clear` ganhou o `data-icon`

> ***"Eu medi-os - *e a ultima vez que mudei um botao sem olhar, ele ficou
> escuro sobre escuro (`#43`)."***

***Esta sonda:***
    1. abre a Fila, e tira um PRINT do topo dela
    2. e vai a um cartao/linha, e tira um PRINT dos botoes de accao
"""
import base64
import io
import json
import os
import re
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
SAIDA = os.path.join(APP, "sondas", "prints")
os.makedirs(SAIDA, exist_ok=True)

h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))), flush=True)

ALVOS = """JSON.stringify((function(){
  var out = {};
  // **1. OS DOIS BOTOES DO TOPO DA FILA.**
  var painel = document.getElementById('queue-panel');
  out.fila = { aberta: painel ? !painel.hidden : false };
  if (painel && !painel.hidden) {
    out.fila.botoes = [];
    painel.querySelectorAll('.panel-actions button, header button').forEach(function(b){
      var r = b.getBoundingClientRect();
      var ic = b.querySelector('[data-icon]');
      out.fila.botoes.push({
        quem: b.id, rect: Math.round(r.width) + 'x' + Math.round(r.height),
        x: Math.round(r.x), y: Math.round(r.y),
        icone: ic ? ic.getAttribute('data-icon') : '(sem data-icon)',
        title: b.getAttribute('title') || '(sem)'
      });
    });
  }
  // **2. E OS BOTOES DE ACCAO** - *os que ganharam icone no `(5)`.*
  out.accoes = [];
  document.querySelectorAll('.play-button, .secondary-button, .queue-add').forEach(function(b, i){
    if (i > 5) return;
    var r = b.getBoundingClientRect();
    if (r.width < 8) return;
    var ic = b.querySelector('[data-icon]');
    out.accoes.push({
      quem: (b.className || b.tagName).toString().slice(0, 24),
      texto: (b.textContent || '').trim().slice(0, 20),
      rect: Math.round(r.width) + 'x' + Math.round(r.height),
      x: Math.round(r.x), y: Math.round(r.y),
      icone: ic ? ic.getAttribute('data-icon') : '(sem data-icon)',
      funcao: typeof b.onclick
    });
  });
  return out;
})())"""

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


def guarda(nome, clip=None):
    p = {"format": "png"}
    if clip:
        p["clip"] = {"x": clip["x"], "y": clip["y"], "width": clip["w"], "height": clip["h"], "scale": 2}
    cap = cmd("Page.captureScreenshot", **p)
    d = (cap.get("result") or {}).get("data")
    if not d:
        print(f"     ** {nome}: SEM PRINT", flush=True)
        return
    with open(os.path.join(SAIDA, nome), "wb") as f:
        f.write(base64.b64decode(d))
    print(f"     ** gravado: {nome}  ({len(d)//1024} KB)", flush=True)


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

print("=" * 96, flush=True)
print("  O `(5)` E O `(7)` — OS BOTOES, OLHADOS", flush=True)
print("=" * 96, flush=True)

print("\n  1. abro a Fila:", flush=True)
ev("(function(){ var b = document.getElementById('queue-toggle'); if (b) b.click(); return 1; })()")
time.sleep(1.5)
try:
    o = ev(ALVOS)
    if not isinstance(o, dict):
        o = json.loads(o)
    print(f"\n  a fila: aberta={o['fila'].get('aberta')}", flush=True)
    for b in o["fila"].get("botoes") or []:
        print(f"    {b['quem']:16} {b['rect']:10} icone={b['icone']:16} title={b['title']}", flush=True)
    print(f"\n  e os botoes de accao ({len(o.get('accoes') or [])}):", flush=True)
    for b in o.get("accoes") or []:
        print(f"    {b['quem']:24} {b['rect']:10} icone={b['icone']:16} texto={b['texto']!r}", flush=True)
    # **O PRINT do topo da fila** - *para eu ver os dois botoes.*
    if (o["fila"].get("botoes") or []):
        b0 = o["fila"]["botoes"][0]
        guarda("o-7-o-topo-da-fila.png", {"x": b0["x"] - 20, "y": b0["y"] - 14, "w": 200, "h": 72})
except Exception as e:
    print("  ** " + str(e)[:120], flush=True)

print("\n  2. e os botoes de accao, num cartao:", flush=True)
try:
    o = json.loads(ev(ALVOS))
    acc = o.get("accoes") or []
    if acc:
        a0 = acc[0]
        guarda("o-5-os-botoes-de-accao.png", {"x": max(0, a0["x"] - 10), "y": max(0, a0["y"] - 10),
                                              "w": 320, "h": 64})
except Exception as e:
    print("  ** " + str(e)[:120], flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - os `clip` sao em coordenadas CSS, e a escala e 2: o PNG sai ao dobro", flush=True)
print("    - e so apanho o PRIMEIRO cartao de accoes, nao todos", flush=True)
ws.close()
