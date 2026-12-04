"""A RODA NAO ROLA — e o `835` e a pista.

***O operador:***
    "outra coisa ainda nao consigo rolar com o scroll nao"

***E eu ja medi, e a roda nao move:***

    a roda (x=700, y=500, deltaY=400):  835 -> **835**
    rodada 2: 835      rodada 3: 835

> ***"O `835` e a pista: o scroll JA esta em 835 — *o que quer dizer que a pagina
> rolou ate la, e **parou**."***

***Esta sonda mede:***
    1. o `scrollY`, o `scrollHeight` e o `clientHeight` — *havia quanto para rolar?*
    2. A RODA PARA CIMA, e a roda para baixo
    3. e quem esta a interceptar o `wheel`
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
intercepta = []


def ler():
    while True:
        try:
            m = json.loads(ws.recv())
        except Exception:
            return
        if "id" in m:
            resp[m["id"]] = m
        elif m.get("method") == "Runtime.consoleAPICalled":
            p = m.get("params") or {}
            txt = " ".join(str(a.get("value", a.get("description", "?"))) for a in (p.get("args") or []))
            intercepta.append(txt[:160])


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


def y():
    return ev("Math.round(window.scrollY)")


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
print("  A RODA NAO ROLA — e o `835` e a pista")
print("=" * 84)

ev("""(function(){
  var c = document.getElementById('search-input');
  var f = document.getElementById('search-form');
  c.value = 'djonga';
  if (f.requestSubmit) f.requestSubmit();
  return 1;
})()""")
time.sleep(12)

print()
print("  1. o estado do scroll, ANTES de eu tocar:")
print("     " + str(ev("""JSON.stringify({
  y: Math.round(window.scrollY),
  scrollH: document.documentElement.scrollHeight,
  clientH: document.documentElement.clientHeight,
  quantoFalta: document.documentElement.scrollHeight - document.documentElement.clientHeight
})""")))

print()
print("  2. A RODA PARA BAIXO (deltaY=+400), tres vezes:")
for i in (1, 2, 3):
    a = y()
    cmd("Input.dispatchMouseEvent", type="mouseWheel", x=700, y=500, deltaX=0, deltaY=400)
    time.sleep(0.9)
    b = y()
    print(f"     {i}: {a} -> {b}   {'ROL0U' if b != a else '** parado'}")

print()
print("  3. A RODA PARA CIMA (deltaY=-400), tres vezes:")
for i in (1, 2, 3):
    a = y()
    cmd("Input.dispatchMouseEvent", type="mouseWheel", x=700, y=500, deltaX=0, deltaY=-400)
    time.sleep(0.9)
    b = y()
    print(f"     {i}: {a} -> {b}   {'ROL0U' if b != a else '** parado'}")

print()
print("  4. e o `scrollBy` de JavaScript, para comparar:")
a = y()
ev("window.scrollBy(0, 400)")
time.sleep(0.8)
b = y()
print(f"     window.scrollBy(0, 400): {a} -> {b}   {'OK' if b != a else '** parado'}")

print()
print("  5. e quem tem `wheel` registado, se houver:")
print("     " + str(ev("""(function(){
  // **O `getEventListeners` so existe no console do DevTools; aqui procuro
  // marcadores no proprio app.**
  return JSON.stringify({
    touchAction: getComputedStyle(document.getElementById('results-content')).touchAction,
    overscroll: getComputedStyle(document.documentElement).overscrollBehavior,
    wheelHandlers: (globalThis.__wheelInterceptado ? 'sim' : 'nao medido')
  });
})()""")))

print()
print("  --- PROVA NEGATIVA ---")
print("    - so a pesquisa `djonga`, em 1920x1009")
print("    - e nao testei o trackpad (que manda `wheel` com outro delta)")
ws.close()
