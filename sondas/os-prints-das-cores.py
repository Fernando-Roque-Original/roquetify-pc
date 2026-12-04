"""OS PRINT S — *porque a regra `#2` diz OLHAR, e nao so medir.*

***O que eu corrigi neste ciclo, e que aparece em TODAS as telas:***

    `.extension-actions button` ... o botao "Preferencias", no TOPO
    `.primary-nav a b` ............ o badge `#favorite-count`, na barra lateral
    `.track-context-menu` ......... o menu, em qualquer faixa

> ***"Tres componentes que eu mudei de cor - *e a ultima vez que eu mudei cores
> sem olhar, o anel ficou a `183px` do disco."***

***Esta sonda tira QUATRO prints:***
    1. o Inicio, no tema claro (`hazy`) - *onde estavam os defeitos*
    2. o Inicio, no tema `dark` - *para confirmar que nao parti o escuro*
    3. o menu de contexto aberto, no `hazy`
    4. a Biblioteca, no `hazy`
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
        raise RuntimeError(str((e.get("exception") or {}).get("description", ""))[:100])
    if "value" not in (res.get("result") or {}):
        raise RuntimeError("sem valor")
    return res["result"]["value"]


def guarda(nome):
    cap = cmd("Page.captureScreenshot", format="png")
    dados = (cap.get("result") or {}).get("data")
    if not dados:
        print(f"     ** {nome}: SEM PRINT (a janela pode estar em 2o plano)", flush=True)
        return
    caminho = os.path.join(SAIDA, nome)
    with open(caminho, "wb") as f:
        f.write(base64.b64decode(dados))
    print(f"     ** gravado: {nome}  ({len(dados) // 1024} KB)", flush=True)


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")

print("=" * 96, flush=True)
print("  OS PRINTS — para OLHAR as correccoes de cor", flush=True)
print("=" * 96, flush=True)

# **1. O `hazy`, no Inicio.**
print("\n  1. o tema hazy, no Inicio:", flush=True)
ev("(function(){ try { localStorage.setItem('roquetify:appearance:v1', JSON.stringify({theme:'hazy'})); } catch(e){} return 1; })()")
ev("(function(){ location.hash = '#/home'; return 1; })()")
time.sleep(0.3)
cmd("Page.reload", ignoreCache=True)
time.sleep(7)
guarda("a-correccao-no-hazy-inicio.png")

# **2. E o MENU de contexto, no `hazy`.**
print("\n  2. e o menu de contexto, no hazy:", flush=True)
ev("(function(){ var b = document.getElementById('player-add-playlist'); if (b) b.click(); return 1; })()")
time.sleep(1.0)
guarda("a-correccao-no-hazy-menu.png")

# **3. A Biblioteca, no `hazy`.**
print("\n  3. e a Biblioteca, no hazy:", flush=True)
ev("(function(){ document.body.click(); location.hash = '#/library'; return 1; })()")
time.sleep(2.5)
guarda("a-correccao-no-hazy-biblioteca.png")

# **4. E o `dark`, para confirmar que o escuro nao mudou.**
print("\n  4. e o tema dark, no Inicio:", flush=True)
ev("(function(){ try { localStorage.setItem('roquetify:appearance:v1', JSON.stringify({theme:'dark'})); } catch(e){} return 1; })()")
ev("(function(){ location.hash = '#/home'; return 1; })()")
time.sleep(0.3)
cmd("Page.reload", ignoreCache=True)
time.sleep(7)
guarda("a-correccao-no-dark-inicio.png")

print("\n  --- PROVA NEGATIVA ---", flush=True)
print("    - o `captureScreenshot` devolve 0 bytes com a janela em 2o plano", flush=True)
print("    - e os prints sao do tamanho da janela: o que estiver por cima aparece", flush=True)
ws.close()
