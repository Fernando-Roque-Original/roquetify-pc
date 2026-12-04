"""O PRINT da barra inferior — o play centrado, e o tempo no lugar.

***MEDIDO:***
    os botoes .. 276x44  x=822  centro=**960**   0px do centro da janela
    o play ..... 44x44   x=938  centro=**960**   0px
    o tempo .... **94x64**  x=996  y=941        <<< e o dock tem 73

***O tempo encolheu para `94x64` e caiu.*** *O `position: absolute` sem largura
fixa colapsa — *e a medicao apanhou-o no mesmo passo.*

> ***"O play ficou no centro, e o tempo ficou torto: *resolvi metade e criei um problema."***

***Este ficheiro tira o print, e o numero decide se o tempo esta torto ou so estreito.***
"""
import base64
import io
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

SAIDA = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP\sondas\prints"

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

# **O tema escuro, que e o do print do operador.**
ev("(function(){ localStorage.setItem('roquetify:appearance:v1',"
   "JSON.stringify({theme:'dark', accent:'green', density:'comfortable'})); return 1; })()")
cmd("Page.reload", ignoreCache=True)
time.sleep(13)
cmd("Page.bringToFront")

# **E o que esta DENTRO do tempo** — *porque o `94x64` pode ser so o contentor.*
print(str(ev("""(function(){
  var out = [];
  var t = document.querySelector('.transport > .timeline');
  if (t) {
    var cs = getComputedStyle(t);
    out.push('  .timeline ............. ' + Math.round(t.getBoundingClientRect().width) + 'x' +
             Math.round(t.getBoundingClientRect().height) +
             '  display=' + cs.display + '  position=' + cs.position);
    var filhos = t.children;
    for (var i = 0; i < filhos.length; i++) {
      var f = filhos[i], rf = f.getBoundingClientRect();
      out.push('    ' + (f.id || f.tagName.toLowerCase()).padEnd(18) +
               Math.round(rf.width) + 'x' + Math.round(rf.height) +
               '  x=' + Math.round(rf.x) + ' y=' + Math.round(rf.y));
    }
  }
  return out.join(String.fromCharCode(10));
})()""")))

time.sleep(1)

# **E o print da barra inteira.**
rc = ev("""(function(){
  var d = document.getElementById('player-dock');
  if (!d) return null;
  var r = d.getBoundingClientRect();
  return JSON.stringify([0, Math.round(r.y), Math.round(r.width), Math.round(r.height)]);
})()""")
try:
    rr = json.loads(rc)
    s = cmd("Page.captureScreenshot", format="png", captureBeyondViewport=True,
            clip={"x": 0, "y": rr[1], "width": rr[2], "height": rr[3], "scale": 1})
    d = (s.get("result") or {}).get("data") or ""
    if len(d) > 800:
        p = os.path.join(SAIDA, "w-dock-centrado.png")
        with open(p, "wb") as f:
            f.write(base64.b64decode(d))
        print(f"\n  PRINT {p}  ({os.path.getsize(p)} bytes)")
    else:
        print(f"\n  ** o capture devolveu {len(d)} bytes")
except Exception as e:
    print("  ** " + str(e)[:140])
ws.close()
