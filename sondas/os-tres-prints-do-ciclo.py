"""OS TRES PRINTS DO CICLO — *para OLHAR o conjunto, e nao cada peca sozinha.*

***Cinco correccoes caíram em sitios diferentes:***
    o dock · o dialogo de importar · os icones · o botao de redefinir · o anel

> ***"Eu vi **cada uma** isolada. *Esta sonda tira TRES prints que as mostram
> **juntas** - *e e assim que o operador as vai ver."***

    1. a tela inteira, no Inicio, com som a tocar
    2. o dialogo de importar, no topo (o respiro + o rodape)
    3. o dialogo de Fontes, no topo (o botao de redefinir, que ele nao via)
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
        p["clip"] = clip
    cap = cmd("Page.captureScreenshot", **p)
    d = (cap.get("result") or {}).get("data")
    if not d:
        print(f"     ** {nome}: SEM PRINT", flush=True)
        return
    with open(os.path.join(SAIDA, nome), "wb") as f:
        f.write(base64.b64decode(d))
    print(f"     ** gravado: {nome} ({len(d)//1024} KB)", flush=True)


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
print("  OS TRES PRINTS DO CICLO", flush=True)
print("=" * 96, flush=True)

# **1. A tela inteira, no Inicio, com som.**
print("\n  1. o Inicio inteiro, com som a tocar:", flush=True)
ev("(function(){ location.hash = '#/home'; return 1; })()")
time.sleep(1.5)
ev("""(function(){
  var a = document.getElementById('audio-player');
  if (a && a.paused) { var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle'); if (b) b.click(); }
  return 1;
})()""")
time.sleep(5)
guarda("a-tela-inteira-depois-do-ciclo.png")

# **2. O dialogo de importar, cortado ao topo.**
print("\n  2. e o dialogo de importar, no topo:", flush=True)
ev("(function(){ location.hash = '#/library'; return 1; })()")
time.sleep(2.5)
ev("(function(){ document.getElementById('playlist-import-open').click(); return 1; })()")
time.sleep(2)
clip = json.loads(ev("""JSON.stringify((function(){
  var d = document.getElementById('playlist-import-dialog');
  var r = d.getBoundingClientRect();
  return { x: Math.max(0, Math.round(r.x) - 8), y: Math.max(0, Math.round(r.y) - 8),
           width: Math.round(r.width) + 16, height: 420, scale: 1 };
})())"""))
guarda("o-dialogo-de-importar-no-topo.png", clip)

# **3. O dialogo de Fontes, no topo (o botao de redefinir).**
print("\n  3. e o dialogo de Fontes, no topo:", flush=True)
ev("(function(){ document.getElementById('playlist-import-dialog').close(); return 1; })()")
time.sleep(1)
ev("(function(){ document.getElementById('source-settings').click(); return 1; })()")
time.sleep(2.5)
clip = json.loads(ev("""JSON.stringify((function(){
  var d = document.getElementById('source-dialog');
  var r = d.getBoundingClientRect();
  return { x: Math.max(0, Math.round(r.x) - 8), y: Math.max(0, Math.round(r.y) - 8),
           width: Math.round(r.width) + 16, height: 260, scale: 1 };
})())"""))
guarda("o-botao-de-redefinir-no-topo.png", clip)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - os 'clips' sao em coordenadas CSS, e a escala e 1", flush=True)
print("    - e o print da tela inteira nao mostra o que estiver fora da janela", flush=True)
ws.close()
