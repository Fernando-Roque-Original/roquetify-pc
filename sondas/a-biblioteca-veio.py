"""A BIBLIOTECA — a tela esta desenhada ANTES de eu medir?

***A sonda anterior mediu tudo a `0x0` e disse "ALINHADO".***
*Um `0` nao e uma medida: e a ausencia dela.*

> ***"Um `0x0` nao e um elemento alinhado: e um elemento que nao existe."***

***Esta versao ESPERA pela tela, e RECUSA medir se ela nao veio.***
"""
import io
import json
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
     "JSON.stringify({bib: m.NA_BIBLIOTECA})))"],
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
time.sleep(1)

# =========================================================================
# 1. IR PARA A BIBLIOTECA, e CONFIRMAR que chegou
# =========================================================================
print("=" * 78)
print("  A BIBLIOTECA — a tela veio?")
print("=" * 78)
print()
print("  1. a navegar para `#/library`")
ev("(function(){ location.hash = '#/library'; return 1; })()")

# **Espera pela tela, e nao por um numero de segundos.**
veio = False
for tentativa in range(12):
    time.sleep(2)
    estado = ev("""JSON.stringify({
      hash: location.hash,
      titulo: document.title,
      itens: document.querySelectorAll('#library-grid > *, .library-row, .playlist-card').length,
      temImportar: !!document.getElementById('playlist-import'),
      temCriar: !!document.getElementById('playlist-create')
    })""")
    try:
        e = json.loads(estado)
    except Exception:
        e = {}
    print(f"    {2 * (tentativa + 1)}s: titulo=\"{str(e.get('titulo'))[:34]}\"  "
          f"importar={e.get('temImportar')}  criar={e.get('temCriar')}  itens={e.get('itens')}")
    if e.get("temCriar") or e.get("temImportar"):
        veio = True
        break

if not veio:
    print()
    print("  ** A BIBLIOTECA NAO VEIO: os botoes nao existem no DOM.")
    print("     Sem eles nao ha alinhamento a medir — e eu NAO vou medir zeros.")
    ws.close()
    raise SystemExit(1)

print()
print("  ok: a tela veio. A medir.")
print()
print(str(ev(JS["bib"])))

print()
print("  --- PROVA NEGATIVA ---")
print("    - so a Biblioteca; e so `1920x1009`")
print("    - so os controles do cabecalho: as linhas da lista nao entraram")
ws.close()
