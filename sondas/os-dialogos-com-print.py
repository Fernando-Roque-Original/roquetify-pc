"""O `(3)`, O `(4)` E O `(8)` — OS DIALOGOS, e o print.

***As palavras dele:***
    `(3)` "ainda sem respiro as coisas do importar playlist"
    `(4)` "o botao superior esta mal aparecendo na tela"    (o `^` cortado no PRINT 3)
    `(8)` "as caixas e opçoes nao estao premium tao bem feias"

> ***"Estes tres foram corrigidos por MEDICAO no inicio da lista - *e o `(8)` e sobre
> uma coisa que so o OLHO julga: *«nao estao premium, tao bem feias»."***

***Esta sonda abre o dialogo do importar, mede o respiro, e TIRA O PRINT.***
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

MEDIR = """(function(){
  var d = document.getElementById('source-dialog');
  if (!d || d.hidden) return JSON.stringify({ aberto: false });
  var r = d.getBoundingClientRect();
  var out = {
    aberto: true,
    dialog: { x: Math.round(r.x), y: Math.round(r.y),
              w: Math.round(r.width), h: Math.round(r.height), scrollTop: d.scrollTop },
    // **1. O `(4)`** - *o cabecalho com o `^`, e o `y` dele.*
    cabecalho: null,
    // **2. O `(3)`** - *o padding de cada bloco, e o respiro entre eles.*
    blocos: [],
    // **3. O `(8)`** - *as caixas: altura, raio, borda, e o foco.*
    caixas: []
  };
  var cab = d.querySelector('.dialog-heading, header, h2');
  if (cab) {
    var rc = cab.getBoundingClientRect();
    var fechar = document.getElementById('source-dialog-close');
    var rf = fechar ? fechar.getBoundingClientRect() : null;
    out.cabecalho = {
      quem: (cab.id || cab.className || cab.tagName).slice(0, 26),
      y: Math.round(rc.y), h: Math.round(rc.height),
      /** ** Esta CORTADO no topo?** - *se o `y` for negativo, sim. */
      cortado: rc.y < 0,
      /** ** E o `^` de fechar: onde esta, e cabe?** */
      fechar: rf ? { y: Math.round(rf.y), h: Math.round(rf.height), w: Math.round(rf.width) } : '(sem)',
      autofocus: document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : '(nenhum)'
    };
  }
  // **Os blocos do formulario** - *o respiro entre eles.*
  var form = document.getElementById('source-form') || d;
  Array.prototype.slice.call(form.children).forEach(function(b, i){
    if (i > 8) return;
    var rb = b.getBoundingClientRect();
    var cs = getComputedStyle(b);
    if (rb.height < 4) return;
    out.blocos.push({
      quem: (b.id || b.className || b.tagName).toString().slice(0, 26),
      y: Math.round(rb.y), h: Math.round(rb.height),
      marginTop: cs.marginTop, marginBottom: cs.marginBottom,
      padding: cs.padding
    });
  });
  // **As CAIXAS** - *input, select, textarea.*
  d.querySelectorAll('input, select, textarea').forEach(function(e, i){
    if (i > 10) return;
    if (e.type === 'hidden') return;
    var re = e.getBoundingClientRect();
    if (re.height < 4) return;
    var cse = getComputedStyle(e);
    out.caixas.push({
      quem: (e.id || e.name || e.tagName).toString().slice(0, 22),
      tipo: e.tagName + (e.type ? ':' + e.type : ''),
      w: Math.round(re.width), h: Math.round(re.height),
      raio: cse.borderRadius, borda: cse.borderWidth, fundo: cse.backgroundColor,
      fonte: cse.fontSize, alturaMin: cse.minHeight
    });
  });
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


def guarda(nome):
    cap = cmd("Page.captureScreenshot", format="png")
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
print("  O `(3)`, O `(4)` E O `(8)` — OS DIALOGOS", flush=True)
print("=" * 96, flush=True)

print("\n  1. abro o dialogo do importar (o `#source-settings` -> o campo de fonte):", flush=True)
print("     " + str(ev("""(function(){
  var b = document.getElementById('source-settings');
  if (!b) return '** sem #source-settings';
  b.click();
  return 'cliquei em Preferencias';
})()""")), flush=True)
time.sleep(2)
guarda("o-dialogo-preferencias.png")

print("\n  2. e o estado do dialogo:", flush=True)
try:
    print(str(ev(MEDIR)), flush=True)
except Exception as e:
    print("     ** " + str(e)[:110], flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o `#source-settings` abre o dialogo de FONTES: o de importar playlist pode ser outro", flush=True)
print("    - e o print e da janela: o que estiver por cima aparece", flush=True)
ws.close()
