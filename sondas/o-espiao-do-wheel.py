"""O ESPIAO DO `wheel` — quem intercepta o evento antes do `.workspace`?

***O quadro, medido em 22/10/2026:***

    .pagina ..... scrollH=1009  clientH=1009  quantoFalta=**0**     OK
    .workspace .. scrollH=2856  clientH=1001  ** overflowY=auto **  OK
                   rect = 8..1009 (cobre a janela)                  OK

    A RODA em cima dele:  0 -> 0 -> 0   ** parada **

> ***"O contentor esta certo, e o evento da roda nao o alcanca: *ha algo a
> interceptar o `wheel` antes de ele chegar ao `.workspace`."***

***Esta sonda instala um ESPIAO na fase de CAPTURA*** — *ele ve o evento antes de
qualquer handler, e diz-me **em que elemento nasceu** e **se foi cancelado**.*
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

ESPIAO = """(function(){
  globalThis.__wheel = { vistos: [], cancelados: 0 };
  document.addEventListener('wheel', function(e){
    var alvo = e.target;
    globalThis.__wheel.vistos.push({
      ms: Date.now() % 100000,
      alvo: alvo ? (alvo.id || alvo.className || alvo.tagName).toString().slice(0, 30) : '?',
      deltaY: Math.round(e.deltaY),
      defaultPrevented: e.defaultPrevented,
      cancelable: e.cancelable
    });
  }, { capture: true, passive: true });
  // **E um segundo espiao no `bubble`, para ver a ordem.**
  document.addEventListener('wheel', function(e){
    globalThis.__wheel.fim = (globalThis.__wheel.fim || 0) + 1;
  }, { passive: true });
  return 'espiao instalado';
})()"""

LER = """JSON.stringify({
  vistos: (globalThis.__wheel || {}).vistos || [],
  fim: (globalThis.__wheel || {}).fim || 0,
  wsTop: Math.round((document.querySelector('.workspace') || {}).scrollTop || 0)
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

ev("""(function(){
  var c = document.getElementById('search-input');
  var f = document.getElementById('search-form');
  c.value = 'djonga';
  if (f.requestSubmit) f.requestSubmit();
  return 1;
})()""")
time.sleep(12)
print(f"  a pesquisa: {ev('location.hash')}")
print("  " + str(ev(ESPIAO)))

print()
print("  1. a roda (x=900, y=500), deltaY=+400 — e o espiao diz o que viu:")
cmd("Input.dispatchMouseEvent", type="mouseWheel", x=900, y=500, deltaX=0, deltaY=400)
time.sleep(1.2)
d = ev(LER)
try:
    o = json.loads(d)
except Exception:
    o = {}
print(f"     eventos vistos: {len(o.get('vistos') or [])}   e no bubble: {o.get('fim')}")
for v in (o.get("vistos") or [])[:5]:
    print(f"       alvo={v.get('alvo'):30} deltaY={v.get('deltaY'):>6} "
          f"cancelado={v.get('defaultPrevented')} cancelavel={v.get('cancelable')}")
print(f"     e o `.workspace.scrollTop` ficou: {o.get('wsTop')}")

print()
print("  2. e se eu instalar um `wheel` que FAZ o scroll a mao:")
print("     " + str(ev("""(function(){
  if (globalThis.__manual) return 'ja instalado';
  globalThis.__manual = 0;
  document.addEventListener('wheel', function(e){
    var w = document.querySelector('.workspace');
    if (!w) return;
    w.scrollTop += e.deltaY;
    globalThis.__manual++;
  }, { passive: true });
  return 'instalei um wheel que roda o .workspace a mao';
})()""")))
cmd("Input.dispatchMouseEvent", type="mouseWheel", x=900, y=500, deltaX=0, deltaY=400)
time.sleep(1.0)
print("     e agora: " + str(ev(LER)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - o espiao ve o evento, mas NAO me diz quem chamou `preventDefault`")
print("    - e nao testei a roda em cima do dock nem da barra lateral")
ws.close()
