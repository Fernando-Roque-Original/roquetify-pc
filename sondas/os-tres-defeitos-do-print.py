"""O `(10)` — OS TRES DEFEITOS QUE O PRINT APANHOU, e nenhum numero meu.

***Eu abri o print e olhei. E vi:***

    1. o anel DESENHA-SE ..................................... ** funciona **
    2. mas esta DESCENTRADO - *a direita e abaixo do disco*
    3. e passa POR CIMA do titulo "Pos (Ao Vivo)"
    4. e a barra diz ** 0:00 / 0:00 ** ... *com a musica a tocar ha 10 segundos*

> ***"Tres defeitos que 40 medicoes nao apanharam, e um print apanhou."***

***Esta sonda mede os tres:***
    - o centro do canvas contra o centro do DISCO
    - o `z-index` do canvas contra o do titulo
    - e quem escreve o `0:00`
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

GEOMETRIA = """(function(){
  function cx(e){ var r = e.getBoundingClientRect(); return {
    x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
    centroX: Math.round(r.x + r.width / 2), centroY: Math.round(r.y + r.height / 2),
    z: getComputedStyle(e).zIndex, pos: getComputedStyle(e).position };
  }
  var out = {};
  // **1. OS DOIS CENTROS.**
  var canvas = document.getElementById('vitrine-visualizador');
  var capa = document.getElementById('vitrine-capa') || document.querySelector('#vitrine img');
  if (canvas) out.canvasDoAnel = cx(canvas);
  if (capa) out.capa = cx(capa);
  if (canvas && capa) {
    var a = cx(canvas), b = cx(capa);
    out.desvio = { x: a.centroX - b.centroX, y: a.centroY - b.centroY,
                   tamanhoDoDisco: b.w + 'x' + b.h, tamanhoDoAnel: a.w + 'x' + a.h };
  }
  // **2. O TITULO - *passa por cima ou por baixo?*
  var titulo = document.getElementById('vitrine-title');
  if (titulo) out.titulo = cx(titulo);
  // **3. E A BARRA DE DURACAO.**
  var atual = document.getElementById('player-current') || document.querySelector('[id*=current]');
  var total = document.getElementById('player-duration') || document.querySelector('[id*=duration]');
  out.barra = {
    atual: atual ? { id: atual.id, texto: (atual.textContent || '').trim() } : '(sem)',
    total: total ? { id: total.id, texto: (total.textContent || '').trim() } : '(sem)'
  };
  // **4. E o som, que e a prova.**
  var au = document.getElementById('audio-player');
  out.som = au ? { currentTime: Math.round(au.currentTime * 10) / 10,
                   duration: isFinite(au.duration) ? Math.round(au.duration) : null,
                   readyState: au.readyState } : '(sem)';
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
time.sleep(3.0)

print("=" * 96)
print("  OS TRES DEFEITOS QUE O PRINT APANHOU")
print("=" * 96)
print()
print(str(ev(GEOMETRIA)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - o `z-index` so decide dentro do mesmo contexto de empilhamento")
print("    - e a barra pode ser escrita por transform, e nao por texto")
ws.close()
