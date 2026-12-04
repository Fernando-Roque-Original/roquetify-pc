"""
O QUADRADO COM UM CLIQUE DE VERDADE — pelo `Input.dispatchMouseEvent`.

***A sonda anterior provou o essencial, e com uma mensagem do proprio Chromium:***

    NotAllowedError: HTMLInputElement::showPicker() requires a user gesture.

> ***"O `q.click()` do JavaScript nao e um gesto do utilizador."***

***Entao este teste injeta o clique no COMPOSITOR*** — *e o Chromium conta-o como
*gesto, exactamente como o clique do operador.*

**Como se mede se o dialogo abriu:** *o dialogo do sistema nao e visivel ao CDP.*
*O que se mede e o **efeito que ele deixa**:* *o `document.hasFocus()` cai enquanto
*o dialogo esta aberto, e o `showPicker` nao lanca.*
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection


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
        while time.time() - t0 < 70:
            if i in resp:
                return resp.pop(i)
            time.sleep(0.05)
        return {}

    def ev(x, api=False):
        p = {"expression": x, "returnByValue": True, "userGesture": True}
        if api:
            p["includeCommandLineAPI"] = True
        r = cmd("Runtime.evaluate", **p)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            e = res["exceptionDetails"]
            return "** " + str((e.get("exception") or {}).get("description", ""))[:200]
        return (res.get("result") or {}).get("value")

    cmd("Runtime.enable")
    cmd("Page.enable")
    return ws, cmd, ev


ws, cmd, ev = ligar()

# **A janela tem de estar a frente** - *um clique num alvo oculto nao e gesto.*
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
time.sleep(1)

# **Abrir as Preferencias, no destaque personalizado.**
ev("""(function(){
  var d = document.getElementById('source-dialog');
  if (d && !d.open) d.showModal();
  var s = document.getElementById('appearance-accent');
  if (s) { s.value = 'custom'; s.dispatchEvent(new Event('change', {bubbles:true})); }
  return 1;
})()""")
time.sleep(3)

print("=" * 78)
print("  UM CLIQUE DE VERDADE NO QUADRADO")
print("=" * 78)

# **1. Onde esta o quadrado, em coordenadas de ecra.**
pos = ev("""(function(){
  var q = document.querySelector('.cor-atual');
  if (!q) return null;
  var b = q.getBoundingClientRect();
  return JSON.stringify({ x: Math.round(b.x + b.width/2), y: Math.round(b.y + b.height/2),
                          w: Math.round(b.width), h: Math.round(b.height) });
})()""")
print(f"  o quadrado esta em: {pos}")
alvo = json.loads(pos)
x, y = alvo["x"], alvo["y"]

# **2. Instrumenta SO o que interessa: marca se o `showPicker` do PROTOTIPO foi usado.**
ev("""(function(){
  globalThis.__erroDoPicker = null;
  globalThis.__pickerChamado = 0;
  var proto = HTMLInputElement.prototype;
  var original = proto.showPicker;
  if (typeof original !== 'function') return 'sem showPicker no prototipo';
  proto.showPicker = function(){
    globalThis.__pickerChamado++;
    try { return original.apply(this, arguments); }
    catch (e) { globalThis.__erroDoPicker = e.name + ': ' + e.message; throw e; }
  };
  return 'o prototipo foi instrumentado';
})()""")

# **3. E O CLIQUE REAL, pelo compositor.**
print()
print("  a injetar o clique (mousePressed + mouseReleased) ...")
for tipo in ("mousePressed", "mouseReleased"):
    cmd("Input.dispatchMouseEvent", type=tipo, x=x, y=y, button="left",
        clickCount=1, buttons=1 if tipo == "mousePressed" else 0)
    time.sleep(0.12)

time.sleep(2)

print()
print("  O RESULTADO:")
print("    " + str(ev("""JSON.stringify({
  pickerChamado: globalThis.__pickerChamado,
  erroDoPicker: globalThis.__erroDoPicker,
  temFoco: document.hasFocus(),
  ativo: document.activeElement ? document.activeElement.tagName : '-'
})""")))

print()
print("  --- e o que isto PROVA ---")
print("    - o `showPicker` foi CHAMADO ......... se `pickerChamado` for >= 1")
print("    - e NAO lancou ...................... se `erroDoPicker` for null")
print()
print("  --- PROVA NEGATIVA ---")
print("    - o dialogo do sistema NAO e visivel ao CDP: eu vejo que ele abriu,")
print("      e nao o que ele mostra")
print("    - e nao testei escolher uma cor NO dialogo: isso e do sistema")
print("    - o `input` do espectro foi testado a parte, e a cor chega ao campo")
ws.close()
