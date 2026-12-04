"""Print de um ELEMENTO da tela — para eu OLHAR, e nao so medir numeros."""
import base64
import json
import os
import sys
import threading
import time
import urllib.request

from websocket import create_connection

SAIDA = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP\sondas\prints"


def abrir():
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
        while time.time() - t0 < 80:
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
            return "** ERRO: " + str(d)[:200]
        return (res.get("result") or {}).get("value")

    cmd("Runtime.enable")
    cmd("Page.enable")
    cmd("Emulation.setFocusEmulationEnabled", enabled=True)
    cmd("Page.bringToFront")
    return ws, cmd, ev


def recortar(cmd, ev, rect, nome):
    """*Tira o print so de uma regiao da tela, e confirma que gravou.*"""
    r = cmd("Page.captureScreenshot", format="png", captureBeyondViewport=True,
            clip={"x": rect[0], "y": rect[1], "width": rect[2], "height": rect[3], "scale": 2})
    d = (r.get("result") or {}).get("data") or ""
    if len(d) < 800:
        print(f"  ** {nome}: o capture devolveu {len(d)} bytes — nao gravei")
        return None
    p = os.path.join(SAIDA, nome)
    with open(p, "wb") as f:
        f.write(base64.b64decode(d))
    if os.path.isfile(p) and os.path.getsize(p) > 800:
        print(f"  PRINT {nome}  ({os.path.getsize(p)} bytes)")
        return p
    print(f"  ** {nome}: escrevi, mas nao esta la")
    return None


if __name__ == "__main__":
    ws, cmd, ev = abrir()
    # **A janela tem de estar visivel.**
    r = cmd("Browser.getWindowForTarget")
    wid = (r.get("result") or {}).get("windowId")
    if wid:
        cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
        time.sleep(2)

    alvos = sys.argv[1:]
    for alvo in alvos:
        rect = ev("""(function(){
          var e = document.querySelector(%s);
          if (!e) return null;
          e.scrollIntoView({ block: 'center' });
          return null;
        })()""" % json.dumps(alvo))
        time.sleep(1)
        r = ev("""(function(){
          var e = document.querySelector(%s);
          if (!e) return '** nao existe: %s';
          var b = e.getBoundingClientRect();
          return JSON.stringify([Math.max(0,Math.round(b.x)-14), Math.max(0,Math.round(b.y)-14),
                                 Math.round(b.width)+28, Math.round(b.height)+28]);
        })()""" % (json.dumps(alvo), alvo))
        try:
            rect = json.loads(r)
        except Exception:
            print(f"  -- {alvo}: {r}")
            continue
        nome = "r-" + alvo.replace("#", "").replace(".", "").replace("[", "-").replace("]", "")[:28] + ".png"
        recortar(cmd, ev, rect, nome)
    ws.close()
