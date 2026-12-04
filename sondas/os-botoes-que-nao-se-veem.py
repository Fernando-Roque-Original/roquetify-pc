"""OS BOTOES QUE NAO SE VEEM — no tema claro, e por cor.

***As palavras do operador, com print:***
    "alguns botoes nao da pra vr pela cor e por ser preto"

***E o print dele mostra o `Importar para biblioteca` a **PRETO** na imagem 2.***

> ***"Um botao preto sobre um dialogo claro nao e um botao: e um buraco."***

***Esta sonda procura TODOS os botoes com cor de texto escura sobre fundo escuro,
ou clara sobre claro — *em cada um dos 8 temas.*

***E o JS vive no `.mjs` ao lado.**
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
     "import('./sondas/js-dos-botoes.mjs').then(m => process.stdout.write("
     "JSON.stringify({medir: m.MEDIR_BOTOES, abrir: m.ABRIR_DIALOGO})))"],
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

TEMAS = ["dark", "black", "midnight", "soft", "fluent", "galaxy", "hazy", "retroblur"]
print("=" * 84)
print("  OS BOTOES QUE NAO SE VEEM — nos 8 temas")
print("=" * 84)

falhas = 0
for tema in TEMAS:
    cmd("Runtime.evaluate",
        expression="localStorage.setItem('roquetify:appearance:v1',"
                   "JSON.stringify({theme:'" + tema + "', accent:'green', density:'comfortable'}))",
        returnByValue=True)
    cmd("Page.reload", ignoreCache=True)
    time.sleep(10)

    # **Abrir o dialogo do IMPORTAR**, que e o do print do operador.
    ev(JS["abrir"])
    time.sleep(2)

    d = ev(JS["medir"])
    try:
        o = json.loads(d)
    except Exception:
        print(f"  {tema:11} ** a sonda nao devolveu JSON: {str(d)[:80]}")
        continue

    ruins = o.get("ruins") or []
    print()
    print(f"  {tema:11} botoes visiveis={o.get('total')}  ** abaixo de 3:1 = {len(ruins)}**")
    for x in ruins[:5]:
        print(f"      {x['texto']:34} cor={x['cor']:20} fundo={x['fundo']:20} {x['razao']}:1")
    falhas += len(ruins)

print()
print(f"  ** {falhas} botoes abaixo de 3:1, nos 8 temas **")
print()
print("  --- PROVA NEGATIVA ---")
print("    - so os botoes do dialogo do IMPORTAR: as outras telas nao entraram")
print("    - e so o `color` contra o `background`: bordas e icones nao entram")
ws.close()
