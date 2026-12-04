"""O `(11)` — O PAUSE NA VITRINE. *Medido, e agora OLHADO.*

***As palavras dele:***
    "ao apertar pause na vitrine ela sai automaticamente"

***Eu ja medi que ela FICA ABERTA em tres cliques - *mas nunca OLHEI.*
***E a regra `#2` diz olhar - *e foi ela que apanhou o anel a `183px`.***

***Esta sonda:***
    1. abre a vitrine com uma faixa a tocar
    2. prime pause
    3. ** mede se ela fechou **
    4. e tira um PRINT do estado depois do pause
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

ESTADO = """JSON.stringify({
  vitrineHidden: (function(){ var v = document.getElementById('vitrine');
                              return v ? v.hidden : '(sem)'; })(),
  ariaExpanded: (function(){ var b = document.getElementById('vitrine-toggle');
                             return b ? b.getAttribute('aria-expanded') : '(sem)'; })(),
  bodyVitrine: document.body.dataset.vitrine || '(sem)',
  som: (function(){ var a = document.getElementById('audio-player');
                    return a ? { paused: a.paused, t: Math.round(a.currentTime) } : '(sem)'; })(),
  visualizador: document.body.dataset.visualizador || '(sem)'
}, null, 1)"""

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
print("  O `(11)` — O PAUSE NA VITRINE", flush=True)
print("=" * 96, flush=True)

print("\n  1. ponho uma faixa a tocar:", flush=True)
ev("""(function(){
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (b) b.click(); return 1;
})()""")
time.sleep(5)
print("     " + str(ev(ESTADO)), flush=True)

print("\n  2. abro a vitrine, e ligo o visualizador:", flush=True)
ev("(function(){ if (document.getElementById('vitrine').hidden) "
   "document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)
ev("(function(){ if (document.body.dataset.visualizador !== 'ligado') "
   "document.getElementById('vtr-visual-ligar').click(); return 1; })()")
time.sleep(2.5)
print("     ANTES do pause: " + str(ev(ESTADO)), flush=True)
guarda("o-11-antes-do-pause.png")

print("\n  3. e primo PAUSE (o `#vtr-play` da vitrine):", flush=True)
print("     " + str(ev("""(function(){
  var b = document.getElementById('vtr-play');
  if (!b) return '** nao ha #vtr-play';
  b.click();
  return 'cliquei no play da vitrine';
})()""")), flush=True)
time.sleep(2.5)
print("\n  4. e DEPOIS do pause:", flush=True)
print("     " + str(ev(ESTADO)), flush=True)
guarda("o-11-depois-do-pause.png")

print("\n  5. e primo no `#player-toggle` (o pause do dock), para comparar:", flush=True)
ev("(function(){ var b = document.getElementById('player-toggle'); if (b) b.click(); return 1; })()")
time.sleep(2)
print("     " + str(ev(ESTADO)), flush=True)
guarda("o-11-depois-do-pause-do-dock.png")

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o `#vtr-play` pode nao ser o controlo certo: leio o `esperado` antes de clicar", flush=True)
print("    - e o print e da janela inteira: o que estiver por cima aparece", flush=True)
ws.close()
