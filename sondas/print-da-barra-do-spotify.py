"""Print da barra do SPOTIFY (9222) — para ter a regua ao lado da nossa."""
import base64
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

SAIDA = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP\sondas\prints"


def abrir(porta):
    alvos = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{porta}/json/list", timeout=8).read())
    paginas = [a for a in alvos if a.get("type") == "page"]
    print(f"  porta {porta}: {len(paginas)} pagina(s)")
    for a in paginas:
        print("    " + (a.get("url") or "?")[:72])
    alvo = paginas[0]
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
            d = (e.get("exception") or {}).get("description") or e.get("text") or "?"
            return "** ERRO: " + str(d)[:180]
        return (res.get("result") or {}).get("value")

    cmd("Runtime.enable")
    cmd("Page.enable")
    cmd("Page.bringToFront")
    return ws, cmd, ev


def recortar(cmd, rect, nome):
    r = cmd("Page.captureScreenshot", format="png", captureBeyondViewport=True,
            clip={"x": rect[0], "y": rect[1], "width": rect[2], "height": rect[3], "scale": 2})
    d = (r.get("result") or {}).get("data") or ""
    if len(d) < 800:
        print(f"  ** {nome}: o capture devolveu {len(d)} bytes — NAO gravei")
        return
    p = os.path.join(SAIDA, nome)
    with open(p, "wb") as f:
        f.write(base64.b64decode(d))
    print(f"  PRINT {nome}  ({os.path.getsize(p)} bytes)")


print("=" * 74)
print("  A BARRA DO SPOTIFY (a regua)")
print("=" * 74)
ws, cmd, ev = abrir(9222)

r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)

# **Acha a barra de baixo do Spotify.** *O `data-testid` deles e estavel.*
info = ev("""(function(){
  var c = document.querySelector('[data-testid="now-playing-bar"]')
       || document.querySelector('footer')
       || document.querySelector('[class*="now-playing"]');
  if (!c) {
    var alt = [];
    document.querySelectorAll('div, footer').forEach(function(e){
      var r = e.getBoundingClientRect();
      if (r.height > 60 && r.height < 130 && r.width > 900 && r.bottom > window.innerHeight - 20) {
        alt.push(e.className.toString().slice(0,60));
      }
    });
    return 'NAO ACHEI. candidatos: ' + alt.slice(0,6).join(' | ');
  }
  var b = c.getBoundingClientRect();
  // **E os botoes dentro dela, com tamanho**
  var botoes = [];
  c.querySelectorAll('button').forEach(function(x){
    var rb = x.getBoundingClientRect();
    if (rb.width === 0) return;
    botoes.push({
      t: (x.getAttribute('aria-label') || x.title || x.getAttribute('data-testid') || '?').slice(0,26),
      w: Math.round(rb.width), h: Math.round(rb.height), x: Math.round(rb.x)
    });
  });
  return JSON.stringify({rect: [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)],
                         botoes: botoes});
})()""")
print("  " + str(info)[:2400])
try:
    d = json.loads(info)
    recortar(cmd, d["rect"], "s-spotify-barra.png")
except Exception:
    pass
ws.close()
