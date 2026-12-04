"""O `(10)` — COM UMA FAIXA A TOCAR DE VERDADE.

***O erro `#18`, e e o mais grave de todos:***

    eu pedi `play()` num `<audio>` com `src = ""` e `readyState = 0`
    -> `paused` ficou ** false **
    -> e eu escrevi «a musica esta a tocar» ** durante cinco rondas **

> ***"Eu CRIEI a condicao que julgava estar a medir. *O `paused: false` era o meu
> proprio `play()` num elemento VAZIO."***

***E nao havia `<video>`, nem `<iframe>`, nem YouTube - *logo nao havia som nenhum.***

***Esta sonda: ***
    1. procura uma faixa no catalogo
    2. ** toca-a pelo caminho do app ** (um clique verdadeiro)
    3. confirma `currentTime > 0` (que e a unica prova de som)
    4. so entao mede a coroa do anel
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

# **A PROVA DE SOM: `currentTime` a andar, e nao o `paused`.**
SOM = """JSON.stringify((function(){
  var a = document.getElementById('audio-player');
  if (!a) return { erro: 'sem #audio-player' };
  return {
    src: String(a.currentSrc || a.src || '').slice(0, 70),
    paused: a.paused,
    currentTime: Math.round(a.currentTime * 100) / 100,
    duration: isFinite(a.duration) ? Math.round(a.duration) : null,
    readyState: a.readyState,
    volume: a.volume
  };
})())"""

# **A COROA, com o canvas a serio.**
COROA = """(function(){
  var c = document.getElementById('vitrine-visualizador');
  if (!c || c.width < 2) return JSON.stringify({ erro: 'canvas vazio', rect: c ? c.width : 0 });
  var ctx = c.getContext('2d');
  if (!ctx) return JSON.stringify({ erro: 'sem contexto' });
  var todo = ctx.getImageData(0, 0, c.width, c.height).data;
  var comTinta = 0, total = 0;
  for (var j = 3; j < todo.length; j += 16) { total++; if (todo[j] > 8) comTinta++; }
  // **E a faixa horizontal do centro para fora.**
  var cx = Math.floor(c.width / 2), cy = Math.floor(c.height / 2);
  var faixa = ctx.getImageData(cx, cy, Math.floor(c.width / 2) - 2, 1).data;
  var tintaNaFaixa = 0;
  for (var i = 3; i < faixa.length; i += 4) { if (faixa[i] > 8) tintaNaFaixa++; }
  return JSON.stringify({
    bitmap: c.width + 'x' + c.height,
    bodyVisualizador: document.body.dataset.visualizador || '(sem)',
    tintaNoCanvas: { amostras: total, comTinta: comTinta },
    tintaNaFaixaDoCentro: tintaNaFaixa
  }, null, 1);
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

# **1. Abro a vitrine e ligo o visualizador.**
ev("(function(){ if (document.getElementById('vitrine').hidden) "
   "document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)
ev("(function(){ if (document.body.dataset.visualizador !== 'ligado') "
   "document.getElementById('vtr-visual-ligar').click(); return 1; })()")
time.sleep(1.5)

print("=" * 100)
print("  (10) COM UMA FAIXA A TOCAR DE VERDADE")
print("=" * 100)

print("\n  1. o som, ANTES:")
print("     " + str(ev(SOM)))

print("\n  2. a procurar uma faixa e a clicar no play dela:")
print("     " + str(ev("""(function(){
  // **Procuro um botao de tocar numa faixa, e clico.**
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (!b) return '** nao achei botao';
  b.click();
  return 'cliquei em ' + (b.id || b.className);
})()""")))
time.sleep(5.0)
print("     e o som, DEPOIS: " + str(ev(SOM)))

print("\n  3. e outra vez, com mais tempo:")
time.sleep(4.0)
print("     " + str(ev(SOM)))

print("\n  4. e a COROA do anel, so se houver som:")
som = ev(SOM)
try:
    o = json.loads(som)
    if (o.get("currentTime") or 0) > 0.2:
        print("     ** HÁ SOM (currentTime=" + str(o["currentTime"]) + ") — meço a coroa:")
        print(str(ev(COROA)))
    else:
        print("     ** NAO HÁ SOM (currentTime=" + str(o.get("currentTime")) + ", readyState="
              + str(o.get("readyState")) + ")")
        print("     ** logo o anel NAO TEM O QUE DESENHAR, e nao posso concluir nada do `(10)`")
except Exception as e:
    print("     ** " + str(e)[:100])

print()
print("  --- PROVA NEGATIVA ---")
print("    - so clico uma vez: se a faixa nao carregar, nao insisto")
print("    - e `currentTime > 0.2` e a UNICA prova de som que eu aceito")
ws.close()
