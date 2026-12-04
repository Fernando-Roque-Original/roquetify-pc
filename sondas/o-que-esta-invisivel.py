"""O QUE ESTA EM BRANCO NO TEMA CLARO — todos os elementos cuja cor se confunde com o fundo."""
import json
import threading
import time
import urllib.request

from websocket import create_connection

LEITURA = """
(function(){
  function lum(c){
    var m = String(c).match(/[\\d.]+/g);
    if (!m || m.length < 3) return null;
    var f = [+m[0]/255, +m[1]/255, +m[2]/255].map(function(v){
      return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4);
    });
    return 0.2126*f[0] + 0.7152*f[1] + 0.0722*f[2];
  }
  function fundoDe(el){
    var e = el;
    while (e && e !== document.documentElement) {
      var c = getComputedStyle(e).backgroundColor;
      if (c && c !== 'rgba(0, 0, 0, 0)') {
        var m = String(c).match(/[\\d.]+/g);
        if (m && (m.length < 4 || parseFloat(m[3]) > 0.85)) return c;
      }
      e = e.parentElement;
    }
    return getComputedStyle(document.body).backgroundColor;
  }
  function razao(a, b){
    var la = lum(a), lb = lum(b);
    if (la === null || lb === null) return null;
    return (Math.max(la,lb)+0.05) / (Math.min(la,lb)+0.05);
  }

  var out = [];
  var alvos = [];
  // **a navegacao lateral** - *e o que o print mostrou em branco.*
  document.querySelectorAll('.primary-nav a, .primary-nav button, .sidebar-library-heading a').forEach(function(a){
    alvos.push(['nav', a]);
  });
  // **e os icones de todos os botoes visiveis**
  document.querySelectorAll('button, a').forEach(function(b){
    if (!b.querySelector('svg')) return;
    var r = b.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    alvos.push(['icone', b]);
  });

  alvos.forEach(function(par){
    var tipo = par[0], el = par[1];
    var cs = getComputedStyle(el);
    var svg = el.querySelector('svg');
    var cor = js = null;
    if (svg) {
      var csvg = getComputedStyle(svg);
      cor = (csvg.fill && csvg.fill !== 'none') ? csvg.fill : csvg.stroke;
      if (!cor || cor === 'none') cor = cs.color;
    } else {
      cor = cs.color;
    }
    var fnd = fundoDe(el);
    var r = razao(cor, fnd);
    if (r !== null && r < 3) {
      out.push('  ** ' + tipo.padEnd(6) + ' ' + (el.id || el.className || el.tagName).toString().slice(0,34).padEnd(36) +
        ' cor=' + cor.slice(0,24).padEnd(26) + ' fundo=' + fnd.slice(0,24).padEnd(26) +
        ' **' + r.toFixed(2) + ':1**');
    }
  });
  if (!out.length) return '  (nenhum elemento abaixo de 3:1)';
  return '  ' + out.length + ' elementos abaixo de 3:1:' + String.fromCharCode(10) + out.join(String.fromCharCode(10));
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
        d = (e.get("exception") or {}).get("description") or e.get("text") or "?"
        return "** ERRO: " + str(d)[:200]
    return (res.get("result") or {}).get("value")


cmd("Runtime.enable")

print("=" * 78)
print("  O QUE ESTA INVISIVEL NO TEMA CLARO (`hazy`)")
print("=" * 78)
print(ev(LEITURA))

print()
print("  --- e no tema ESCURO, para comparar ---")
ev("""(function(){
  localStorage.setItem('roquetify:appearance:v1',
    JSON.stringify({theme:'dark', accent:'green', density:'comfortable'}));
  return 1;
})()""")
cmd("Page.reload", ignoreCache=True)
time.sleep(10)
print(ev(LEITURA))
ws.close()
