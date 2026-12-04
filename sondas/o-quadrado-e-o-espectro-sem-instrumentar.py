"""
O QUADRADO E O ESPECTRO — a medicao SEM instrumentar nada.

***A sonda anterior instrumentava o `showPicker`, e media o proprio instrumento.***

> ***"Substituir a funcao que se quer medir e medir o substituto."***

***Esta versao mede o que o `showPicker` PRODUZ:*** *o foco, e o estado do input.*
*E mede tambem o que o `qol-ui.mjs` de facto ligou, com o `getEventListeners`.*
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

MEDIR = """
(function(){
  var out = [];
  var q = document.querySelector('.cor-atual');
  var e = document.querySelector('.cor-espectro');
  var campo = document.getElementById('appearance-custom-accent');

  out.push('  o quadrado: <' + (q ? q.tagName.toLowerCase() : '**') + '>');
  out.push('  o espectro: <' + (e ? e.tagName.toLowerCase() + ' type=' + e.type : '** NAO EXISTE') + '>');
  out.push('');

  // **1. O QUE O `qol-ui` LIGOU** - *o CDP tem o `getEventListeners` no
  // *`Runtime.evaluate`, e ele ve os listeners de verdade.*
  if (typeof getEventListeners === 'function' && q) {
    var ls = getEventListeners(q);
    var nomes = Object.keys(ls);
    out.push('  os listeners do quadrado: ' + (nomes.length ? nomes.join(', ') : '** NENHUM'));
    nomes.forEach(function(n){
      ls[n].forEach(function(l, i){
        var src = String(l.listener).slice(0, 150).replace(/\\s+/g, ' ');
        out.push('    ' + n + '[' + i + ']: ' + src);
      });
    });
  } else {
    out.push('  (o `getEventListeners` nao esta disponivel neste contexto)');
  }
  out.push('');

  // **2. E O FATO: clicar, e ver onde o foco vai.**
  // *O `showPicker` abre um dialogo do SISTEMA — e o dialogo rouba o foco.*
  // *Se ele abrir, o CDP perde o `document.hasFocus()` por instantes.*
  out.push('  antes do clique: activeElement=' +
           (document.activeElement ? document.activeElement.tagName + (document.activeElement.id ? '#' + document.activeElement.id : '') : '-'));
  q.click();
  out.push('  depois do clique: activeElement=' +
           (document.activeElement ? document.activeElement.tagName + (document.activeElement.id ? '#' + document.activeElement.id : '') : '-'));
  out.push('  e o espectro tem o foco? ' + (document.activeElement === e));
  out.push('  e o value do espectro: ' + (e ? e.value : '-'));
  out.push('');

  // **3. E O TESTE DECISIVO: chamar o `showPicker` a mao, e ver se LANCA.**
  // *Se ele lancar, a mensagem diz por que — e e isso que eu preciso de saber.*
  if (e) {
    try {
      e.showPicker();
      out.push('  3. o `showPicker()` a mao: ** NAO LANCOU ** (abriu, ou vai abrir)');
    } catch (erro) {
      out.push('  3. o `showPicker()` a mao LANCOU: ' + erro.name + ' — ' + erro.message);
    }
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
    while time.time() - t0 < 70:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True,
            includeCommandLineAPI=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        return "** " + str((e.get("exception") or {}).get("description", ""))[:220]
    return (res.get("result") or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
cmd("Page.reload", ignoreCache=True)
time.sleep(12)

ev("""(function(){
  var d = document.getElementById('source-dialog');
  if (d && !d.open) d.showModal();
  var s = document.getElementById('appearance-accent');
  if (s) { s.value = 'custom'; s.dispatchEvent(new Event('change', {bubbles:true})); }
  return 1;
})()""")
time.sleep(3)

print("=" * 78)
print("  O QUADRADO E O ESPECTRO — sem instrumentar nada")
print("=" * 78)
print(str(ev(MEDIR)))
ws.close()
