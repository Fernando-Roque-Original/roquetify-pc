"""O `(10)` — A RESPOSTA DA PROPRIA APP: `Roquetify.audio().motivo`.

***E eu andei 8 rondas a deduzir a causa por dentro.***

    app.js L7553  audio: () => Object.freeze({
    L7554    disponivel: motorDeCrossfade.disponivel,
    L7555    motivo: ** motorDeCrossfade.motivo **,      <<< uma FRASE, em portugues
    L7561    saida: motorDeCrossfade.alcaDeSaida(),
          }),

> ***"Antes de deduzir uma causa, procura se a app JA A DIZ."***

***Esta sonda:***
    1. toca uma faixa a SERIO (`currentTime` a andar)
    2. abre a vitrine e liga o visualizador
    3. ** pergunta o `motivo` a app **
    4. e mede a coroa do anel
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

DIAGNOSTICO = """(function(){
  var out = {};
  // **1. O diagnostico da PROPRIA app.**
  try {
    out.roquetify = (globalThis.Roquetify && typeof globalThis.Roquetify.audio === 'function')
      ? globalThis.Roquetify.audio()
      : '(sem Roquetify.audio)';
  } catch (e) { out.roquetify = '** ' + String(e).slice(0, 80); }
  // **2. O som, que e a prova.**
  var a = document.getElementById('audio-player');
  out.som = a ? { src: String(a.currentSrc || '').slice(0, 60), paused: a.paused,
                  currentTime: Math.round(a.currentTime * 100) / 100,
                  readyState: a.readyState } : '(sem audio)';
  // **3. O visualizador.**
  out.visualizador = {
    body: document.body.dataset.visualizador || '(sem)',
    canvas: (function(){
      var c = document.getElementById('vitrine-visualizador');
      return c ? c.width + 'x' + c.height : '(sem)';
    })()
  };
  // **4. E a coroa do anel.**
  var c = document.getElementById('vitrine-visualizador');
  if (c && c.width > 2) {
    try {
      var ctx = c.getContext('2d');
      var todo = ctx.getImageData(0, 0, c.width, c.height).data;
      var comTinta = 0, total = 0;
      for (var j = 3; j < todo.length; j += 16) { total++; if (todo[j] > 8) comTinta++; }
      out.anel = { amostras: total, comTinta: comTinta };
    } catch (e) { out.anel = '** ' + String(e).slice(0, 50); }
  } else { out.anel = '(canvas vazio)'; }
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

print("=" * 100)
print("  (10) A RESPOSTA DA PROPRIA APP")
print("=" * 100)

print("\n  1. com a app em silencio:")
print(str(ev(DIAGNOSTICO)))

print("\n  2. ponho uma faixa a tocar:")
print("     " + str(ev("""(function(){
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (!b) return '** sem botao';
  b.click();
  return 'cliquei';
})()""")))
time.sleep(5.0)

print("\n  3. abro a vitrine e ligo o visualizador:")
ev("(function(){ if (document.getElementById('vitrine').hidden) "
   "document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)
ev("(function(){ if (document.body.dataset.visualizador !== 'ligado') "
   "document.getElementById('vtr-visual-ligar').click(); return 1; })()")
time.sleep(2.5)

print("\n  4. E AGORA, com som a tocar, o diagnostico da app:")
print(str(ev(DIAGNOSTICO)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - o `Roquetify.audio()` e um RETRATO: pode nao reflectir um estado a meio")
print("    - e a coroa conta 1 em cada 4 pixels: *um anel fino pode escapar")
ws.close()
