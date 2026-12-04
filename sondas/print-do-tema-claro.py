"""O print do app num tema claro — e a sonda VERIFICA o ficheiro que anuncia.

***O erro que isto corrige:*** *a versao anterior imprimia `PRINT:` sem confirmar,
e o `captureScreenshot` devolve `""` quando a janela esta minimizada — *o
`open()` gravava zero bytes, sem erro, e a sonda dizia que tinha gravado.*

> ***"Dizer `PRINT:` nao e ter o ficheiro. Verificar que ele existe, sim."***
"""
import base64
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

SAIDA = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP\sondas\prints"

LEITURA = """
(function(){
  var cs = getComputedStyle(document.documentElement);
  var out = [];
  out.push('  data-theme ......... ' + document.documentElement.dataset.theme);
  out.push('  --base ............. ' + cs.getPropertyValue('--base').trim());
  out.push('  --text ............. ' + cs.getPropertyValue('--text').trim());
  out.push('  --veu .............. ' + cs.getPropertyValue('--veu').trim());
  out.push('  --icone-fraco ...... ' + cs.getPropertyValue('--icone-fraco').trim());
  out.push('  --brand ............ ' + cs.getPropertyValue('--brand').trim());
  out.push('  body background .... ' + getComputedStyle(document.body).backgroundColor);
  var b = document.getElementById('tools-toggle');
  if (b) {
    out.push('  o icone das ferramentas: color=' + getComputedStyle(b).color +
             '  fill=' + (b.querySelector('svg') ? getComputedStyle(b.querySelector('svg')).fill : '-'));
  }
  var d = document.getElementById('source-dialog');
  if (d) out.push('  o dialogo: background=' + getComputedStyle(d).backgroundColor);
  return out.join(String.fromCharCode(10));
})()
"""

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
        d = (e.get("exception") or {}).get("description") or e.get("text") or "?"
        return "** ERRO: " + str(d)[:200]
    return (res.get("result") or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
cmd("Emulation.setFocusEmulationEnabled", enabled=True)
cmd("Page.bringToFront")

# **O `Page.bringToFront` nao restaura uma janela minimizada.**
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
    print(f"  a janela {wid} foi posta em `normal`")

ev("""(function(){
  localStorage.setItem('roquetify:appearance:v1',
    JSON.stringify({theme:'hazy', accent:'amber', density:'comfortable'}));
  return 1;
})()""")
cmd("Page.reload", ignoreCache=True)
time.sleep(12)

print("=== o app no tema HAZY (o claro) ===")
print(str(ev(LEITURA)))

r = cmd("Page.captureScreenshot", format="png", captureBeyondViewport=True)
d = (r.get("result") or {}).get("data") or ""

# =========================================================================
# E A VERIFICACAO — a sonda confirma o que anuncia
# =========================================================================
if len(d) < 1000:
    print(f"\n  ** FALHOU: o `captureScreenshot` devolveu {len(d)} bytes.")
    print("     A janela pode estar minimizada, ou o alvo nao esta visivel.")
    print("     ** NAO gravei nada, e nao vou dizer que gravei. **")
else:
    p = os.path.join(SAIDA, "q-tema-hazy.png")
    with open(p, "wb") as f:
        f.write(base64.b64decode(d))
    if os.path.isfile(p) and os.path.getsize(p) > 1000:
        print(f"\n  PRINT: {p}")
        print(f"  ({os.path.getsize(p)} bytes, confirmado no disco)")
    else:
        print(f"\n  ** escrevi, mas o ficheiro NAO esta la: {p}")
ws.close()
