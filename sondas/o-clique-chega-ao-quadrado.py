"""
O CLIQUE CHEGA AO QUADRADO? — a medicao mais simples, feita por ultimo.

***O `elementFromPoint` diz `BUTTON.cor-atual`, e o `pickerChamado` deu `0`.***
*Entao: o clique chega ao botao? E se chega, o `showPicker` e chamado?*

***Tres contadores, do mais exterior para o mais interior:***
    1. um `click` no quadrado (captura)      ... o clique ENTROU no botao?
    2. um `click` no quadrado (bolha)        ... e o listener do qol-ui correu?
    3. `showPicker` no PROTOTIPO             ... e o picker foi chamado?
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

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
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
time.sleep(1)

ev("""(function(){
  var d = document.getElementById('source-dialog');
  if (d && !d.open) d.showModal();
  var s = document.getElementById('appearance-accent');
  if (s) { s.value = 'custom'; s.dispatchEvent(new Event('change', {bubbles:true})); }
  return 1;
})()""")
time.sleep(3)

print("=" * 78)
print("  TRES CONTADORES — o clique chega?")
print("=" * 78)

# ---------------------------------------------------------------------------
# **1. Os contadores.** *E o `showPicker` do PROTOTIPO, que e o que a instancia usa.*
# ---------------------------------------------------------------------------
print("  1. a instrumentar os tres")
print("     " + str(ev("""(function(){
  globalThis.__c1 = 0;   // captura no quadrado
  globalThis.__c2 = 0;   // bolha no quadrado
  globalThis.__c3 = 0;   // showPicker do prototipo
  globalThis.__erro = null;
  var q = document.querySelector('.cor-atual');
  var e = document.querySelector('.cor-espectro');
  if (!q || !e) return '** faltam pecas';
  q.addEventListener('click', function(){ globalThis.__c1++; }, true);
  q.addEventListener('click', function(){ globalThis.__c2++; });
  var proto = HTMLInputElement.prototype;
  if (typeof proto.showPicker === 'function') {
    if (!proto.__eraEspiao) {
      var original = proto.showPicker;
      proto.showPicker = function(){
        globalThis.__c3++;
        try { return original.apply(this, arguments); }
        catch (erro) { globalThis.__erro = erro.name; throw erro; }
      };
      proto.__eraEspiao = true;
    }
    return 'ok: tres contadores, e o prototipo instrumentado';
  }
  return 'ok: dois contadores; ** sem showPicker no prototipo';
})()""")))

# ---------------------------------------------------------------------------
# **2. O clique pelo compositor.**
# ---------------------------------------------------------------------------
pos = json.loads(ev("""(function(){
  var q = document.querySelector('.cor-atual');
  var b = q.getBoundingClientRect();
  return JSON.stringify({x: Math.round(b.x + b.width/2), y: Math.round(b.y + b.height/2)});
})()"""))
print()
print(f"  2. a clicar em ({pos['x']}, {pos['y']}) pelo compositor")
for tipo in ("mouseMoved", "mousePressed", "mouseReleased"):
    cmd("Input.dispatchMouseEvent", type=tipo, x=pos["x"], y=pos["y"], button="left",
        clickCount=1 if tipo != "mouseMoved" else 0,
        buttons=1 if tipo == "mousePressed" else 0)
    time.sleep(0.12)

time.sleep(2)

# ---------------------------------------------------------------------------
# **3. E OS TRES NUMEROS.**
# ---------------------------------------------------------------------------
print()
print("  3. E OS TRES NUMEROS:")
r = ev("""JSON.stringify({
  c1_captura: globalThis.__c1,
  c2_bolha: globalThis.__c2,
  c3_showPicker: globalThis.__c3,
  erro: globalThis.__erro
})""")
print(f"     {r}")
try:
    o = json.loads(r)
    if o["c1_captura"] == 0:
        print("     ** O CLIQUE NAO ENTROU no botao — o problema e a injecao, e nao o codigo")
    elif o["c2_bolha"] == 0:
        print("     ** O CLIQUE entrou, e o listener do app NAO correu")
    elif o["c3_showPicker"] == 0:
        print("     ** Os dois primeiros correm, e o `showPicker` NAO e chamado — defeito no MEU codigo")
    else:
        print("     ✅ O CAMINHO TODO FUNCIONA: clique -> listener -> showPicker")
except Exception:
    pass

print()
print("  --- PROVA NEGATIVA ---")
print("    - o dialogo do sistema nao e visivel ao CDP")
print("    - e o `original.apply` executa o `showPicker` de verdade: se ele")
print("      abrir o dialogo, o CDP pode perder o foco")
ws.close()
