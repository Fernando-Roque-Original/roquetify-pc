"""O `1.00` DO `hazy` — as duas cores EXACTAS, lado a lado.

***MEDIDO em 22/10/2026, nos 12 temas:***

    hazy  (CLARO)  nav: ** 1.77 **   dialogo: ** 1.00 **
    paper (CLARO)  nav: ** 1.64 **   dialogo: ** 1.03 **
    mint  (CLARO)  nav: ** 1.78 **   dialogo: ** 1.07 **
    e nos 9 escuros: nav 7.74-10.02 · dialogo 15.83-17.76   OK

***E o `--text` do `hazy` e `#14181f` (quase preto), sobre `#e8ecf2` (quase branco).***
*O contraste disso seria ** 15.4 **. E a sonda mediu ** 1.00 **.*

> ***"O `1.00` quer dizer que as duas cores sao IGUAIS - *nao e «escuro sobre
> escuro», e o MESMO valor nos dois lados."***

***Esta sonda diz-me as duas cores exactas, e quem as declara.***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

PERGUNTA = """(function(){
  var p = document.querySelector('.tema-peca');
  var d = document.getElementById('source-dialog');
  var nav = document.querySelector('.primary-nav a');
  function fundoReal(e) {
    var n = e, r = [];
    while (n) {
      var c = getComputedStyle(n).backgroundColor;
      r.push((n.id || n.className || n.tagName).toString().slice(0, 22) + '=' + c);
      if (c && c !== 'rgba(0, 0, 0, 0)') break;
      n = n.parentElement;
    }
    return r;
  }
  var raiz = getComputedStyle(document.documentElement);
  return JSON.stringify({
    attr: document.documentElement.getAttribute('data-theme'),
    variaveis: {
      '--text': raiz.getPropertyValue('--text').trim(),
      '--raised': raiz.getPropertyValue('--raised').trim(),
      '--base': raiz.getPropertyValue('--base').trim(),
      '--subtext': raiz.getPropertyValue('--subtext').trim(),
      '--highlight': raiz.getPropertyValue('--highlight').trim()
    },
    cartao: {
      color: getComputedStyle(p).color,
      backgroundColor: getComputedStyle(p).backgroundColor,
      cadeia: fundoReal(p)
    },
    dialogo: {
      color: getComputedStyle(d).color,
      backgroundColor: getComputedStyle(d).backgroundColor
    },
    nav: {
      color: getComputedStyle(nav).color,
      cadeia: fundoReal(nav)
    },
    corpo: {
      color: getComputedStyle(document.body).color,
      backgroundColor: getComputedStyle(document.body).backgroundColor
    }
  }, null, 1);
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
time.sleep(15)

ev("(function(){ document.getElementById('source-settings').click(); return 1; })()")
time.sleep(1.5)

for tid in ("hazy", "paper", "mint", "dark"):
    ev(f"""(function(){{
      var p = Array.from(document.querySelectorAll('.tema-peca'))
        .find(function(x){{ return (x.dataset.tema || x.dataset.theme) === '{tid}'; }});
      if (p) p.click();
      return 1;
    }})()""")
    for _ in range(20):
        time.sleep(0.15)
        if ev("document.documentElement.getAttribute('data-theme')") == tid:
            break
    time.sleep(0.3)
    print("=" * 92)
    print(f"  O TEMA `{tid}` — as cores exactas")
    print("=" * 92)
    print(str(ev(PERGUNTA)))
    print()

print("  --- PROVA NEGATIVA ---")
print("    - so quatro temas, e so tres elementos")
print("    - e a `cadeia` mostra o primeiro fundo que NAO e transparente, subindo")
ws.close()
