"""
OS CONTROLES DO DISCO E DO EQUALIZADOR **FUNCIONAM**?

***Nao basta estarem la.*** *Tem de mudar o `body`, que e onde o CSS le.*

    o disco ....... `document.body.dataset.disco`     -> capa | quadrado | redondo
    o equalizador . `document.body.dataset.visualizador` -> ligado | desligado

***E o teste e: mexer no painel, e ver o `body` mudar.***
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


ESTADO = """JSON.stringify({
  dataDisco: document.body.dataset.disco,
  dataVisualizador: document.body.dataset.visualizador,
  guardadoDisco: localStorage.getItem('roquetify:disco:v1'),
  guardadoVis: localStorage.getItem('roquetify:visualizador:v1'),
  noPainel: {
    disco: document.getElementById('pref-disco') && document.getElementById('pref-disco').value,
    ligado: document.getElementById('pref-eq-ligado') && document.getElementById('pref-eq-ligado').checked,
    estilo: document.getElementById('pref-eq-estilo') && document.getElementById('pref-eq-estilo').value,
    forma: document.getElementById('pref-eq-forma') && document.getElementById('pref-eq-forma').value,
    sens: document.getElementById('pref-eq-sensibilidade') && document.getElementById('pref-eq-sensibilidade').value,
    nota: (document.getElementById('pref-disco-nota') || {}).textContent
  }
})"""


def mexer(ev, id_, valor, evento):
    return ev(f"""(function(){{
      var c = document.getElementById('{id_}');
      if (!c) return '** sem #{id_}';
      var antes = c.value;
      c.value = {json.dumps(valor)};
      c.dispatchEvent(new Event('{evento}', {{ bubbles: true }}));
      return 'antes=' + antes + ' -> agora=' + c.value;
    }})()""")


ws, cmd, ev = ligar()
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")

ev("""(function(){
  var d = document.getElementById('source-dialog');
  if (d && !d.open) d.showModal();
  return 1;
})()""")
time.sleep(3)

print("=" * 78)
print("  OS CONTROLES MUDAM O APP?")
print("=" * 78)
print()
print("  ANTES:")
print("    " + str(ev(ESTADO)))

# ---------------------------------------------------------------------------
# **1. O DISCO — os tres modos.**
# ---------------------------------------------------------------------------
print()
print("  --- 1. O DISCO ---")
for modo in ("capa", "redondo", "quadrado"):
    print(f"    mudar para `{modo}`: " + str(mexer(ev, "pref-disco", modo, "change")))
    time.sleep(1)
    d = json.loads(ev(ESTADO))
    print(f"      e o body ficou: data-disco=**{d['dataDisco']}**  guardado={d['guardadoDisco']}")

# ---------------------------------------------------------------------------
# **2. O EQUALIZADOR — ligar, e mexer no estilo.**
# ---------------------------------------------------------------------------
print()
print("  --- 2. O EQUALIZADOR ---")
print("    ligar: " + str(ev("""(function(){
  var c = document.getElementById('pref-eq-ligado');
  c.checked = true;
  c.dispatchEvent(new Event('change', { bubbles: true }));
  return 'checked=' + c.checked;
})()""")))
time.sleep(1)
d = json.loads(ev(ESTADO))
print(f"      body: data-visualizador=**{d['dataVisualizador']}**  guardado={str(d['guardadoVis'])[:60]}")

print()
print("    mudar o estilo para `normal`: " + str(mexer(ev, "pref-eq-estilo", "normal", "change")))
time.sleep(1)
print("      " + str(ev(ESTADO)))

print()
print("    e a FORMA para `onda`: " + str(mexer(ev, "pref-eq-forma", "onda", "change")))
time.sleep(1)
print("      " + str(ev(ESTADO)))
ws.close()
