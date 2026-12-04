"""O `(10)` — A COROA DO ANEL, e nao o centro.

***O erro de instrumento `#17`, e e o mais instrutivo:***

    eu medi o ** CENTRO ** do canvas, e deu `0,0,0,0` (transparente)
    -> e eu quase conclui «nao desenha nada»

> ***"Um ANEL tem o centro VAZIO: *medir o centro e medir o sitio onde ele
> NAO esta. *O instrumento estava a olhar para o buraco do anel."***

***E o erro `#16`, antes dele:*** *eu presumi que o visualizador estava desligado,
e ele estava **ligado** — *o clique que eu dei **desligou-o**.*

***Esta sonda: ***
    1. LE o estado (nao presume)
    2. liga-o pelo estado lido
    3. e mede uma **COROA** de pixels a varias distancias do centro
    4. e conta quantos pixels tem tinta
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

# **A COROA: conto os pixels com tinta em aneis concentricos.**
COROA = """(function(){
  var c = document.getElementById('vitrine-visualizador');
  if (!c) return JSON.stringify({ erro: 'sem canvas' });
  var out = {
    bodyVisualizador: document.body.dataset.visualizador || '(sem)',
    bodyDisco: document.body.dataset.disco || '(sem)',
    rect: (function(){ var r = c.getBoundingClientRect();
      return Math.round(r.width) + 'x' + Math.round(r.height) + ' visivel=' + (r.width > 2); })(),
    bitmap: c.width + 'x' + c.height
  };
  if (c.width < 2) { out.coroa = '(bitmap vazio)'; return JSON.stringify(out, null, 1); }
  var ctx = c.getContext('2d');
  if (!ctx) { out.coroa = '(sem contexto 2d)'; return JSON.stringify(out, null, 1); }
  var cx = Math.floor(c.width / 2), cy = Math.floor(c.height / 2);
  // **Leio uma FAIXA horizontal inteira, do centro para a direita.**
  var faixa = [];
  try {
    var dados = ctx.getImageData(cx, cy, Math.floor(c.width / 2) - 2, 1).data;
    var comTinta = 0, ultimoComTinta = 0;
    for (var i = 0; i < dados.length; i += 4) {
      var a = dados[i + 3];
      if (a > 8) { comTinta++; ultimoComTinta = i / 4; }
    }
    out.faixaDoCentroParaFora = {
      pixelsLidos: dados.length / 4,
      pixelsComTinta: comTinta,
      ultimoPixelComTinta: ultimoComTinta,
      // **E os primeiros 12 pixels, para eu ver ONDE a tinta comeca.**
      primeiros12: (function(){
        var r = [];
        for (var k = 0; k < 12 && k * 4 + 3 < dados.length; k++) {
          r.push(dados[k * 4 + 3]);
        }
        return r.join(',');
      })()
    };
  } catch (e) { out.faixaDoCentroParaFora = '** ' + String(e).slice(0, 50); }
  // **E conto a tinta em TODO o canvas, amostrando de 4 em 4 pixels.**
  try {
    var todo = ctx.getImageData(0, 0, c.width, c.height).data;
    var total = 0;
    for (var j = 3; j < todo.length; j += 16) { if (todo[j] > 8) total++; }
    out.tintaNoCanvas = { amostras: Math.floor(todo.length / 16), comTinta: total };
  } catch (e) { out.tintaNoCanvas = '** ' + String(e).slice(0, 50); }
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
print("  (10) A COROA DO ANEL — e nao o centro")
print("=" * 96)

# **1. LEIO o estado, em vez de o presumir.**
print("\n  1. o estado LIDO (nao presumido):")
print("     " + str(ev("JSON.stringify({visualizador: document.body.dataset.visualizador, "
                        "pressed: document.getElementById('vtr-visual-ligar').getAttribute('aria-pressed')})")))

# **2. E garanto que fica LIGADO** - *so clico se estiver desligado.*
print("\n  2. e garanto que fica LIGADO:")
print("     " + str(ev("""(function(){
  var b = document.getElementById('vtr-visual-ligar');
  var ligado = document.body.dataset.visualizador === 'ligado';
  if (!ligado) { b.click(); return 'estava desligado: cliquei'; }
  return 'ja estava ligado: nao toquei';
})()""")))
time.sleep(2.0)
print("     e agora: " + str(ev("JSON.stringify({visualizador: document.body.dataset.visualizador})")))

print("\n  3. e a MUSICA a tocar, porque o anel le o som:")
print("     " + str(ev("""(function(){
  var a = document.querySelector('audio');
  if (!a) return '** nao ha <audio>';
  a.muted = true;
  var p = a.play();
  if (p && p.catch) p.catch(function(e){});
  return 'paused=' + a.paused;
})()""")))
time.sleep(3.5)

print("\n  4. e a COROA, medida:")
print(str(ev(COROA)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - a faixa e HORIZONTAL e so para a direita: nao vejo o lado esquerdo")
print("    - e o `play()` pode nao ter som, logo o anel pode ficar vazio de dados")
ws.close()
