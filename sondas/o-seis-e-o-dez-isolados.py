"""O `(6)` E O `(10)` — ISOLADOS. *Porque a sonda de oito passos se contaminou.*

***O que a verificacao final deu:***

    ** FALHA (6)  estados ['off','all','one'], espelham=** False **
    ** FALHA (10) tinta=5634 canvas=464x464 desvio=** -262, -250 **

> ***"E o `-262,-250` sao o NEGATIVO do centro do disco - *logo o canvas estava
> em `0,0`, *que e o que o `getBoundingClientRect` de um elemento **escondido** devolve."***

***E a causa e a MINHA SONDA:*** *o `(9)` poe `pref-disco = 'quadrado'` e clica no
reset - *e o `body[data-disco="capa"]` **esconde o canvas** (`styles.css L4821`).*

***Erro `#49`: oito verificacoes num so passo, e uma contamina a seguinte.***

***Esta sonda mede os DOIS, ISOLADOS, com as condicoes certas.***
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
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))), flush=True)

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=60,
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
    while time.time() - t0 < 60:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        raise RuntimeError(str((e.get("exception") or {}).get("description", ""))[:110])
    if "value" not in (res.get("result") or {}):
        raise RuntimeError("sem valor")
    return res["result"]["value"]


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")

# ===========================================================================
print("=" * 96, flush=True)
print("  O `(10)` — O ANEL, com o DISCO em `redondo`", flush=True)
print("=" * 96, flush=True)
# **Limpo o disco primeiro** - *porque o `capa` esconde o canvas.*
ev("(function(){ try { localStorage.removeItem('roquetify:disco:v1'); } catch(e){} return 1; })()")
cmd("Page.reload", ignoreCache=True)
time.sleep(9)
ev("""(function(){
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (b) b.click(); return 1;
})()""")
time.sleep(5)
ev("(function(){ if (document.getElementById('vitrine').hidden) document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)
ev("(function(){ if (document.body.dataset.visualizador !== 'ligado') document.getElementById('vtr-visual-ligar').click(); return 1; })()")
time.sleep(1.5)
# **E ponho o disco REDONDO** - *que e o que faz o anel aparecer.*
print("  o disco: " + str(ev("""JSON.stringify((function(){
  var s = document.getElementById('vtr-disco');
  var antes = document.body.dataset.disco;
  // **O `#vtr-disco` cicla: capa -> quadrado -> redondo.**
  for (var i = 0; i < 4 && document.body.dataset.disco !== 'redondo'; i++) s.click();
  return { antes: antes, depois: document.body.dataset.disco };
})())""")), flush=True)
time.sleep(3)

o = ev("""JSON.stringify((function(){
  var c = document.getElementById('vitrine-visualizador');
  var capa = document.getElementById('vitrine-capa');
  var vis = c ? getComputedStyle(c).display : '(sem)';
  var t = 0;
  if (c && c.width > 2 && vis !== 'none') {
    var d = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    for (var i = 3; i < d.length; i += 16) if (d[i] > 8) t++;
  }
  var rc = c ? c.getBoundingClientRect() : null;
  var rp = capa ? capa.getBoundingClientRect() : null;
  return { display: vis, comTinta: t, canvas: c ? c.width + 'x' + c.height : '(sem)',
           rect: rc ? Math.round(rc.width) + 'x' + Math.round(rc.height) : '(sem)',
           desvioX: rc && rp && rc.width ? Math.round((rc.x + rc.width/2) - (rp.x + rp.width/2)) : '(sem)',
           desvioY: rc && rp && rc.width ? Math.round((rc.y + rc.height/2) - (rp.y + rp.height/2)) : '(sem)' };
})())""")
print("  " + str(o), flush=True)
try:
    d = json.loads(o)
    ok = d["display"] != "none" and d["comTinta"] > 500 and d["desvioX"] == 0 and d["desvioY"] == 0
    print(f"  ** o `(10)` {'OK' if ok else '** FALHA'} **", flush=True)
except Exception as e:
    print("  ** " + str(e)[:100], flush=True)

# ===========================================================================
print(flush=True)
print("=" * 96, flush=True)
print("  O `(6)` — O REPETIR, com ESPERA entre os cliques", flush=True)
print("=" * 96, flush=True)
try:
    ev("(function(){ location.hash = '#/home'; return 1; })()")
    time.sleep(2)
    print("  o estado de partida: " + str(ev("""JSON.stringify((function(){
    var d = document.getElementById('player-repeat').querySelector('[data-icon]:not([hidden])');
    return { icone: d ? d.getAttribute('data-icon') : '(sem)' };
  })())""")), flush=True)
    for i in (1, 2, 3):
        ev("(function(){ document.getElementById('vtr-repeat').click(); return 1; })()")
        time.sleep(1.0)
        o = ev("""JSON.stringify((function(){
      var d = document.getElementById('player-repeat').querySelector('[data-icon]:not([hidden])');
      var v = document.getElementById('vtr-repeat').querySelector('[data-icon]:not([hidden])');
      var dd = document.getElementById('player-repeat').getAttribute('aria-label');
      var vv = document.getElementById('vtr-repeat').getAttribute('aria-label');
      return { dock: d ? d.getAttribute('data-icon') : '(sem)',
               vitrine: v ? v.getAttribute('data-icon') : '(sem)',
               dockAria: dd, vitrineAria: vv };
    })())""")
        print(f"  clique {i}: {o}", flush=True)
except Exception as e:
    print("  ** " + str(e)[:110], flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o `#vtr-disco` cicla por tres estados: se eu nao o levar a `redondo`, o anel nao aparece", flush=True)
print("    - e o `#vtr-repeat` clica o do dock: os dois TEM de andar juntos", flush=True)
ws.close()
