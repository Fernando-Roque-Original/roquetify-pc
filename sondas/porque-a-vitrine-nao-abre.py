"""A VITRINE NAO ABRE — quem escuta o `#vitrine-toggle`?

***MEDIDO em 22/10/2026, depois de eu mudar o `botao: vtrPlay` -> `vitrineToggle`:*

    A. fechada:  vitrineAberta = false
    B. cliquei no `#vitrine-toggle`: ** vitrineAberta = false **   <<< NAO ABRIU
    C. cliquei no `#vtr-play`: ** continua false **

> ***"Eu nao posso concluir nada sobre o fecho da vitrine, porque a vitrine nunca
> esteve aberta para fechar."***

***E a hipotese e a de sempre:*** *dois caminhos para a mesma accao. O `criarVitrine`
passou a escutar o `#vitrine-toggle` — *e o `app.js` **ja** tinha um listener nele.*
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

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

print("=" * 84)
print("  A VITRINE NAO ABRE — quem escuta o `#vitrine-toggle`?")
print("=" * 84)

print()
print("  1. os listeners, pelo `getEventListeners` do CDP:")
r = cmd("DOMDebugger.getEventListeners",
        objectId=ev("document.getElementById('vitrine-toggle')"))
print("     " + str(r)[:400])

# **E pelo `getEventListeners` do console, que e mais legivel.**
d = ev("""(function(){
  try {
    var l = getEventListeners(document.getElementById('vitrine-toggle'));
    return JSON.stringify({click: (l.click || []).length,
                           total: Object.keys(l).join(',')});
  } catch (e) { return '** ' + String(e).slice(0, 80); }
})()""")
print("     " + str(d))

print()
print("  2. e a vitrine: o que diz o `hidden` e o `aria-expanded`?")
print("     " + str(ev("""JSON.stringify({
  hidden: document.getElementById('vitrine').hidden,
  expanded: document.getElementById('vitrine-toggle').getAttribute('aria-expanded'),
  pressed: document.getElementById('vitrine-toggle').getAttribute('aria-pressed'),
  bodyVitrine: document.body.dataset.vitrine || '(sem)'
})""")))

print()
print("  3. e um clique, com os dois estados medidos:")
print("     antes:  " + str(ev("document.getElementById('vitrine').hidden")))
ev("(function(){ document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)
print("     depois: " + str(ev("document.getElementById('vitrine').hidden")))
print("     e a segunda vez:")
ev("(function(){ document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)
print("     depois: " + str(ev("document.getElementById('vitrine').hidden")))

print()
print("  --- PROVA NEGATIVA ---")
print("    - nao testei o atalho de teclado que abre a vitrine")
print("    - e nao medi o `#vitrine-close`")
ws.close()
