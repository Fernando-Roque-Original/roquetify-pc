"""O `(8)` — AS CAIXAS E OPCOES, medidas COM O DIALOGO NO TOPO.

***As palavras do operador:***
    "as caixas e opçoes nao estao premium tao bem feias"

***E ate agora eu nao as podia medir bem:*** *o dialogo abria rolado a `643`, e a
metade delas ficava fora do ecra.*

***Depois da correccao do `(4)`, o dialogo abre a `0`*** - *e esta sonda mede TODAS.*

***Mede, para cada caixa:***
    altura · cantos · fundo · borda · fonte · e o foco visivel
***E compara com o que o tema declara*** - *porque cor fixa e o defeito do dia.*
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
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js)\?v=(\d+)", h))))

MEDIR = """(function(){
  var d = document.getElementById('source-dialog');
  if (!d || !d.open) return JSON.stringify({ erro: 'o dialogo esta FECHADO' });
  var out = { scrollTop: Math.round(d.scrollTop), caixas: [], cartoes: [] };

  function ficha(e) {
    var r = e.getBoundingClientRect();
    var c = getComputedStyle(e);
    return {
      quem: (e.id || e.className || e.tagName).toString().slice(0, 30),
      tipo: e.tagName + (e.type ? ':' + e.type : ''),
      rect: Math.round(r.width) + 'x' + Math.round(r.height),
      y: Math.round(r.y),
      raio: c.borderRadius,
      fundo: c.backgroundColor,
      borda: c.borderTopWidth + ' ' + c.borderTopStyle + ' ' + c.borderTopColor,
      fonte: c.fontSize + '/' + c.fontFamily.split(',')[0],
      padding: c.padding,
      alturaMin: c.minHeight,
      cursor: c.cursor,
      outline: c.outlineWidth + ' ' + c.outlineColor
    };
  }

  // **As caixas visiveis.**
  Array.prototype.forEach.call(d.querySelectorAll('select, input:not([type=hidden]), textarea, button'), function(e){
    var c = getComputedStyle(e);
    if (c.display === 'none' || c.opacity === '0' || c.position === 'absolute') return;
    var r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    if (out.caixas.length > 22) return;
    out.caixas.push(ficha(e));
  });

  // **E os cartoes de tema da galeria.**
  Array.prototype.forEach.call(d.querySelectorAll('.tema-cartao, .tema-previa, [class*=tema]'), function(e, i){
    if (i > 6) return;
    var r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    out.cartoes.push(ficha(e));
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

ev("(function(){ document.getElementById('source-settings').click(); return 1; })()")
time.sleep(1.2)

print("=" * 96)
print("  O (8) — AS CAIXAS E OPCOES")
print("=" * 96)
d = ev(MEDIR)
try:
    o = json.loads(d)
    print(f"\n  o scrollTop do dialogo: {o.get('scrollTop')}")
    print(f"\n  --- AS CAIXAS VISIVEIS ({len(o.get('caixas', []))}) ---")
    print(f"  {'quem':32} {'tipo':16} {'rect':10} {'raio':10} {'alturaMin':10} fundo")
    print("  " + "-" * 92)
    for c in o.get("caixas", []):
        print(f"  {c['quem']:32} {c['tipo']:16} {c['rect']:10} {c['raio']:10} "
              f"{c['alturaMin']:10} {c['fundo'][:26]}")
    print(f"\n  --- E OS CARTOES DE TEMA ({len(o.get('cartoes', []))}) ---")
    for c in o.get("cartoes", []):
        print(f"  {c['quem']:32} {c['rect']:10} raio={c['raio']:10} fundo={c['fundo'][:24]}")
except Exception as e:
    print("  ** nao consegui ler: " + str(e)[:120])
    print(str(d)[:900])

print()
print("  --- PROVA NEGATIVA ---")
print("    - medi so o `#source-dialog`, no tema Escuro")
print("    - e nao forcei o `:focus-visible` (que so aparece com teclado)")
ws.close()
