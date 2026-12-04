"""O `(10)` — O INTERRUPTOR DO VISUALIZADOR NAO LIGA. Por que?

***MEDIDO em 22/10/2026, na vitrine aberta:***

    cliquei no `#vtr-visual-ligar` -> aria-pressed = ** false **   <<< NAO mudou
    e o `body` .................... data-visualizador = ** desligado **
    e o canvas `#vitrine-visualizador` .. ** 0x0, display: none **

> ***"O controlo existe, e o clique nao faz nada. *E o mesmo padrao de sempre."***

***Esta sonda: ***
    1. diz QUE elemento e o `#vtr-visual-ligar` (botao? checkbox?)
    2. ** lista TODOS os que tem `visual` no id, e o estado de cada **
    3. e diz qual deles o `data-visualizador` do body le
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

MEDIR = """(function(){
  var out = { candidatos: [], body: {
    visualizador: document.body.dataset.visualizador || '(sem)',
    disco: document.body.dataset.disco || '(sem)',
    campo: document.body.dataset.campo || '(sem)'
  } };
  // **Tudo o que tem `visual` no id ou na classe, na vitrine e fora.**
  document.querySelectorAll('[id*=visual], [class*=visual]').forEach(function(e){
    var r = e.getBoundingClientRect();
    var cs = getComputedStyle(e);
    out.candidatos.push({
      id: e.id || '',
      tag: e.tagName + (e.type ? ':' + e.type : ''),
      rect: Math.round(r.width) + 'x' + Math.round(r.height),
      visivel: r.width > 2 && r.height > 2,
      display: cs.display,
      checked: e.type === 'checkbox' || e.type === 'radio' ? e.checked : '(nao)',
      pressed: e.getAttribute('aria-pressed') || '(sem)',
      valor: e.value !== undefined ? String(e.value).slice(0, 12) : '(sem)',
      texto: (e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 30)
    });
  });
  return JSON.stringify(out, null, 1);
})()"""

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

ev("(function(){ if (document.getElementById('vitrine').hidden) "
   "document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)

print("=" * 100)
print("  (10) O INTERRUPTOR DO VISUALIZADOR")
print("=" * 100)
d = ev(MEDIR)
try:
    o = json.loads(d)
    print(f"\n  o `body`: {o['body']}")
    print(f"\n  --- E OS CANDIDATOS ({len(o['candidatos'])}) ---")
    print(f"  {'id':26} {'tag':16} {'rect':10} {'vis':6} {'checked':8} {'pressed':8} valor")
    print("  " + "-" * 96)
    for c in o["candidatos"]:
        print(f"  {c['id'][:26]:26} {c['tag']:16} {c['rect']:10} {str(c['visivel']):6} "
              f"{str(c['checked']):8} {str(c['pressed']):8} {c['valor']}")
except Exception as e:
    print("  ** " + str(e)[:120])
    print(str(d)[:1400])

print()
print("  --- E quem escuta o `vtr-visual-ligar`? ---")
print("     " + str(ev("""(function(){
  // **O `getEventListeners` nao existe aqui; procuro no codigo carregado.**
  return JSON.stringify({
    existe: !!document.getElementById('vtr-visual-ligar'),
    tag: (document.getElementById('vtr-visual-ligar') || {}).tagName,
    tipo: (document.getElementById('vtr-visual-ligar') || {}).type,
    checked: (document.getElementById('vtr-visual-ligar') || {}).checked,
    desabilitado: (document.getElementById('vtr-visual-ligar') || {}).disabled
  });
})()""")))

print()
print("  --- PROVA NEGATIVA ---")
print("    - nao inspecionei os listeners (o `getEventListeners` precisa do console)")
print("    - e a musica pode nao estar a tocar: sem som o anel pode nao desenhar")
ws.close()
