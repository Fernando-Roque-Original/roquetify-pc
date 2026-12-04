"""
A SECCAO DO DISCO, DEPOIS DO RELOAD — e com a versao CONFIRMADA antes de medir.

***A licao `#2` feita como codigo:*** *a sonda le o `?v=` que a pagina carregou,
*compara com o que o `index.html` diz, e **so mede se baterem**.*

> ***"Medir a RELACAO entre o disco e a pagina — e nao medir as cegas."***
"""
import base64
import io
import json
import os
import re
import threading
import time
import urllib.request

from websocket import create_connection

SAIDA = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP\sondas\prints"
APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"

# **O `?v=` que o DISCO pede.**
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
m = re.search(r"styles\.css\?v=(\d+)", h)
V_DISCO = m.group(1) if m else "?"
print(f"  o `index.html` no disco pede styles.css?v={V_DISCO}")


def ligar():
    alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
    alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
    ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=90,
                           max_size=200 * 1024 * 1024, suppress_origin=True)
    n = [0]
    resp = {}

    def ler():
        while True:
            try:
                mm = json.loads(ws.recv())
            except Exception:
                return
            if "id" in mm:
                resp[mm["id"]] = mm

    threading.Thread(target=ler, daemon=True).start()

    def cmd(met, **p):
        n[0] += 1
        i = n[0]
        ws.send(json.dumps({"id": i, "method": met, "params": p}))
        t0 = time.time()
        while time.time() - t0 < 70:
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
    return ws, cmd, ev


ws, cmd, ev = ligar()
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")

cmd("Page.reload", ignoreCache=True)
time.sleep(14)

# =========================================================================
# 1. A VERIFICACAO DA VERSAO — antes de qualquer medicao
# =========================================================================
V_PAGINA = ev("""(function(){
  var nomes = [];
  for (var i = 0; i < document.styleSheets.length; i++) {
    var fl = document.styleSheets[i];
    if (fl.href && fl.href.indexOf('styles.css') >= 0) nomes.push(fl.href.split('?v=')[1]);
  }
  return nomes.join(',');
})()""")
print(f"  a pagina carregou styles.css?v={V_PAGINA}")

if str(V_PAGINA).split(",")[0].strip() != V_DISCO:
    print(f"  ** A VERSAO NAO BATE: pagina={V_PAGINA} disco={V_DISCO}")
    print("     -> NAO vou medir: a medicao seria do ficheiro antigo.")
    ws.close()
    raise SystemExit(1)

print("  ok: a versao bate. A medir.")
print()

ev("""(function(){
  var d = document.getElementById('source-dialog');
  if (d && !d.open) d.showModal();
  var s = document.getElementById('appearance-accent');
  if (s) { s.value = 'custom'; s.dispatchEvent(new Event('change', {bubbles:true})); }
  return 1;
})()""")
time.sleep(3)

# =========================================================================
# 2. A MEDICAO
# =========================================================================
print("=" * 78)
print("  A SECCAO DO DISCO, agora")
print("=" * 78)
print(str(ev("""(function(){
  var out = [];
  var f = document.getElementById('pref-disco-e-eq');
  if (!f) return '** sem fieldset';
  var cf = getComputedStyle(f);
  var rf = f.getBoundingClientRect();
  out.push('  o fieldset: ' + Math.round(rf.width) + 'x' + Math.round(rf.height));
  out.push('    display=' + cf.display);
  out.push('    grid-template-columns=' + cf.gridTemplateColumns);
  out.push('    grid-column=' + cf.gridColumn);
  out.push('');
  out.push('  os filhos, e onde cada um cai:');
  [].slice.call(f.children).forEach(function(c, i){
    var r = c.getBoundingClientRect();
    out.push('    ' + i + '. <' + c.tagName.toLowerCase() + (c.id ? '#' + c.id : '') + '>  ' +
             Math.round(r.width) + 'x' + Math.round(r.height) +
             '  em x=' + Math.round(r.x) + ' y=' + Math.round(r.y));
  });
  return out.join(String.fromCharCode(10));
})()
""")))

# =========================================================================
# 3. E O PRINT
# =========================================================================
rect = ev("""(function(){
  var f = document.getElementById('pref-disco-e-eq');
  f.scrollIntoView({ block: 'center' });
  var r = f.getBoundingClientRect();
  return JSON.stringify([Math.max(0,Math.round(r.x)-14), Math.max(0,Math.round(r.y)-14),
                         Math.round(r.width)+28, Math.round(r.height)+28]);
})()""")
try:
    rc = json.loads(rect)
    s = cmd("Page.captureScreenshot", format="png", captureBeyondViewport=True,
            clip={"x": rc[0], "y": rc[1], "width": rc[2], "height": rc[3], "scale": 2})
    d = (s.get("result") or {}).get("data") or ""
    if len(d) > 800:
        p = os.path.join(SAIDA, "u-disco-e-eq.png")
        with open(p, "wb") as f:
            f.write(base64.b64decode(d))
        print()
        print(f"  PRINT {p}  ({os.path.getsize(p)} bytes)")
    else:
        print(f"\n  ** o capture devolveu {len(d)} bytes")
except Exception as e:
    print("  ** " + str(e)[:120])
ws.close()
