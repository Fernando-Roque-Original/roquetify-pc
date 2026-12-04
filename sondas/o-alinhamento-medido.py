"""O (4) — o ALINHAMENTO. A sidebar no tema claro, e o "Ordenar" na Biblioteca.

***O operador apontou-os com print:***
    "Inicio (a sidebar a esquerda tem um retangulo VAZIO no lugar do 'Biblioteca')"
    "a Biblioteca (o 'Ordenar' e o seletor de vista parecem desalinhados com o
     'Importar playlist'/'Nova playlist')"

***E esta sonda mede a POSICAO de cada um*** — *em coordenadas de linha, que e
o que faz uma coisa parecer alinhada ou nao.*

> ***"Alinhamento nao se ve na cor: ve-se no `y` de cada elemento."***

***O JS vive no `.mjs` ao lado, porque eu ja quebrei o `\"\"\"` quatro vezes.***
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
     "import('./sondas/js-do-alinhamento.mjs').then(m => process.stdout.write("
     "JSON.stringify({inicio: m.NA_INICIO, biblioteca: m.NA_BIBLIOTECA})))"],
    cwd=APP, capture_output=True, text=True, encoding="utf-8", errors="replace")
if r.returncode != 0:
    print("  ** o node falhou: " + (r.stderr or "")[:300])
    raise SystemExit(1)
JS = json.loads(r.stdout)

h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
V_CSS = (re.search(r"styles\.css\?v=(\d+)", h) or [None, "?"])[1]
print(f"  o index.html pede styles.css?v={V_CSS}")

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
# O TEMA CLARO E O ESCURO — porque o defeito da sidebar e SO no claro
# =========================================================================
for tema, nome in (("hazy", "CLARO (hazy)"), ("dark", "ESCURO (dark)")):
    cmd("Runtime.evaluate",
        expression="localStorage.setItem('roquetify:appearance:v1',"
                   "JSON.stringify({theme:'" + tema + "', accent:'amber', density:'comfortable'}))",
        returnByValue=True)
    cmd("Page.reload", ignoreCache=True)
    time.sleep(11)

    V = ev("(function(){for(var i=0;i<document.styleSheets.length;i++){var f=document.styleSheets[i];"
           "if(f.href&&f.href.indexOf('styles.css')>=0)return f.href.split('?v=')[1];}return '?';})()")
    print()
    print("=" * 78)
    print(f"  O TEMA {nome}   (styles.css?v={V})")
    print("=" * 78)

    # **A INICIO**
    ev("(function(){ location.hash = '#/home'; return 1; })()")
    time.sleep(4)
    print()
    print("  --- A SIDEBAR, na Inicio ---")
    print(str(ev(JS["inicio"])))

    # **A BIBLIOTECA**
    ev("(function(){ location.hash = '#/library'; return 1; })()")
    time.sleep(4)
    print()
    print("  --- A BIBLIOTECA ---")
    print(str(ev(JS["biblioteca"])))

print()
print("  --- PROVA NEGATIVA ---")
print("    - so a Inicio e a Biblioteca; as outras telas nao entraram")
print("    - e so `1920x1009`: outras larguras mudam o alinhamento")
print("    - o alinhamento VERTICAL entre elementos de linhas diferentes nao e medido")
ws.close()
