"""O `(6)` e o `(10)` — o botao que devia estar so na vitrine, e o `⋮` sem titulo.

***O `(6)`, com as palavras do operador:***
    "ESSE BOTAO ERA PARA APARECER SOMENTE DENTRO DA VITRINE"
***E depois, com mais precisao:***
    "o botao de mudar o disco para quadrado ou redondo so era para aparecer
     dentro da vitrine ate porque fora dela nao da pra ver o disco"

***E a razao dele e logica:*** *o `#disco-toggle` esta na **barra do dock**, e
fora da vitrine **nao ha disco nenhum** para ele mudar.*

> ***"Um controlo que muda o que nao esta a vista nao tem o que mudar."***

***O `(10)`, com as palavras dele:***
    "botao sem informaçao ao passar o mouse em cima da capa de alguma musica
     nao sei oq faz e sem icone"

***E este mede-se todo:*** *o `title`, o `aria-label`, e o `svg`.*
"""
import io
import json
import os
import re
import subprocess
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"

r = subprocess.run(
    ["node", "-e",
     "import('./sondas/js-do-dock.mjs').then(m => process.stdout.write("
     "JSON.stringify({dock: m.O_DOCK, capa: m.A_CAPA})))"],
    cwd=APP, capture_output=True, text=True, encoding="utf-8", errors="replace")
if r.returncode != 0:
    print("  ** o node falhou: " + (r.stderr or "")[:300])
    raise SystemExit(1)
JS = json.loads(r.stdout)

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
        return "** " + str((e.get("exception") or {}).get("description", ""))[:220]
    return (res.get("result") or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
# =========================================================================
# ***E A PAGINA TEM DE SER RECARREGADA ANTES DE MEDIR***
# =========================================================================
# **MEDIDO em 22/10/2026:** *esta sonda era a UNICA das minhas que nao
# recarregava — e mediu `** SEM TITLE **` num codigo que ja os tinha.*
#
# > ***"A sonda mede o que esta carregado, e o que estava carregado era a versao
# > anterior — *a licao `#3`, recarregar antes de medir."***
#
# ***E a versao, para eu saber o que estou a medir.***
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
V_APP = (re.search(r"app\.js\?v=(\d+)", h) or [None, "?"])[1]
print(f"  o index.html pede: app.js?v={V_APP}")
cmd("Page.reload", ignoreCache=True)
time.sleep(14)
V = ev("(function(){var o='?';performance.getEntriesByType('resource').forEach(function(e){"
       "if(e.name.indexOf('/src/app.js')>=0)o=e.name.split('?v=')[1];});return o;})()")
print(f"  a pagina carregou: app.js?v={V}")
if str(V) != V_APP:
    print("  ** A VERSAO NAO BATE — NAO VOU MEDIR.")
    ws.close()
    raise SystemExit(1)
time.sleep(1)

print("=" * 78)
print("  O `(6)`: a barra do dock, botao a botao")
print("=" * 78)
print()
print(str(ev(JS["dock"])))

print()
print("=" * 78)
print("  E o `(10)`: o botao da CAPA")
print("=" * 78)
print()
print(str(ev(JS["capa"])))

print()
print("  --- PROVA NEGATIVA ---")
print("    - so a barra do dock e a capa: os cartoes da lista nao entraram")
print("    - e nao testei o hover de verdade: leio o `title`, e nao o balao")
ws.close()
