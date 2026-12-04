"""O `runRoute` CORRE? — e o que ele faz com o `#/library`.

***MEDIDO em 22/10/2026:***
    o hash muda para `#/library`
    o evento `hashchange` DISPARA
    **e o titulo continua o da Inicio** -> *o `runRoute` nao correu, ou falhou a meio*

***O titulo e escrito pelo `runRoute` logo no inicio:***
    document.title = route.view === "library" ? "Biblioteca — Roquetify" : ...

> ### ***"Se o titulo nao muda, o `runRoute` nao chegou onde escreve o titulo."***

***Entao esta sonda poem um ESPIAO na consola e no erro, e ve o que acontece.***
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
logs = []


def ler():
    while True:
        try:
            m = json.loads(ws.recv())
        except Exception:
            return
        if "id" in m:
            resp[m["id"]] = m
        else:
            # **E os eventos de consola, que o CDP manda sozinho.**
            if m.get("method") == "Runtime.consoleAPICalled":
                p = m.get("params") or {}
                txt = " ".join(str(a.get("value", a.get("description", "?")))
                               for a in (p.get("args") or []))
                logs.append(f"[{p.get('type')}] {txt[:200]}")
            if m.get("method") == "Runtime.exceptionThrown":
                d = ((m.get("params") or {}).get("exceptionDetails") or {})
                logs.append(f"[EXCECAO] {str(d.get('text'))[:120]} {str((d.get('exception') or {}).get('description'))[:220]}")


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

print("=" * 78)
print("  O `runRoute` CORRE?")
print("=" * 78)
print()
print("  estado: " + str(ev("JSON.stringify({hash: location.hash, titulo: document.title.slice(0,40)})")))

# =========================================================================
# 1. E SE EU NAVEGAR PELO CLIQUE, na sidebar?
# =========================================================================
print()
print("  --- 1. pelo CLIQUE num item da sidebar (e o que o operador faz) ---")
print("    " + str(ev("""(function(){
  var alvos = [].slice.call(document.querySelectorAll('.primary-nav a, .primary-nav button, nav a'));
  for (var i = 0; i < alvos.length; i++) {
    var t = alvos[i].textContent.trim().toLowerCase();
    if (t.indexOf('biblioteca') === 0) {
      alvos[i].click();
      return 'cliquei em \"' + alvos[i].textContent.trim() + '\"';
    }
  }
  return '** nao achei o item da Biblioteca';
})()""")))
time.sleep(4)
print("    depois do clique: " + str(ev("JSON.stringify({hash: location.hash, titulo: document.title.slice(0,40), criar: (function(){var b=document.getElementById('playlist-create'); if(!b) return null; var r=b.getBoundingClientRect(); return Math.round(r.width)+'x'+Math.round(r.height);})()})")))

# =========================================================================
# 2. E PELA URL, com o evento a disparar
# =========================================================================
print()
print("  --- 2. pela URL, com o `hashchange` a disparar ---")
print("    " + str(ev("""(function(){
  history.pushState(null, '', '#/library');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  return 'disparei o hashchange com o hash em ' + location.hash;
})()""")))
time.sleep(4)
print("    depois: " + str(ev("JSON.stringify({hash: location.hash, titulo: document.title.slice(0,40)})")))

# =========================================================================
# 3. E O QUE A CONSOLA DISSE
# =========================================================================
time.sleep(2)
print()
print("  --- 3. e a CONSOLA ---")
if logs:
    for l in logs[-12:]:
        print("    " + l)
else:
    print("    (nada na consola)")

print()
print("  --- PROVA NEGATIVA ---")
print("    - nao sei se o `runRoute` existe no escopo global: o espiao nao o alcanca")
ws.close()
