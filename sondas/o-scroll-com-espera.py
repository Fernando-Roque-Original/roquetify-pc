"""O `(15)` — o scroll, medido COM ESPERA.

***O meu erro, e eu vi-o no numero:***

    ** e o `scrollTo(0,500)`: antes=**8** -> depois=**0**   ** NAO ROLA **
                                       ^^^ rolou para 8, e depois voltou

> ***"Eu medi o scroll a meio da animacao, e conclui que ele nao rola."***

***O `scroll-behavior: smooth` faz o `scrollTo` ser ANIMADO.*** *Ler o `scrollTop`
no mesmo instante da `0` — *e nao prova nada.*

***Esta sonda mede com ESPERA, em tres instantes, e diz quem escuta o `scroll`.***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

MEDIR = """(function(){
  var de = document.documentElement;
  var out = {};
  out.scrollBehaviorHtml = getComputedStyle(de).scrollBehavior;
  out.scrollBehaviorBody = getComputedStyle(document.body).scrollBehavior;
  out.overflowHtml = getComputedStyle(de).overflowY;
  out.overflowBody = getComputedStyle(document.body).overflowY;
  out.heightHtml = getComputedStyle(de).height;
  out.heightBody = getComputedStyle(document.body).height;
  out.temScroll = de.scrollHeight > de.clientHeight;
  out.scrollH = de.scrollHeight;
  out.clientH = de.clientHeight;
  out.scrollTopAgora = de.scrollTop;
  return JSON.stringify(out);
})()"""

CMD_SCROLL = """(function(){
  window.scrollTo(0, 500);
  return 'pedi o scroll para 500';
})()"""

LEITURA = """JSON.stringify({
  html: document.documentElement.scrollTop,
  body: document.body.scrollTop,
  janela: Math.round(window.scrollY)
})"""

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
print("  (15) O SCROLL — medido COM ESPERA")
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
print(f"\n  a pesquisa: {ev('location.hash')}")

print()
print("  1. o CSS que explica tudo:")
print("     " + str(ev(MEDIR)))

print()
print("  2. e o `scrollTo(0, 500)`, lido em TRES instantes:")
ev(CMD_SCROLL)
for espera, rotulo in ((0.05, "imediato"), (0.6, "600ms"), (1.5, "1.5s")):
    time.sleep(espera)
    print(f"     {rotulo:9} {ev(LEITURA)}")

print()
print("  3. e a rolagem PELA RODA (que e o que o operador faz):")
print("     antes ...... " + str(ev(LEITURA)))
ev("(function(){ document.getElementById('results-content').dispatchEvent(new WheelEvent('wheel', {deltaY: 400, bubbles: true})); return 1; })()")
time.sleep(0.6)
print("     depois ..... " + str(ev(LEITURA)))
ev("(function(){ document.documentElement.scrollTop = 500; return 'escrevi scrollTop=500 direto'; })()")
time.sleep(0.4)
print("     scrollTop=500 direto: " + str(ev(LEITURA)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - so a pesquisa `djonga`, no tema Escuro, em 1920x1009")
print("    - e nao testei o scroll por toque (touch), que os eventos sao outros")
ws.close()
