"""O NAVEGADOR NAO VE AS MINHAS REGRAS — e o `cssRules` diz por que.

***MEDIDO em 22/10/2026:***

    NO DISCO ...... `50px minmax` 1x, `appearance: none` 4x
    NO SERVIDOR ... 315964 bytes, os dois presentes
    E O SELECTOR .. `body:not(.is-mini-player) #player-progress` casa ** 1 ** elemento

    ** e as regras que o browser ve: `[]` **     <<< ** VAZIO **

> ***"Ficheiro certo, servidor certo, selector certo, e zero regras no browser."***

***Esta sonda le o `cssRules` INTEIRO do styles.css — e diz-me:***
    1. quantas regras ele tem, no total
    2. ** em que indice estao as minhas** (e se estao)
    3. e o que o `cssText` delas diz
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
        return "** " + str((e.get("exception") or {}).get("description", ""))[:260]
    return (res.get("result") or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
cmd("Page.reload", ignoreCache=True)
time.sleep(15)

print("=" * 88)
print("  O NAVEGADOR NAO VE AS MINHAS REGRAS — por que?")
print("=" * 88)

print("\n  1. o `styles.css`: quantas regras, e o indice das minhas")
print("     " + str(ev("""(function(){
  var out = { folhas: [] };
  for (var i = 0; i < document.styleSheets.length; i++) {
    var ss = document.styleSheets[i];
    var f = { href: String(ss.href || '(inline)').split('/').slice(-1)[0],
              total: 0, minhas: [], erro: null };
    try {
      var regras = ss.cssRules;
      f.total = regras.length;
      for (var j = 0; j < regras.length; j++) {
        var txt = regras[j].selectorText || '';
        var css = String(regras[j].cssText || '');
        if (css.indexOf('50px minmax') >= 0 || css.indexOf('slider-runnable-track') >= 0 ||
            css.indexOf('player-add-playlist') >= 0) {
          f.minhas.push(j + ': ' + (txt || css.slice(0, 50)));
        }
      }
    } catch (e) { f.erro = String(e).slice(0, 90); }
    out.folhas.push(f);
  }
  return JSON.stringify(out, null, 1);
})()""")))

print("\n  2. e se a folha TEM as regras mas o `getComputedStyle` nao as usa,")
print("     entao ha uma regra DEPOIS delas. Qual e a ultima a tocar o `#player-progress`?")
print("     " + str(ev("""(function(){
  var alvo = document.getElementById('player-progress');
  // **Lista TODAS as regras que casam com ele, na ordem, com o indice.**
  var out = [];
  for (var i = 0; i < document.styleSheets.length; i++) {
    var ss = document.styleSheets[i];
    var regras;
    try { regras = ss.cssRules; } catch (e) { continue; }
    for (var j = 0; j < regras.length; j++) {
      var r = regras[j];
      if (!r.selectorText) continue;
      try {
        if (alvo.matches(r.selectorText)) {
          out.push({ folha: String(ss.href||'').split('/').slice(-1)[0], idx: j,
                     sel: r.selectorText.slice(0, 70),
                     css: String(r.style.cssText).slice(0, 80) });
        }
      } catch (e) {}
    }
  }
  return JSON.stringify(out, null, 1);
})()""")))

print("\n  3. e o `.timeline` — quais regras casam com ele?")
print("     " + str(ev("""(function(){
  var alvo = document.querySelector('.timeline');
  var out = [];
  for (var i = 0; i < document.styleSheets.length; i++) {
    var ss = document.styleSheets[i];
    var regras;
    try { regras = ss.cssRules; } catch (e) { continue; }
    for (var j = 0; j < regras.length; j++) {
      var r = regras[j];
      if (!r.selectorText) continue;
      try {
        if (alvo.matches(r.selectorText) && String(r.style.cssText).indexOf('grid-template') >= 0) {
          out.push(String(ss.href||'').split('/').slice(-1)[0] + ' idx=' + j + '  ' +
                   r.selectorText.slice(0, 60) + '  {' +
                   String(r.style.cssText).slice(0, 60) + '}');
        }
      } catch (e) {}
    }
  }
  return JSON.stringify(out, null, 1);
})()""")))

print("\n  --- PROVA NEGATIVA ---")
print("    - nao usei o painel do DevTools")
print("    - e nao testei noutra resolucao")
ws.close()
