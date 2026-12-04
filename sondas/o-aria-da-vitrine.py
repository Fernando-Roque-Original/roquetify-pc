"""O `(10)` — O `aria-expanded` DA VITRINE, que e o espelho do `aberta`.

***A cadeia, e onde eu estou:***

    deveRodar() = pref.ligado && ** estaVisivel() ** && estaTocando()
    estaVisivel: () => Boolean(vitrine?.estaAberta?.())
    vitrine.mjs L449:  estaAberta: () => ** aberta **     <<< uma variavel do modulo

> ***"O `aberta` comeca a `false` (L123) e so fica `true` no `abrir()` (L275)."***
>
> ***"E eu abro a vitrine pelo `#vitrine-toggle` — *e o `app.js` **tambem** trata esse
> botao. *Se o caminho do `app.js` mostrar a vitrine **sem** chamar o `abrir()`, o
> `aberta` fica `false` — *e o `estaVisivel()` mente."***

***O espelho do `aberta` e o `aria-expanded` do botao:*** *o `abrir()` escreve-o.*

***Esta sonda compara:***
    - o `vitrine.hidden` (o DOM)
    - o `aria-expanded` (o espelho do `aberta`)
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

MEDIR = """JSON.stringify({
  vitrineHidden: (function(){
    var v = document.getElementById('vitrine');
    return v ? v.hidden : '(sem)';
  })(),
  // **O espelho do `aberta`** - *o `abrir()` e o `fechar` escrevem-no.*
  ariaExpanded: (function(){
    var b = document.getElementById('vitrine-toggle');
    return b ? (b.getAttribute('aria-expanded') || '(sem)') : '(sem botao)';
  })(),
  ariaPressed: (function(){
    var b = document.getElementById('vitrine-toggle');
    return b ? (b.getAttribute('aria-pressed') || '(sem)') : '(sem botao)';
  })(),
  bodyVitrine: document.body.dataset.vitrine || '(sem)',
  visualizadorLigado: document.body.dataset.visualizador || '(sem)',
  // **E o `#vitrine-toggle` tem MAIS de um tratador?** *Conto as marcas que o app deixa.*
  marcas: Object.keys(document.getElementById('vitrine-toggle') || {}).filter(function(k){
    return k.indexOf('__') === 0;
  })
}, null, 1)"""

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

print("=" * 96)
print("  (10) O `aria-expanded` E O `aberta`")
print("=" * 96)

print("\n  A. com a vitrine FECHADA:")
print(str(ev(MEDIR)))

print("\n  B. abro pelo `#vitrine-toggle`:")
ev("(function(){ document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(1.5)
print(str(ev(MEDIR)))

print("\n  C. e ponho a tocar:")
ev("""(function(){
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (b) b.click(); return 1;
})()""")
time.sleep(4.0)
print(str(ev(MEDIR)))

print("\n  D. e ligo o visualizador:")
ev("(function(){ if (document.body.dataset.visualizador !== 'ligado') "
   "document.getElementById('vtr-visual-ligar').click(); return 1; })()")
time.sleep(3.0)
print(str(ev(MEDIR)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - o `aria-expanded` e um ESPELHO: se o modulo o escrever noutro sitio, mente")
print("    - e as `marcas` so aparecem se o app marcar o botao (pode nao marcar)")
ws.close()
