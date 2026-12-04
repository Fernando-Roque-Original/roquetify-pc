"""A BUSCA — o submit, o hash, e a sugestao. Um ficheiro, e nao um `-c`."""
import io
import json
import threading
import time
import urllib.request

from websocket import create_connection

JS = io.open(r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP\sondas\js-da-busca-tolerante.mjs",
             encoding="utf-8", errors="replace")

# **O JS vem por um `node` que o exporta em JSON.**
import subprocess
r = subprocess.run(
    ["node", "-e",
     "import('./sondas/js-da-busca-tolerante.mjs').then(m => process.stdout.write("
     "JSON.stringify({buscar: m.BUSCAR('crazy diamond pink floid'), medir: m.MEDIR})))"],
    cwd=r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP",
    capture_output=True, text=True, encoding="utf-8", errors="replace")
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
time.sleep(1)

print("=" * 78)
print("  A BUSCA — o submit, o hash, e a sugestao")
print("=" * 78)

# **1. Ir para a Inicio PRIMEIRO, e ESPERAR.*** *O `hashchange` e assincrono.*
ev("(function(){ location.hash = '#/home'; return location.hash; })()")
time.sleep(3)
print("  antes: hash=" + str(ev("location.hash")))

# **2. E SO DEPOIS submeter.**
print()
print("  a submeter `crazy diamond pink floid`:")
print("    " + str(ev(JS["buscar"])))

# **3. E esperar a rede.**
for espera in (4, 8, 14, 20):
    time.sleep(espera - (0 if espera == 4 else 0) if espera == 4 else 4)
    h = ev("location.hash")
    st = ev("(document.getElementById('source-status')||{}).textContent")
    tem = ev("!!document.querySelector('.sugestao-de-grafia')")
    print(f"    {espera}s: hash={h}")
    print(f"           status={str(st)[:60]}")
    print(f"           sugestao={tem}")
    if tem is True:
        break

print()
print("  O QUE APARECEU:")
print(str(ev(JS["medir"])))

print()
print("  --- PROVA NEGATIVA ---")
print("    - a busca depende da REDE: sem catalogo, nao ha dicionario")
print("    - nao testei o CLIQUE no botao da sugestao")
ws.close()
