"""O `(15)` — NAO CONSIGO SCROLLAR NA PESQUISA.

***As palavras do operador:***
    "ao fazer uma pesquisa nao consigo scrollar para baixo"

> ***"Este primeiro: e o que impede o operador de usar a app."***

***E a pergunta e uma so:*** *quem tem `overflow` que nao devia, e quem tem altura fixa.*

***Mede-se com a pesquisa FEITA, que e quando o defeito aparece.***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

MEDIR = """(function(){
  function info(sel, nome) {
    var e = typeof sel === 'string' ? document.querySelector(sel) : sel;
    if (!e) return '    ' + nome.padEnd(22) + '** nao existe';
    var cs = getComputedStyle(e);
    var r = e.getBoundingClientRect();
    return '    ' + nome.padEnd(22) +
           'alt=' + Math.round(r.height).toString().padStart(5) +
           '  scroll=' + String(e.scrollHeight).padStart(5) +
           '  overflow=' + (cs.overflowY || '?').padEnd(8) +
           '  pos=' + cs.position.padEnd(9) +
           '  maxH=' + (cs.maxHeight || '?').slice(0, 10) +
           '  flex=' + (cs.flex || '?').slice(0, 14);
  }
  var out = [];
  out.push('    --- quem pode estar a bloquear o scroll ---');
  out.push(info('body', 'body'));
  out.push(info('html', 'html'));
  out.push(info('#app', '#app'));
  out.push(info('main', 'main'));
  out.push(info('#search-view', '#search-view'));
  out.push(info('#results-content', '#results-content'));
  out.push(info('#results', '#results'));
  out.push(info('#view', '#view'));
  out.push('');
  // **E o numero que decide: a pagina TEM scroll?**
  var de = document.documentElement;
  out.push('    o documento: scrollHeight=' + de.scrollHeight +
           '  clientHeight=' + de.clientHeight +
           '  ** e o body: scrollHeight=' + document.body.scrollHeight +
           '  clientHeight=' + document.body.clientHeight);
  out.push('    a janela: innerHeight=' + window.innerHeight);
  out.push('    ** a pagina TEM scroll? ' +
           ((de.scrollHeight > de.clientHeight || document.body.scrollHeight > document.body.clientHeight)
            ? 'SIM' : '** NAO — e este o defeito'));
  // **E quem esta a ver o scroll: subo o `scrollTop` e vejo se muda.**
  var antes = de.scrollTop || document.body.scrollTop;
  window.scrollTo(0, 500);
  var depois = de.scrollTop || document.body.scrollTop;
  out.push('    ** e o `scrollTo(0,500)`: antes=' + antes + ' -> depois=' + depois +
           (depois > antes ? '   a rolar OK' : '   ** NAO ROLA'));
  window.scrollTo(0, antes);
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
print("  (15) NAO CONSIGO SCROLLAR NA PESQUISA")
print("=" * 92)

print()
print("  1. na HOME (o antes, para comparar)")
print(str(ev(MEDIR)))

# =========================================================================
# E AGORA A PESQUISA — com o formulario, como o operador faz
# =========================================================================
print()
print("  2. a FAZER uma pesquisa (`djonga`), pelo formulario")
ev("""(function(){
  var c = document.getElementById('search-input');
  var f = document.getElementById('search-form');
  c.value = 'djonga';
  if (f.requestSubmit) f.requestSubmit();
  return 1;
})()""")
time.sleep(12)
print("     e o hash: " + str(ev("location.hash")))
print("     e a lista: " + str(ev("document.querySelectorAll('#results-content > *').length")) + " item(ns)")
print()
print(str(ev(MEDIR)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - so a Inicio e a Pesquisa: as outras telas nao entraram")
print("    - e so `1920x1009`: noutras alturas o defeito pode nao aparecer")
ws.close()
