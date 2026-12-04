"""O `0:00 / 0:00` DA BARRA — *e a contradicao que o print levantou.*

***MEDIDO em 22/10/2026, e as duas fontes DISCORDAM:***

    `sondas/os-tres-defeitos-do-print.py` -> `#player-current` diz ** 0:48 **
    e o PRINT .............................. diz ** 0:00 / 0:00 **

> ***"Os dois nao podem estar certos. *E e a segunda vez hoje que o print me mostra
> uma coisa que a sonda nao ve."***

***A hipotese:*** *o print e tirado `3` segundos depois de ligar o visualizador, e o
`timeupdate` do `<audio>` pode ainda nao ter corrido - *ou o `player-current` e
escrito por um caminho que **nao** corre na vitrine.*

***Esta sonda le a barra EM CINCO INSTANTES seguidos, de meio em meio segundo.***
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

BARRA = """JSON.stringify({
  atual: (function(){
    var e = document.getElementById('player-current');
    return e ? (e.textContent || '').trim() : '(sem #player-current)';
  })(),
  total: (function(){
    var e = document.getElementById('player-duration');
    return e ? (e.textContent || '').trim() : '(sem #player-duration)';
  })(),
  // **E todos os que parecem tempo, para eu nao escolher o errado.**
  todos: Array.prototype.slice.call(document.querySelectorAll('[id*=current],[id*=duration],[class*=tempo]'))
    .slice(0, 6).map(function(e){
      return { id: e.id || e.className, texto: (e.textContent || '').trim().slice(0, 12) };
    }),
  som: (function(){
    var a = document.getElementById('audio-player');
    return a ? { t: Math.round(a.currentTime * 10) / 10,
                 d: isFinite(a.duration) ? Math.round(a.duration) : null,
                 readyState: a.readyState } : '(sem)';
  })(),
  // **E o slider, que e a outra metade da barra.**
  progresso: (function(){
    var p = document.getElementById('player-progress');
    return p ? { value: p.value, max: p.max, min: p.min } : '(sem slider)';
  })()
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
print("  O `0:00 / 0:00` DA BARRA")
print("=" * 96)

print("\n  A. com a app em silencio:")
print(str(ev(BARRA)))

print("\n  B. e ponho a tocar:")
ev("""(function(){
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (b) b.click(); return 1;
})()""")

for i in range(1, 6):
    time.sleep(1.0)
    d = ev(BARRA)
    try:
        o = json.loads(d)
        print(f"     {i}s: atual=** {o['atual']} **  total=** {o['total']} **  "
              f"slider={o['progresso']}  som={o['som']}")
    except Exception:
        print(f"     {i}s: {str(d)[:200]}")

print("\n  C. e todos os elementos que parecem tempo:")
print(str(ev(BARRA)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - o `textContent` pode nao ser o que a barra MOSTRA: o CSS pode sobrepor")
print("    - e o `timeupdate` dispara a cada 250ms: meio segundo pode apanhar dois")
ws.close()
