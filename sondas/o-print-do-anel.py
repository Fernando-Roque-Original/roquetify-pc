"""O `(10)` — O PRINT. *Porque medir numeros nao e OLHAR.*

***A regra `#2` do operador:***
    "OLHAR A TELA: print via CDP 9333, e eu ABRO o print e olho"

***E os numeros dizem:*** *19695 operacoes de desenho, a coroa com tinta, o som a entrar.
***Mas eu ainda nao VI o anel.***

***Esta sonda:***
    1. poe a musica, abre a vitrine, liga o visualizador
    2. espera o desenho estabilizar
    3. ** captura a tela inteira ** e grava o PNG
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
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))))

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
    while time.time() - t0 < 90:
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

print("\n  1. a tocar uma faixa:")
ev("""(function(){
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (b) b.click(); return 1;
})()""")
time.sleep(5.0)

print("  2. a abrir a vitrine (e o proprio `alternarAVitrine` que agora sincroniza):")
ev("(function(){ if (document.getElementById('vitrine').hidden) "
   "document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2.0)

print("  3. a ligar o visualizador, se nao estiver:")
ev("(function(){ if (document.body.dataset.visualizador !== 'ligado') "
   "document.getElementById('vtr-visual-ligar').click(); return 1; })()")
time.sleep(3.5)

print("\n  4. o estado, antes do print:")
print("     " + str(ev("""JSON.stringify((function(){
  var r = Roquetify.visualizador();
  var c = document.getElementById('vitrine-visualizador');
  var t = 0;
  if (c && c.width > 2) {
    var d = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    for (var i = 3; i < d.length; i += 16) if (d[i] > 8) t++;
  }
  return { temNo: r.temNo, motivo: r.motivo, canvas: r.canvas, comTinta: t,
           som: (function(){ var a = document.getElementById('audio-player');
                             return a ? Math.round(a.currentTime) : 0; })() };
})())""")))

print("\n  5. e o PRINT:")
captura = cmd("Page.captureScreenshot", format="png")
dados = (captura.get("result") or {}).get("data")
if not dados:
    print("     ** SEM PRINT: " + json.dumps(captura)[:200])
else:
    nome = "o-anel-do-equalizador.png"
    caminho = os.path.join(SAIDA, nome)
    with open(caminho, "wb") as f:
        f.write(base64.b64decode(dados))
    print(f"     ** gravado: {caminho} **")
    print(f"     ** {len(dados) // 1024} KB de base64 **")

print()
print("  --- PROVA NEGATIVA ---")
print("    - o print e do tamanho da janela: se ela estiver coberta, sai o que esta a frente")
print("    - e o `captureScreenshot` devolve 0 bytes com a janela em segundo plano")
ws.close()
