"""O `(6)` MEDIDO — os tres estados do `#vtr-repeat`, com o dock ao lado.

***A correcao ja esta no `index.html`:*** *o `#vtr-repeat` tem os tres
`data-icon` (`off` · `all` · `one`), e o `mostrarIcone` re-escreve os `hidden`.*

> ***"O `hidden` no HTML e so o estado inicial — *o mecanismo tira-o e poe-no."***

***Esta sonda clica o `#vtr-repeat` TRES vezes, e em cada uma diz:***
    - o `aria-pressed` e o `aria-label` dos dois botoes
    - **e qual `<svg>` esta VISIVEL** em cada um
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

ESTADO = """(function(){
  function visivel(id) {
    var b = document.getElementById(id);
    if (!b) return '(sem botao)';
    var out = [];
    b.querySelectorAll('[data-icon]').forEach(function(f){
      if (!f.hasAttribute('hidden')) out.push(f.dataset.icon);
    });
    return out.join(',') || '(nenhum)';
  }
  function rotulo(id) {
    var b = document.getElementById(id);
    return b ? (b.getAttribute('aria-label') || '?') : '(sem)';
  }
  return JSON.stringify({
    dock:   { icone: visivel('player-repeat'), rotulo: rotulo('player-repeat'),
              pressed: (document.getElementById('player-repeat') || {}).getAttribute ?
                       document.getElementById('player-repeat').getAttribute('aria-pressed') : null },
    vitrine:{ icone: visivel('vtr-repeat'), rotulo: rotulo('vtr-repeat'),
              pressed: document.getElementById('vtr-repeat').getAttribute('aria-pressed') }
  });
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

print("=" * 88)
print("  (6) OS TRES ESTADOS DO `#vtr-repeat`")
print("=" * 88)
print("\n  estado 0 (o que veio do HTML):")
print("    " + str(ev(ESTADO)))

for k in (1, 2, 3):
    ev("(function(){ document.getElementById('vtr-repeat').click(); return 1; })()")
    time.sleep(0.6)
    print(f"\n  depois do clique {k} no `#vtr-repeat`:")
    print("    " + str(ev(ESTADO)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - o `#vtr-repeat` clica o do dock, logo os dois tem de andar juntos")
print("    - e nao testei o efeito na REPRODUCAO (se repete mesmo)")
ws.close()
