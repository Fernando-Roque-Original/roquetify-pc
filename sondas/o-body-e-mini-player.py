"""O `is-mini-player` ESTA NO BODY? — e a regra que isso desliga.

***MEDIDO em 22/10/2026, com o `styles.css?v=180` a correr:***

    aparencia .......... ** "auto" **        <<< o meu `appearance: none` NAO pegou
    alturaDoInput ...... 16px
    colunasDoTempo ..... ** "34px 336px 34px" **
    faixa .............. 16px / rgb(59,59,59)
    polegar ............ 332pxx16px

***E a minha regra esta na L906, com profundidade ** 0 ** — *fora de qualquer `@media`.***

> ***"Quando o `appearance: none` nao pega e nao ha o que o sobrescreva, so resta
> uma explicacao: *o SELECTOR nao casa.***

***E o selector e `body:not(.is-mini-player) #player-progress`.*** *Se o `body` tiver a
classe `is-mini-player`, a regra inteira e excluida.*

***Esta sonda mede isso, e a especificidade que ganha.***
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
cmd("Page.reload", ignoreCache=True)
time.sleep(15)

print("=" * 84)
print("  O `is-mini-player` ESTA NO BODY?")
print("=" * 84)

print("\n  1. as classes do body, e do html:")
print("     " + str(ev("JSON.stringify({ body: document.body.className, "
                        "html: document.documentElement.className })")))

print("\n  2. e a prova DIRECTA: o selector casa?")
print("     " + str(ev("""JSON.stringify({
  comNot: document.querySelectorAll('body:not(.is-mini-player) #player-progress').length,
  semNot: document.querySelectorAll('body #player-progress').length,
  soId: document.querySelectorAll('#player-progress').length,
  casaIsMini: document.body.matches('.is-mini-player')
})""")))

print("\n  3. e as regras que o browser ve para o `#player-progress`:")
print("     " + str(ev("""(function(){
  var out = [];
  for (var i = 0; i < document.styleSheets.length; i++) {
    var ss = document.styleSheets[i];
    if (!ss.href || ss.href.indexOf('styles.css') < 0) continue;
    var regras;
    try { regras = ss.cssRules; } catch (e) { out.push('** sem acesso: ' + e); continue; }
    for (var j = 0; j < regras.length; j++) {
      var r = regras[j];
      var txt = r.selectorText || '';
      if (txt && txt.indexOf('player-progress') >= 0) {
        out.push(txt.slice(0, 68) + '   {' + String(r.style.cssText).slice(0, 60) + '}');
      }
    }
  }
  return JSON.stringify(out, null, 0);
})()""")))

print("\n  --- PROVA NEGATIVA ---")
print("    - nao medi a especificidade com a ferramenta do DevTools")
print("    - e nao testei em modo mini-player de proposito")
ws.close()
