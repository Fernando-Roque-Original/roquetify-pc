"""A SEGUNDA LISTA — a medicao de PARTIDA dos onze.

***Mede, antes de eu tocar em nada:***
    (1) o `+` da capa, e todos os botoes do dock
    (2) a barra de duraçao, e o polegar
    (6) o repetir: o do dock contra o da vitrine
    (7) os botoes do TOPO da Fila
    (11) a vitrine FECHA quando se prime pause?

> ***"Antes de construir o novo, confirmo que o que eu ja fiz nao esta a estragar o
> que o operador usa."***

***E as duas promessas:*** *o `?v=` conferido, a pagina recarregada, e o print olhado.*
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
     "import('./sondas/js-da-segunda-lista.mjs').then(m => process.stdout.write("
     "JSON.stringify({dock: m.O_DOCK_INTEIRO, fila: m.A_FILA, rep: m.A_VITRINE_REPETIR})))"],
    cwd=APP, capture_output=True, text=True, encoding="utf-8", errors="replace")
if r.returncode != 0:
    print("  ** o node falhou: " + (r.stderr or "")[:300])
    raise SystemExit(1)
JS = json.loads(r.stdout)

h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
V_CSS = (re.search(r"styles\.css\?v=(\d+)", h) or [None, "?"])[1]
V_APP = (re.search(r"app\.js\?v=(\d+)", h) or [None, "?"])[1]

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
print(f"  o index.html pede: styles.css?v={V_CSS}  app.js?v={V_APP}")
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
    print("  ** A VERSAO NAO BATE — NAO VOU MEDIR.")
    ws.close()
    raise SystemExit(1)

print()
print("=" * 84)
print("  (1) O DOCK, E O `+` DA CAPA")
print("=" * 84)
print(str(ev(JS["dock"])))

print()
print("=" * 84)
print("  (6) O REPETIR — o do dock contra o da vitrine")
print("=" * 84)
print(str(ev(JS["rep"])))

# =========================================================================
# (6) e os TRES estados do repetir do dock
# =========================================================================
print()
print("  e os TRES estados do `#player-repeat`, a clicar:")
for i in range(4):
    ev("(function(){ document.getElementById('player-repeat').click(); return 1; })()")
    time.sleep(0.5)
    d = ev("""JSON.stringify({
      aria: document.getElementById('player-repeat').getAttribute('aria-pressed'),
      title: document.getElementById('player-repeat').title,
      vtr: document.getElementById('vtr-repeat') ?
           document.getElementById('vtr-repeat').getAttribute('aria-pressed') : null,
      vtrTitle: document.getElementById('vtr-repeat') ? document.getElementById('vtr-repeat').title : null
    })""")
    print(f"    clique {i + 1}: {d}")

# =========================================================================
# (7) A FILA
# =========================================================================
print()
print("=" * 84)
print("  (7) OS BOTOES DO TOPO DA FILA")
print("=" * 84)
ev("(function(){ var b = document.getElementById('queue-toggle'); if (b) b.click(); return 1; })()")
time.sleep(2)
print(str(ev(JS["fila"])))

# =========================================================================
# (11) A VITRINE FECHA QUANDO SE PRIME PAUSE?
# =========================================================================
print()
print("=" * 84)
print("  (11) A VITRINE FECHA QUANDO SE PRIME PAUSE?")
print("=" * 84)
ev("(function(){ var b = document.getElementById('vitrine-toggle'); if (b) b.click(); return 1; })()")
time.sleep(2)
antes = ev("JSON.stringify({aberta: !document.getElementById('vitrine').hidden, "
           "playing: !document.getElementById('player-toggle').getAttribute('aria-label').includes('Continuar')})")
print(f"    antes do pause: {antes}")
for i in range(3):
    ev("(function(){ document.getElementById('player-toggle').click(); return 1; })()")
    time.sleep(2)
    depois = ev("JSON.stringify({aberta: !document.getElementById('vitrine').hidden, "
                "rotulo: document.getElementById('player-toggle').getAttribute('aria-label')})")
    print(f"    pause {i + 1}: {depois}")
    if "aberta\":false" in str(depois):
        print("      ** E A VITRINE FECHOU — o defeito `(11)` esta CONFIRMADO.")
        break

print()
print("  --- PROVA NEGATIVA ---")
print("    - nao medi (3) o respiro, (4) o botao cortado, (5) o circulo amarelo,")
print("      (8) as caixas, (9) o restaurar, (10) o anel do equalizador")
print("    - e so o tema Escuro, em 1920x1009")
ws.close()
