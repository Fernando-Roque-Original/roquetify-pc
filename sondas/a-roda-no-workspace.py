"""A RODA NO `.workspace` — o alvo mudou, e a sonda muda com ele.

***O QUE MUDOU em 22/10/2026, com a correcao estrutural:***

    ANTES:  window:  scrollH=**2864**  clientH=1009   -> a PAGINA rolava (e nao rolava)
    AGORA:  window:  scrollH=**1009**  clientH=1009   -> a pagina NAO tem excedente

> ***"A sonda media o `window.scrollY` — *e agora quem rola e o `.workspace`."***
>
> ***"O instrumento ficou a medir o sitio errado. *E o `quantoFalta=0` diz-me que a
> correcao funcionou."***

***Esta sonda mede o ALVO CERTO: o `scrollTop` do `.workspace`, com a roda em cima dele.***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

FICHA = """(function(){
  var w = document.querySelector('.workspace');
  var de = document.documentElement;
  return JSON.stringify({
    pagina: { scrollH: de.scrollHeight, clientH: de.clientHeight,
              quantoFalta: de.scrollHeight - de.clientHeight },
    workspace: w ? { scrollH: w.scrollHeight, clientH: w.clientHeight,
                     scrollTop: Math.round(w.scrollTop),
                     quantoFalta: w.scrollHeight - w.clientHeight,
                     overflowY: getComputedStyle(w).overflowY,
                     rect: Math.round(w.getBoundingClientRect().y) + '..' +
                           Math.round(w.getBoundingClientRect().bottom) }
                : null
  });
})()"""


def ws_top():
    return ev("Math.round(document.querySelector('.workspace').scrollTop)")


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
cmd("Page.reload", ignoreCache=True)
time.sleep(14)

print("=" * 84)
print("  A RODA NO `.workspace` — o alvo mudou")
print("=" * 84)

ev("""(function(){
  var c = document.getElementById('search-input');
  var f = document.getElementById('search-form');
  c.value = 'djonga';
  if (f.requestSubmit) f.requestSubmit();
  return 1;
})()""")
time.sleep(12)
print(f"\n  a pesquisa: {ev('location.hash')}")

print()
print("  1. a ficha, com os DOIS alvos:")
print("     " + str(ev(FICHA)))

print()
print("  2. A RODA em cima do conteudo (x=900, y=500), deltaY=+400:")
for i in (1, 2, 3):
    a = ws_top()
    cmd("Input.dispatchMouseEvent", type="mouseWheel", x=900, y=500, deltaX=0, deltaY=400)
    time.sleep(1.0)
    b = ws_top()
    print(f"     {i}: workspace.scrollTop = {a} -> {b}   {'** ROLOU' if b != a else 'parado'}")

print()
print("  3. e a roda para CIMA:")
for i in (1, 2):
    a = ws_top()
    cmd("Input.dispatchMouseEvent", type="mouseWheel", x=900, y=500, deltaX=0, deltaY=-400)
    time.sleep(1.0)
    b = ws_top()
    print(f"     {i}: {a} -> {b}   {'** ROLOU' if b != a else 'parado'}")

print()
print("  4. e a ficha final:")
print("     " + str(ev(FICHA)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - so a pesquisa `djonga`, em 1920x1009, tema Escuro")
print("    - e nao testei a roda em cima da BARRA LATERAL nem do dock")
ws.close()
