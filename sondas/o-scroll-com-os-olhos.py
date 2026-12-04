"""O SCROLL, MEDIDO COM OS OLHOS — o print decide o que os numeros nao dizem.

***Eu tenho DUAS verdades que nao podem ser verdade ao mesmo tempo:***

    html.scrollHeight = 2864
    html.clientHeight = 1009      -> HA excedente
    html.scrollTop = 300 ......... ** RECUSA **
    window.scrollTo(0, 600) ...... ** 0 **

> ***"Quando duas medicoes se contradizem, uma delas esta errada — *e o PRINT
> mostra qual."***

***Esta sonda: rola com o `scrollTo` e TIRA PRINT — *e o print diz se a pagina se mexeu.*
"""
import base64
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

SAIDA = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP\sondas\prints"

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


def print_de(nome):
    s = cmd("Page.captureScreenshot", format="png", captureBeyondViewport=False)
    d = (s.get("result") or {}).get("data") or ""
    if len(d) > 1000:
        p = os.path.join(SAIDA, nome)
        with open(p, "wb") as f:
            f.write(base64.b64decode(d))
        return f"PRINT {p} ({os.path.getsize(p)} bytes)"
    return f"** o capture devolveu {len(d)} bytes"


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
print("  O SCROLL, MEDIDO COM OS OLHOS")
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
print("  1. ANTES de rolar — o numero e o print")
print("     o numero: " + str(ev("JSON.stringify({y: Math.round(window.scrollY), "
                                  "htmlTop: Math.round(document.documentElement.scrollTop), "
                                  "bodyTop: Math.round(document.body.scrollTop)})")))
print("     " + print_de("y-scroll-antes.png"))

print()
print("  2. a rolar com o `scrollTo(0, 700)`")
print("     " + str(ev("window.scrollTo(0, 700); 'pedi 700'")))
time.sleep(1.5)
print("     o numero: " + str(ev("JSON.stringify({y: Math.round(window.scrollY), "
                                  "htmlTop: Math.round(document.documentElement.scrollTop)})")))
print("     " + print_de("y-scroll-depois.png"))

print()
print("  3. e a rolagem do `#main-content` (o antepassado com 8px de excedente):")
print("     " + str(ev("""(function(){
  var m = document.getElementById('main-content');
  if (!m) return '** nao ha #main-content';
  var a = m.scrollTop;
  m.scrollTop = 200;
  return 'antes=' + a + ' -> depois=' + m.scrollTop +
    '  (scrollH=' + m.scrollHeight + ' clientH=' + m.clientHeight + ')';
})()""")))

print()
print("  --- PROVA NEGATIVA ---")
print("    - os dois prints mostram a REGIAO VISIVEL, e eu vou compara-los")
print("    - e nao testei com a janela redimensionada")
ws.close()
