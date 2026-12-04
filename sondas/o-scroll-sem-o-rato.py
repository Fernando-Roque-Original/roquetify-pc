"""O SCROLL SEM O RATO — o instrumento que ainda nao depende do foco.

***MEDIDO em 22/10/2026, e o meu erro de metodo esta a vista:***

    1. a roda (x=900, y=500, deltaY=+400)  -> o espiao viu ** 0 ** eventos
    2. e um `wheel` que roda a mao .......... ** 0 ** outra vez
    3. e o print do CDP devolveu ** 0 bytes ** DUAS vezes

> ***"O evento `wheel` NAO CHEGA A PAGINA. *Nao ha nada a interceptar —
> *o evento nao e entregue."***
>
> ***"E o print a devolver `0 bytes` era o aviso, e eu ignorei-o duas vezes:
> *a JANELA nao esta a capturar nada."***

***O `Input.dispatchMouseEvent` entrega a JANELA EM FOCO.*** *Se ela estiver atras,
o evento vai para o vazio.*

***Esta sonda mede o scroll SEM rato nenhum*** — *e sem depender do foco:*
    1. o `scrollTop` do `.workspace` escrito a mao
    2. o `scrollIntoView` de uma faixa
    3. e o `MouseEvent` sintetico, que roda em qualquer janela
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

ev("""(function(){
  var c = document.getElementById('search-input');
  var f = document.getElementById('search-form');
  c.value = 'djonga';
  if (f.requestSubmit) f.requestSubmit();
  return 1;
})()""")
time.sleep(12)
print("=" * 84)
print("  O SCROLL SEM O RATO")
print("=" * 84)
print(f"\n  a pesquisa: {ev('location.hash')}")

print()
print("  1. o `scrollTop = 400` escrito a mao no `.workspace`:")
print("     " + str(ev("""(function(){
  var w = document.querySelector('.workspace');
  var a = w.scrollTop;
  w.scrollTop = 400;
  var b = w.scrollTop;
  return 'antes=' + a + ' -> depois=' + b + (b !== a ? '   ** ACEITA' : '   ** RECUSA');
})()""")))

print()
print("  2. e o `scrollIntoView` de uma faixa (nao precisa de rato):")
print("     " + str(ev("""(function(){
  var w = document.querySelector('.workspace');
  var alvoEl = document.querySelector('#results-content > *:last-child');
  if (!alvoEl) return '** sem faixas';
  var a = w.scrollTop;
  alvoEl.scrollIntoView({ block: 'center' });
  return 'antes=' + a + ' -> depois=' + w.scrollTop +
    (w.scrollTop !== a ? '   ** ROLOU' : '   ** NAO ROLOU');
})()""")))

print()
print("  3. e o `MouseEvent` sintetico, que roda em qualquer janela:")
print("     " + str(ev("""(function(){
  var w = document.querySelector('.workspace');
  var a = w.scrollTop;
  var e = new WheelEvent('wheel', { deltaY: 400, bubbles: true, cancelable: true });
  var naoCancelado = w.dispatchEvent(e);
  return 'antes=' + a + ' -> depois=' + w.scrollTop +
    '   cancelado=' + e.defaultPrevented + '  entregue=' + naoCancelado;
})()""")))

print()
print("  4. e o `#main-content` — quem tem o excedente mesmo:")
print("     " + str(ev("""(function(){
  var out = [];
  var e = document.querySelector('.workspace');
  while (e && e !== document.documentElement) {
    out.push((e.id || e.className || e.tagName).toString().split(' ')[0] +
      ': scrollH=' + e.scrollHeight + ' clientH=' + e.clientHeight +
      ' overflowY=' + getComputedStyle(e).overflowY +
      ' scrollTop=' + Math.round(e.scrollTop));
    e = e.parentElement;
  }
  return out.join(String.fromCharCode(10) + '     ');
})()""")))

print()
print("  --- PROVA NEGATIVA ---")
print("    - nao testei a roda com a janela em primeiro plano de verdade")
print("    - e o `MouseEvent` sintetico NAO faz o navegador rolar sozinho")
ws.close()
