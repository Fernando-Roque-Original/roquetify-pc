"""O `(1)` E O `(11)` — a vitrine ABERTA, e o `#vtr-play` a ser clicado.

***O que o operador faz, e o que eu tenho de medir:***
    1. abre a vitrine
    2. clica no play DA VITRINE
    3. **e a vitrine tem de continuar aberta** e a musica tem de pausar
    4. clica outra vez -> continua aberta, e a musica volta

> ***"Eu ja disse que estava corrigido sem o medir. *Agora meco primeiro."***

***E mede tambem a EXCECAO ao carregar, que ficou de rondas anteriores.***
"""
import io
import json
import os
import re
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
V_APP = (re.search(r"app\.js\?v=(\d+)", h) or [None, "?"])[1]

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=90,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
n = [0]
resp = {}
erros = []


def ler():
    while True:
        try:
            m = json.loads(ws.recv())
        except Exception:
            return
        if "id" in m:
            resp[m["id"]] = m
        elif m.get("method") == "Runtime.exceptionThrown":
            d = ((m.get("params") or {}).get("exceptionDetails") or {})
            erros.append(str((d.get("exception") or {}).get("description") or d.get("text"))[:120])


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


ESTADO = """JSON.stringify({
  aberta: !document.getElementById('vitrine').hidden,
  hash: location.hash,
  dock: document.getElementById('player-toggle').getAttribute('aria-label'),
  vtr: document.getElementById('vtr-play').getAttribute('aria-label'),
  vtrSvg: (function(){
    var b = document.getElementById('vtr-play');
    if (!b) return '(sem)';
    var out = [];
    b.querySelectorAll('[data-icon]').forEach(function(f){
      if (!f.hasAttribute('hidden')) out.push(f.dataset.icon);
    });
    return out.join(',') || '(nenhum)';
  })(),
  dockSvg: (function(){
    var b = document.getElementById('player-toggle');
    var out = [];
    b.querySelectorAll('[data-icon]').forEach(function(f){
      if (!f.hasAttribute('hidden')) out.push(f.dataset.icon);
    });
    return out.join(',') || '(nenhum)';
  })()
})"""

cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
print(f"  o index.html pede: app.js?v={V_APP}")
cmd("Page.reload", ignoreCache=True)
time.sleep(14)

print()
print("=" * 84)
print("  O `(1)` E O `(11)` — a vitrine aberta, e o play DA VITRINE")
print("=" * 84)

print()
print("  1. a abrir a vitrine (pelo `#vitrine-toggle`)")
ev("(function(){ if (document.getElementById('vitrine').hidden) document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)
a = ev(ESTADO)
print("     " + str(a))
aberta = "aberta\":true" in str(a) or "aberta\": true" in str(a)
print(f"     ** a vitrine abriu? {'SIM' if aberta else '** NAO'}")

if not aberta:
    print()
    print("  ** SEM VITRINE ABERTA, NAO HA O QUE MEDIR. Paro aqui.")
    ws.close()
    raise SystemExit(1)

for i in (1, 2, 3):
    print()
    print(f"  2.{i} a clicar no `#vtr-play` DA VITRINE")
    ev("(function(){ document.getElementById('vtr-play').click(); return 1; })()")
    time.sleep(2)
    d = ev(ESTADO)
    print("     " + str(d))
    ainda = "aberta\":true" in str(d) or "aberta\": true" in str(d)
    print(f"     ** a vitrine continua aberta? {'SIM  OK' if ainda else '** NAO — FECHOU'}")

print()
print("  3. e a consola:")
if erros:
    for e in erros[-5:]:
        print("     ** " + e)
else:
    print("     ** 0 excecoes **")

print()
print("  --- PROVA NEGATIVA ---")
print("    - nao testei o atalho de teclado, nem o `Esc`")
print("    - e so o tema Escuro, em 1920x1009")
ws.close()
