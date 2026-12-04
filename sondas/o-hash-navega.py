"""O `location.hash` NAO NAVEGA — duas sondas, o mesmo sintoma.

***Isto deixou de ser um defeito da sonda, e passou a ser um comportamento.***

***MEDIDO em 22/10/2026, em duas sondas diferentes:***

    a busca:       location.hash = '#/search/...'  -> a app ficou na Inicio
    a biblioteca:  location.hash = '#/library'     -> a app ficou na Inicio

***O titulo continua `Roquetify — musica publica, do seu jeito`, que e o da Inicio.***

> ### ***"Duas vias diferentes, o mesmo resultado: *o `hash` muda, e o `runRoute` nao corre."***

--------------------------------------------------------------------------
E A HIPOTESE QUE ISTO LEVANTA
--------------------------------------------------------------------------
***O `hashchange` pode nao estar a disparar, ou o `runRoute` pode estar a correr
com a rota ANTIGA.***

***E o operador usa a app a navegar pelos botoes — *e se a navegacao por URL
estiver partida, isso nao o afecta.*** *Mas afecta o `Voltar`, e afecta o que
eu consigo medir.*

***Esta sonda mede as TRES coisas, sem opiniao:***
    1. o `hash` muda?
    2. o evento `hashchange` dispara?
    3. e o `runRoute` corre?
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

INSTRUMENTAR = """(function(){
  globalThis.__hashchanges = [];
  globalThis.__rotas = [];
  window.addEventListener('hashchange', function(){
    globalThis.__hashchanges.push(location.hash);
  });
  return 'a escutar o `hashchange`';
})()"""

MEDIR = """JSON.stringify({
  hash: location.hash,
  titulo: document.title.slice(0, 46),
  hashchanges: globalThis.__hashchanges,
  // **E a tela: qual esta visivel?**
  homeVisivel: !!(document.querySelector('#home-view, [data-view=home]') || {}).offsetParent,
  temImportar: !!document.getElementById('playlist-import'),
  criarVisivel: (function(){
    var b = document.getElementById('playlist-create');
    if (!b) return null;
    var r = b.getBoundingClientRect();
    return Math.round(r.width) + 'x' + Math.round(r.height);
  })()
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
        return "** " + str((e.get("exception") or {}).get("description", ""))[:220]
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
time.sleep(12)

print("=" * 78)
print("  O location.hash NAVEGA?")
print("=" * 78)
print()
print("  ANTES: " + str(ev(MEDIR)))
print()
print("  " + str(ev(INSTRUMENTAR)))
print()

# ---------------------------------------------------------------------------
# E AS DUAS VIAS, uma de cada vez
# ---------------------------------------------------------------------------
print("  --- via 1: escrever o `hash` sozinho ---")
print("    " + str(ev("(function(){ location.hash = '#/library'; return 'escrevi: ' + location.hash; })()")))
time.sleep(4)
print("    " + str(ev(MEDIR)))

print()
print("  --- via 2: e um `replace` + evento manual? ---")
print("    " + str(ev("""(function(){
  history.replaceState(null, '', '#/history');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  return 'replaceState + hashchange: ' + location.hash;
})()""")))
time.sleep(4)
print("    " + str(ev(MEDIR)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - nao sei o que o CLIQUE num botao da sidebar faz: nao testei")
print("    - e nao medi o botao `Voltar` do navegador")
ws.close()
