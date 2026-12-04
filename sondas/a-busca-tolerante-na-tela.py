"""
A BUSCA TOLERANTE NA TELA — e o JS vive noutro ficheiro.

***Por que:*** *eu quebrei o `\"\"\"` aninhado quatro vezes hoje, sempre no mesmo sitio.*

> ***"O instrumento que eu estrago a escrever nao mede nada."***

***O `js-da-busca-tolerante.mjs` tem o JavaScript, e este ficheiro so o le.***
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

# **E o JS vem por um `node` que o exporta em JSON** - *assim nao ha string nenhuma aqui.*
r = subprocess.run(
    ["node", "-e",
     "import('./sondas/js-da-busca-tolerante.mjs').then(m => "
     "process.stdout.write(JSON.stringify({buscar: m.BUSCAR('crazy diamond pink floid'), "
     "buscarCerta: m.BUSCAR('crazy diamond pink floyd'), "
     "medir: m.MEDIR, tem: m.TEM_SUGESTAO})))"],
    cwd=APP, capture_output=True, text=True, encoding="utf-8", errors="replace")
if r.returncode != 0:
    print("  ** o node falhou: " + (r.stderr or "")[:300])
    raise SystemExit(1)
JS = json.loads(r.stdout)
print(f"  o JS carregado: {len(JS['medir'])} bytes de `MEDIR`")

# **A versao, antes de medir.**
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
V_CSS = (re.search(r"styles\.css\?v=(\d+)", h) or [None, "?"])[1]
V_APP = (re.search(r"app\.js\?v=(\d+)", h) or [None, "?"])[1]
print(f"  o index.html pede: styles.css?v={V_CSS}   app.js?v={V_APP}")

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

cmd("Page.reload", ignoreCache=True)
time.sleep(14)

V = ev("(function(){var o={};for(var i=0;i<document.styleSheets.length;i++){var f=document.styleSheets[i];"
       "if(f.href&&f.href.indexOf('styles.css')>=0)o.css=f.href.split('?v=')[1];}"
       "performance.getEntriesByType('resource').forEach(function(e){"
       "if(e.name.indexOf('/src/app.js')>=0)o.app=e.name.split('?v=')[1];});"
       "return JSON.stringify(o);})()")
print(f"  a pagina carregou: {V}")
v = json.loads(V) if isinstance(V, str) and V.startswith("{") else {}
if str(v.get("css")) != V_CSS or str(v.get("app")) != V_APP:
    print(f"  ** A VERSAO NAO BATE: pagina={v}  disco=css {V_CSS} / app {V_APP}")
    print("  ** NAO VOU MEDIR.")
    ws.close()
    raise SystemExit(1)
print("  ok: as versoes batem. A medir.")

print()
print("=" * 78)
print("  A BUSCA TOLERANTE, NA TELA")
print("=" * 78)

print()
print("  1. a buscar `crazy diamond pink floid` (com o erro do operador)")
ev(JS["buscar"])
time.sleep(10)
print()
print("  O QUE APARECEU:")
print(str(ev(JS["medir"])))

print()
print("  2. e a MESMA busca, com a grafia CERTA (`floyd`)")
ev(JS["buscarCerta"])
time.sleep(10)
print("    a caixa da sugestao: " + str(ev(JS["tem"])))

print()
print("  --- PROVA NEGATIVA ---")
print("    - a busca depende da REDE: se o catalogo publico nao responder,")
print("      o `allItems` fica vazio e nao ha dicionario -> sem sugestao")
print("    - nao testei o CLIQUE no botao da sugestao")
print("    - e nao medi noutros temas nem noutras larguras")
ws.close()
