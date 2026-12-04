"""QUAL E O ELEMENTO QUE ROLA — e ele PODE rolar?

***MEDIDO em 22/10/2026:***

    scrollH=**2864**  clientH=**1009**   -> ha 1855 pixels de excedente
    overflowY dos antepassados ......... ** visible ** em todos
    `window.scrollTo(0, 600)` .......... **0**, e o evento `scroll` NUNCA dispara
    a lista NAO e redesenhada .......... 0 mutacoes em 8 segundos

> ***"Nao e «rolou e voltou»: e **«nao rolou de todo»**."***

***Esta sonda mede o `document.scrollingElement`, o `html` e o `body` como elementos
de scroll — *e faz a pergunta que eu ainda nao fiz: quem E o elemento que rola?*
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

MEDIR = """(function(){
  var de = document.documentElement, b = document.body;
  var se = document.scrollingElement;
  function ficha(e, nome) {
    if (!e) return '    ' + nome + ' ** nulo';
    var cs = getComputedStyle(e);
    return '    ' + nome.padEnd(22) +
      ' scrollH=' + String(e.scrollHeight).padStart(6) +
      ' clientH=' + String(e.clientHeight).padStart(6) +
      ' offsetH=' + String(e.offsetHeight).padStart(6) +
      ' scrollTop=' + String(Math.round(e.scrollTop)).padStart(5) +
      ' overflow=' + cs.overflowY.padEnd(8) +
      ' height=' + String(cs.height).slice(0, 12).padEnd(13) +
      ' pos=' + cs.position;
  }
  var out = [];
  out.push('    quem E o `document.scrollingElement`? -> ' +
           (se ? (se === de ? 'html' : se === b ? 'body' : se.tagName) : 'NULO'));
  out.push(ficha(de, 'html'));
  out.push(ficha(b, 'body'));
  out.push('');
  // **E a prova: ele ACEITA o scroll?**
  var alvo = se || de;
  var antes = alvo.scrollTop;
  alvo.scrollTop = 300;
  var depois = alvo.scrollTop;
  out.push('    ** e o `scrollTop = 300` no elemento que rola: ' + antes + ' -> ' + depois +
           (depois !== antes ? '   ACEITA' : '   ** RECUSA'));
  alvo.scrollTop = antes;
  out.push('');
  // **E o `window.scrollY` depende do modo de compatibilidade do documento.**
  out.push('    document.compatMode ...... ' + document.compatMode);
  out.push('    window.innerHeight ....... ' + window.innerHeight);
  out.push('    window.scrollY ........... ' + Math.round(window.scrollY));
  // **E o `#results-content` — pode ele rolar sozinho?**
  var rc = document.getElementById('results-content');
  if (rc) {
    var a2 = rc.scrollTop;
    rc.scrollTop = 200;
    var d2 = rc.scrollTop;
    out.push('    e o `#results-content.scrollTop = 200`: ' + a2 + ' -> ' + d2 +
             (d2 !== a2 ? '   ACEITA' : '   recusa (nao tem overflow)'));
    rc.scrollTop = a2;
  }
  return out.join(String.fromCharCode(10));
})()"""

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

print("=" * 92)
print("  QUEM ROLA — e ele PODE rolar?")
print("=" * 92)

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
print(str(ev(MEDIR)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - so a pesquisa `djonga`, em 1920x1009")
print("    - e nao testei com a vitrine aberta nem com o painel da letra visivel")
ws.close()
