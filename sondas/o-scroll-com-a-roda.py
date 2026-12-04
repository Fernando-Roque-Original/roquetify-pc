"""O `(15)` — A RODA DO RATO, a serio.

***O operador:***
    "outra coisa ainda nao consigo rolar com o scroll nao"

***E o que eu tinha medido era OUTRA COISA:***

    `scrollTo(0,500)` ......... 500   OK       <<< JavaScript
    `scrollTop = 500` directo . 500   OK       <<< JavaScript

> ***"O `scrollTo` e JavaScript, e a roda e o UTILIZADOR — *e se a roda nao rola,
> ha um `wheel` a ser interceptado."***

***E um `WheelEvent` feito a mao NAO faz o navegador rolar.*** *Por isso esta sonda usa
o `Input.dispatchMouseEvent` com `type: mouseWheel` — *que e a roda a serio.*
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
avisos = []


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
            if "wheel" in txt.lower() or "scroll" in txt.lower():
                avisos.append(f"[{p.get('type')}] {txt[:140]}")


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


def scroll():
    return ev("Math.round(window.scrollY)")


cmd("Runtime.enable")
cmd("Page.enable")
cmd("Input.enable") if False else None
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
cmd("Page.reload", ignoreCache=True)
time.sleep(14)

print("=" * 84)
print("  (15) A RODA DO RATO — a serio")
print("=" * 84)

# **A pesquisa, como o operador faz.**
ev("""(function(){
  var c = document.getElementById('search-input');
  var f = document.getElementById('search-form');
  c.value = 'djonga';
  if (f.requestSubmit) f.requestSubmit();
  return 1;
})()""")
time.sleep(12)
print(f"\n  a pesquisa: {ev('location.hash')}   e o scroll: {scroll()}")

print()
print("  1. A RODA, no meio da pagina (x=700, y=500), deltaY=400:")
antes = scroll()
print(f"     antes ......... {antes}")
cmd("Input.dispatchMouseEvent", type="mouseWheel", x=700, y=500, deltaX=0, deltaY=400)
time.sleep(1.2)
depois = scroll()
print(f"     depois ........ {depois}")
print(f"     ** a roda rolou? {'SIM  OK' if depois > antes else '** NAO — ESTE E O DEFEITO'}")

print()
print("  2. e mais duas rodadas, para confirmar:")
for i in (2, 3):
    cmd("Input.dispatchMouseEvent", type="mouseWheel", x=700, y=500, deltaX=0, deltaY=400)
    time.sleep(0.8)
    print(f"     rodada {i}: scrollY={scroll()}")

print()
print("  3. e a roda EM CIMA do cartao grande e da lista:")
for x, y, nome in ((400, 700, "a lista de resultados"), (1000, 400, "o cartao grande")):
    a = scroll()
    cmd("Input.dispatchMouseEvent", type="mouseWheel", x=x, y=y, deltaX=0, deltaY=300)
    time.sleep(0.9)
    b = scroll()
    print(f"     em {nome:24} ({x},{y}): {a} -> {b}  {'rolou' if b > a else '** NAO roloou'}")

print()
if avisos:
    print("  ** e na consola, sobre wheel/scroll:")
    for a in avisos[:5]:
        print("     " + a)
else:
    print("  ** nada na consola sobre wheel/scroll")

print()
print("  --- PROVA NEGATIVA ---")
print("    - so a pesquisa `djonga`, em 1920x1009, no tema Escuro")
print("    - e nao testei o toque (touch), que e outro caminho de scroll")
ws.close()
