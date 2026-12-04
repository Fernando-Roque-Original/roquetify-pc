"""
QUEM MANDA NO `grid-column` DA BOLA — perguntado a propria pagina.

***A correccao certa nao mudou nada*** *(o `.appearance-controls > button` esta no
*ficheiro, o `?v=` subiu, e a bola continua `220x220`).*

> ***"Quando a correccao certa nao muda nada, e porque OUTRA regra esta a ganhar —
> ***e a pagina sabe qual: o `getMatchedCSSRules` nao existe mais, mas o
> ***`CSSStyleSheet.cssRules` diz tudo."***
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

JS = """
(function(){
  var out = [];
  var c = document.getElementById('appearance-custom-swatches');
  if (!c) return '** sem contentor';
  var b = c.querySelector('.cor-amostra');
  if (!b) return '** sem bola';

  // **1. as classes e o id da bola**
  out.push('  a bola: <' + b.tagName.toLowerCase() + ' class="' + b.className + '">');
  out.push('');

  // **2. TODAS as regras de todas as folhas que a atingem**
  out.push('  as regras que falam de `grid-column` e que ATINGEM a bola:');
  var achadas = 0;
  for (var i = 0; i < document.styleSheets.length; i++) {
    var folha = document.styleSheets[i];
    var nome = folha.href ? folha.href.split('/').pop() : '(inline)';
    var regras;
    try { regras = folha.cssRules; } catch (e) { out.push('    [' + nome + '] ** bloqueada'); continue; }
    for (var j = 0; j < regras.length; j++) {
      var r = regras[j];
      if (!r.selectorText) continue;
      var corpo = r.style && r.style.cssText || '';
      if (corpo.indexOf('grid-column') < 0 && corpo.indexOf('grid-row') < 0
          && corpo.indexOf('aspect-ratio') < 0 && corpo.indexOf('width') < 0) continue;
      var casa = false;
      try { casa = b.matches(r.selectorText); } catch (e) { casa = false; }
      if (!casa) continue;
      achadas++;
      out.push('    [' + nome + ']  ' + r.selectorText);
      out.push('        ' + corpo.slice(0, 120));
    }
  }
  out.push('    ** ' + achadas + ' regras **');
  out.push('');

  // **3. e o estilo COMPUTADO, para ver quem ganhou**
  var cs = getComputedStyle(b);
  out.push('  o que a pagina calculou:');
  out.push('    width=' + cs.width + '  height=' + cs.height);
  out.push('    grid-column=' + cs.gridColumn + '  grid-row=' + cs.gridRow);
  out.push('    aspect-ratio=' + cs.aspectRatio + '  display=' + cs.display);
  out.push('');
  // **4. e a ESPECIFICIDADE dos candidatos**
  out.push('  as especificidades:');
  out.push('    `.appearance-controls > button` ... (0,1,1)');
  out.push('    `.cor-amostra` ................... (0,1,0)');
  out.push('    `.appearance-controls button` .... (0,1,1)');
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


cmd("Runtime.enable")
cmd("Page.enable")
cmd("Page.reload", ignoreCache=True)
time.sleep(11)

# **abre o painel e escolhe o personalizado**
cmd("Runtime.evaluate", expression="""(function(){
  var d = document.getElementById('source-dialog');
  if (d && !d.open) d.showModal();
  var s = document.getElementById('appearance-accent');
  if (s) { s.value = 'custom'; s.dispatchEvent(new Event('change', {bubbles:true})); }
  return 1;
})()""", returnByValue=True, userGesture=True)
time.sleep(3)

r = cmd("Runtime.evaluate", expression=JS, returnByValue=True, userGesture=True)
res = r.get("result") or {}
if res.get("exceptionDetails"):
    print("  ** " + str((res["exceptionDetails"].get("exception") or {}).get("description", ""))[:250])
else:
    print((res.get("result") or {}).get("value"))
ws.close()
