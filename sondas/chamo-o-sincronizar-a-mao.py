"""O `(10)` — A EXPERIENCIA DECISIVA: chamar o `sincronizar()` A MAO.

***O erro de metodo `#21`, e e o mais caro de todos:***

    eu andei a medir os **inputs** do laco (as tres condicoes, o canvas, o som, o no)
    em vez de **accionar o laco a mao** e ver se ele responde.

> ***"Se o `sincronizar()` chamado a mao fizer o contador subir: *o defeito e o GATILHO.
> *Se nao fizer: *o defeito e o LACO."***

***Esta sonda:***
    1. instala o espiao do desenho
    2. poe tudo em condicoes (a tocar, vitrine aberta, ligado)
    3. le o contador
    4. ** chama o `Roquetify.visualizador()` ... e o `globalThis.visualizador` se existir **
    5. e le o contador outra vez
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
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))))

ESPIAO = """(function(){
  globalThis.__quadros = 0;
  var c = document.getElementById('vitrine-visualizador');
  if (!c) return '** sem canvas';
  var ctx = c.getContext('2d');
  if (ctx.__espionado) return 'ja espionado';
  ctx.__espionado = true;
  ['fillRect','stroke','fill','beginPath','arc','clearRect','moveTo','lineTo','closePath','ellipse']
    .forEach(function(m){
      var orig = ctx[m];
      if (typeof orig !== 'function') return;
      ctx[m] = function(){ globalThis.__quadros++; return orig.apply(this, arguments); };
    });
  return 'espiao instalado';
})()"""

CONTAR = "globalThis.__quadros"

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

# **As condicoes, todas de uma vez.**
ev("""(function(){
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (b) b.click(); return 1;
})()""")
time.sleep(4.0)
ev("(function(){ if (document.getElementById('vitrine').hidden) "
   "document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(1.5)
ev("(function(){ if (document.body.dataset.visualizador !== 'ligado') "
   "document.getElementById('vtr-visual-ligar').click(); return 1; })()")
time.sleep(2.0)
print("  1. espiao: " + str(ev(ESPIAO)))
time.sleep(0.5)
base = ev(CONTAR)
print(f"  2. antes de eu tocar em nada: quadros = ** {base} **")

# **A EXPERIENCIA: chamo o `sincronizar` a mao.**
print("\n  3. CHAMO O `sincronizar()` A MAO:")
print("     " + str(ev("""(function(){
  var r = globalThis.Roquetify;
  if (!r || !r.visualizador) return '** sem Roquetify.visualizador';
  var retrato = r.visualizador();
  // **A accao que eu acrescentei** - *e a unica forma de accionar o laco de fora.*
  if (typeof retrato.sincronizar === 'function') {
    retrato.sincronizar();
    return 'chamei o Roquetify.visualizador().sincronizar()';
  }
  // **E o fallback, se o objeto estiver no window.**
  if (globalThis.visualizador && typeof globalThis.visualizador.sincronizar === 'function') {
    globalThis.visualizador.sincronizar();
    return 'chamei o globalThis.visualizador.sincronizar()';
  }
  return '** nao ha accao: ' + Object.keys(retrato).join(',');
})()""")))

time.sleep(2.5)
depois = ev(CONTAR)
print(f"  4. e depois de 2,5s: quadros = ** {depois} **")
print(f"     ** o laco respondeu? {'SIM' if depois != base else '** NAO'}")

print("\n  5. e a coroa, para confirmar:")
print("     " + str(ev("""JSON.stringify((function(){
  var c = document.getElementById('vitrine-visualizador');
  if (!c || c.width < 2) return '(vazio)';
  var d = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  var t = 0; for (var i = 3; i < d.length; i += 16) if (d[i] > 8) t++;
  return { comTinta: t, quadros: globalThis.__quadros };
})())""")))

print()
print("  --- PROVA NEGATIVA ---")
print("    - se o `visualizador` nao estiver no `window`, nao consigo chama-lo")
print("    - e o espiao das 10 operacoes: um desenho por `createLinearGradient` escapa")
ws.close()
