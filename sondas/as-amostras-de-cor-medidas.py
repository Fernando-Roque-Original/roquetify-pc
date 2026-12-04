"""
AS AMOSTRAS DE COR — medidas com o grupo ABERTO, e o dialogo das Preferencias ABERTO.

***O erro da sonda anterior:*** *ela fez `g.hidden = false` por JavaScript, e o
proprio app volta a esconder o grupo no `change` do seletor — *e mediu `0x0`.*

> ***"Forcar o estado por JavaScript mede o meu estado, e nao o do app."***

***Esta versao abre as Preferencias como um utilizador abre: clicando.***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

ABRIR = """
(function(){
  // **1. abre o dialogo das Preferencias, como o utilizador**
  var d = document.getElementById('source-dialog');
  if (d && !d.open) d.showModal ? d.showModal() : (d.open = true);
  var btn = document.getElementById('source-settings');
  if (btn) btn.click();
  return 'dialogo: ' + (d ? (d.open ? 'aberto' : 'fechado') : '** sem dialogo');
})()
"""

MEDIR = """
(function(){
  var out = [];
  var sel = document.getElementById('appearance-accent');
  out.push('  o seletor do destaque: value=' + (sel ? sel.value : '** ausente') +
           '  disabled=' + (sel ? sel.disabled : '-'));
  if (sel) {
    out.push('    as opcoes: ' + [].slice.call(sel.options).map(function(o){return o.value;}).join(', '));
  }
  var g = document.getElementById('appearance-custom-group');
  if (g) {
    var cg = getComputedStyle(g);
    var rg = g.getBoundingClientRect();
    out.push('  o grupo personalizado: display=' + cg.display + '  rect=' +
             Math.round(rg.width) + 'x' + Math.round(rg.height) +
             '  hidden=' + g.hidden);
  } else {
    out.push('  ** sem #appearance-custom-group');
  }
  var c = document.getElementById('appearance-custom-swatches');
  if (c) {
    var cc = getComputedStyle(c);
    var rc = c.getBoundingClientRect();
    out.push('  as amostras: display=' + cc.display + '  columns=' + cc.gridTemplateColumns);
    out.push('    rect=' + Math.round(rc.width) + 'x' + Math.round(rc.height));
    var bolas = c.querySelectorAll('.cor-amostra');
    out.push('    ' + bolas.length + ' bolas');
    if (bolas.length) {
      var rb = bolas[0].getBoundingClientRect();
      out.push('    a primeira: ' + Math.round(rb.width) + 'x' + Math.round(rb.height) +
               '   background=' + getComputedStyle(bolas[0]).backgroundColor);
    }
  }
  var i = document.getElementById('appearance-custom-accent');
  if (i) {
    var ri = i.getBoundingClientRect();
    out.push('  o campo: type=' + i.type + '  ' + Math.round(ri.width) + 'x' + Math.round(ri.height) +
             '  value=' + i.value);
  }
  // **e a altura TOTAL do painel, que era a queixa ("a rolagem")**
  var p = d2 = document.getElementById('source-dialog');
  if (p) {
    var corpo = p.querySelector('.appearance-controls') || p;
    out.push('  a altura do painel: scroll=' + corpo.scrollHeight + '  client=' + corpo.clientHeight);
  }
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
        return "** " + str((e.get("exception") or {}).get("description", ""))[:200]
    return (res.get("result") or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")

print("=== 1. a abrir as Preferencias como o utilizador ===")
print("  " + str(ev(ABRIR)))
time.sleep(3)

print()
print("=== 2. e a escolher o destaque personalizado ===")
print("  " + str(ev("""(function(){
  var s = document.getElementById('appearance-accent');
  if (!s) return '** sem seletor';
  s.value = 'custom';
  s.dispatchEvent(new Event('change', { bubbles: true }));
  return 'value -> ' + s.value;
})()""")))
time.sleep(2)

print()
print("=== 3. O QUE SE VE ===")
print(str(ev(MEDIR)))
ws.close()
