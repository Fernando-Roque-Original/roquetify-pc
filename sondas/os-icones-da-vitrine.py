"""OS ICONES DA BARRA DA VITRINE — e a perninha quebrada.

***As palavras do operador:***
    "com quebrado eu quis dizer o seguinte ao dar um zoom podemos ver ali a perninha quebrada"

***E o print dele circula o `⤨` (embaralhar), o PRIMEIRO botao da barra da vitrine,
com a perna de baixo CORTADA.***

> ***"Nao e o desenho: e o `viewBox` — *o icone e maior do que a caixa que o mostra,
> e a perna cai fora."***

***Esta sonda mede, para CADA icone da barra da vitrine:***
    - o `viewBox` do `<svg>`
    - a largura/altura do `<svg>` e do `<button>`
    - e se o desenho cabe: comparo o `viewBox` com o `getBBox` do `path`

> ***"Um `viewBox` que nao cobre o desenho corta-o. *E o `getBBox` diz o tamanho real."***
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

MEDIR = """(function(){
  var out = [];
  var barra = document.querySelector('.vitrine-transporte, .vtr-transporte, #vtr-transporte');
  if (!barra) {
    // **Segunda via: a barra onde vive o `#vtr-shuffle`.**
    var s = document.getElementById('vtr-shuffle');
    barra = s ? s.parentElement : null;
  }
  if (!barra) return '    ** nao achei a barra da vitrine';

  var rb = barra.getBoundingClientRect();
  out.push('    a barra: ' + Math.round(rb.width) + 'x' + Math.round(rb.height) +
           '  id=' + (barra.id || '(sem)'));

  var botoes = barra.querySelectorAll('button');
  out.push('    ' + 'botao'.padEnd(18) + 'svg      viewBox            getBBox                corte?');
  out.push('    ' + '-'.repeat(92));
  for (var i = 0; i < botoes.length; i++) {
    var b = botoes[i];
    var svg = b.querySelector('svg');
    if (!svg) { out.push('    ' + (b.id || '?').padEnd(18) + '** sem svg'); continue; }
    var rs = svg.getBoundingClientRect();
    var vb = svg.getAttribute('viewBox') || '(sem)';
    // **E o desenho REAL, em unidades do viewBox.**
    var bb = null;
    try { bb = svg.getBBox(); } catch (e) { bb = null; }
    var corte = '?';
    if (bb && vb !== '(sem)') {
      var p = vb.split(/[ ,]+/).map(Number);
      // **O `viewBox` = x y largura altura.**
      corte = (bb.x < p[0] - 0.5 || bb.y < p[1] - 0.5 ||
               bb.x + bb.width > p[0] + p[2] + 0.5 ||
               bb.y + bb.height > p[1] + p[3] + 0.5)
              ? '** SIM, CORTA' : 'cabe';
    }
    out.push('    ' + (b.id || '(sem id)').padEnd(18) +
             (Math.round(rs.width) + 'x' + Math.round(rs.height)).padEnd(9) +
             vb.padEnd(19) +
             (bb ? (Math.round(bb.x) + ',' + Math.round(bb.y) + ' ' +
                    Math.round(bb.width) + 'x' + Math.round(bb.height)).padEnd(23) : '(sem bbox)'.padEnd(23)) +
             corte);
  }
  return out.join(String.fromCharCode(10));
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
        return "** " + str((e.get("exception") or {}).get("description", ""))[:220]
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
time.sleep(14)

# **E ABRIR A VITRINE, que e onde a barra vive.**
ev("(function(){ var b = document.getElementById('vitrine-toggle'); if (b) b.click(); return 1; })()")
time.sleep(3)
print("  a vitrine esta aberta? " + str(ev("!document.getElementById('vitrine').hidden")))

print()
print("=" * 96)
print("  OS ICONES DA BARRA DA VITRINE — e a perninha quebrada")
print("=" * 96)
print(str(ev(MEDIR)))

print()
print("  --- PROVA NEGATIVA ---")
print("    - so a barra da vitrine: os icones do dock nao entraram nisto")
print("    - e o `getBBox` em `0x0` nao diz nada se o elemento estiver escondido")
ws.close()
