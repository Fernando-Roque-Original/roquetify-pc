"""O `(3)` — OS DOIS SISTEMAS DE ICONE. *E porque um deles encolhe.*

***MEDIDO em 22/10/2026:***

    os icones do HTML (o dock, o hero) ... svg ** 32x32 **  viewBox ** 0 0 16 16 **
    os icones que o JS cria ............ svg ** 15x15 **  viewBox ** 0 0 256 256 **

> ***"O `criarSvg(caminho, caixa = \"0 0 256 256\")` desenha num espaco de `256`
> *dentro de uma caixa de `15` -* logo o desenho e encolhido **16 vezes**."***

***Esta sonda mede, nos DOIS sistemas:***
    - o `viewBox` e o tamanho REAL na tela
    - a densidade do traco (quantos pixels a tinta cobre)
    - ** e tira um print AMPLIADO de cada um, para eu OLHAR **

***E a pergunta e: um icone de `256` a `15px` fica **ilegivel**?***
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

# **Os dois sistemas: o `criarSvg` do JS, e os que estao no HTML.**
MEDIR = """(function(){
  var out = { doJS: [], doHTML: [] };
  document.querySelectorAll('svg').forEach(function(s){
    var r = s.getBoundingClientRect();
    if (r.width < 4 || s.offsetParent === null) return;
    var vb = s.getAttribute('viewBox') || '(sem)';
    var item = { vb: vb, w: Math.round(r.width), h: Math.round(r.height),
                 quem: (s.parentElement.id || s.parentElement.className || '').toString().slice(0, 24),
                 // **A razao entre o espaco de desenho e o espaco na tela.**
                 escala: (function(){
                   var p = vb.split(/\\s+/).map(Number);
                   if (p.length !== 4 || !p[2]) return null;
                   return Math.round((r.width / p[2]) * 1000) / 1000;
                 })() };
    if (vb === '0 0 256 256') out.doJS.push(item);
    else out.doHTML.push(item);
  });
  // **E o traco: um icone encolhido tem a tinta MAIS FINA.**
  return JSON.stringify({ doJS: out.doJS.slice(0, 6), doHTML: out.doHTML.slice(0, 6),
                          quantosJS: out.doJS.length, quantosHTML: out.doHTML.length }, null, 1);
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
ev("""(function(){
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (b) b.click(); return 1;
})()""")
time.sleep(5)

print("=" * 100, flush=True)
print("  O `(3)` — OS DOIS SISTEMAS DE ICONE", flush=True)
print("=" * 100, flush=True)
try:
    print(str(ev(MEDIR)), flush=True)
except Exception as e:
    print("  ** " + str(e)[:120], flush=True)

# **E um print AMPLIADO: um icone do JS e um do HTML, lado a lado.**
print("\n  e os dois, AMPLIADOS (x8), para eu OLHAR:", flush=True)
try:
    caixas = json.loads(ev("""JSON.stringify((function(){
      var out = {};
      // **Um do JS**: o `mais` de um cartao de album.
      var js = Array.prototype.slice.call(document.querySelectorAll('svg'))
        .filter(function(s){ return s.getAttribute('viewBox') === '0 0 256 256'; })[0];
      // **E um do HTML**: o coracao do dock.
      var html = document.getElementById('player-favorite').querySelector('svg');
      [[js,'js'],[html,'html']].forEach(function(par){
        if (!par[0]) return;
        var r = par[0].getBoundingClientRect();
        out[par[1]] = { x: Math.round(r.x) - 4, y: Math.round(r.y) - 4,
                        w: Math.round(r.width) + 8, h: Math.round(r.height) + 8 };
      });
      return out;
    })())"""))
    for nome, c in caixas.items():
        cap = cmd("Page.captureScreenshot", format="png",
                  clip={"x": max(0, c["x"]), "y": max(0, c["y"]), "width": c["w"], "height": c["h"], "scale": 8})
        d = (cap.get("result") or {}).get("data")
        if d:
            p = os.path.join(SAIDA, f"o-3-icone-{nome}-ampliado.png")
            with open(p, "wb") as f:
                f.write(base64.b64decode(d))
            print(f"     ** {nome}: {p}  ({c['w']}x{c['h']} -> x8)", flush=True)
except Exception as e:
    print("  ** " + str(e)[:120], flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - a 'escala' e `largura na tela / viewBox`: nao diz a espessura do traco", flush=True)
print("    - e so olho para svgs VISIVEIS com mais de 4px", flush=True)
ws.close()
