"""O `(6)` — o botao do disco aparece SO dentro da vitrine?

***A correccao:*** *o `vitrine.mjs` escreve `body.dataset.vitrine`, e o CSS
esconde o `#disco-toggle` quando esta `fechada`.*

***E o que se mede:***
    1. com a vitrine FECHADA: o botao existe? mede quanto?
    2. a abrir a vitrine: ele APARECE?
    3. a fechar: ele desaparece outra vez?
    4. e o `#vtr-disco` de dentro continua a funcionar?

> ***"Esconder nao e apagar: a delegacao tem de continuar a funcionar."***
"""
import io
import json
import os
import re
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
V_CSS = (re.search(r"styles\.css\?v=(\d+)", h) or [None, "?"])[1]
V_VTR = (re.search(r"vitrine\.mjs\?v=(\d+)", h) or [None, "?"])[1]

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


ESTADO = """(function(){
  var b = document.getElementById('disco-toggle');
  var v = document.getElementById('vitrine');
  var out = {
    dataVitrine: document.body.dataset.vitrine || '(sem atributo)',
    vitrineHidden: v ? v.hidden : null,
    cssOk: null
  };
  if (b) {
    var r = b.getBoundingClientRect();
    var cs = getComputedStyle(b);
    out.disco = Math.round(r.width) + 'x' + Math.round(r.height);
    out.display = cs.display;
    out.visivel = r.width > 0;
  }
  // **A versao do CSS, para eu saber se a pagina tem o ficheiro novo.**
  for (var i = 0; i < document.styleSheets.length; i++) {
    var f = document.styleSheets[i];
    if (f.href && f.href.indexOf('styles.css') >= 0) out.cssOk = f.href.split('?v=')[1];
  }
  return JSON.stringify(out);
})()"""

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

print("=" * 78)
print("  O `(6)`: o botao do disco so DENTRO da vitrine")
print("=" * 78)
print(f"  o index.html pede: styles.css?v={V_CSS}  vitrine.mjs?v={V_VTR}")

print()
print("  1. com a vitrine FECHADA")
e = json.loads(ev(ESTADO))
print(f"     body[data-vitrine] ..... {e.get('dataVitrine')}")
print(f"     o #disco-toggle ........ {e.get('disco')}  display={e.get('display')}")
print(f"     ** visivel? ............ {'SIM (e NAO devia!)' if e.get('visivel') else 'NAO  OK'}")

print()
print("  2. a ABRIR a vitrine (pelo botao de verdade)")
ev("(function(){ document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(3)
e = json.loads(ev(ESTADO))
print(f"     body[data-vitrine] ..... {e.get('dataVitrine')}")
print(f"     o #disco-toggle ........ {e.get('disco')}  display={e.get('display')}")
print(f"     ** visivel? ............ {'SIM  OK' if e.get('visivel') else 'NAO (e devia!)'}")

# **E o de dentro da vitrine continua a delegar?**
antes = ev("document.getElementById('disco-toggle').title")
ev("(function(){ var v = document.getElementById('vtr-disco'); if (v) v.click(); return 1; })()")
time.sleep(1)
depois = ev("document.getElementById('disco-toggle').title")
print(f"     e o `#vtr-disco` delegou? {str(antes)[:30]!r} -> {str(depois)[:30]!r}  "
      f"{'OK' if antes != depois else '** NAO MUDOU'}")

print()
print("  3. e a FECHAR outra vez")
# **O ID VERDADEIRO e `#vitrine-close`.** *Eu escrevi `#vitrine-fechar`, que nao
# existe — e o passo 3 falhou por isso, e nao pelo codigo.*
# > ***"Eu inventei um id em portugues, num app que os tem em ingles: *medir
# > antes de escrever, e a licao `#1`."***
fechou = ev("""(function(){
  var b = document.getElementById('vitrine-close');
  if (!b) return '** nao ha #vitrine-close';
  b.click();
  return 'cliquei em #vitrine-close';
})()""")
print(f"     {fechou}")
time.sleep(2)
e = json.loads(ev(ESTADO))
print(f"     body[data-vitrine] ..... {e.get('dataVitrine')}")
print(f"     ** visivel? ............ {'SIM (e NAO devia!)' if e.get('visivel') else 'NAO  OK'}")

print()
print("  --- PROVA NEGATIVA ---")
print("    - so o `#disco-toggle`: os outros (letra, embaralhar) continuam no dock")
print("    - e nao testei o atalho de teclado que o abre")
ws.close()
