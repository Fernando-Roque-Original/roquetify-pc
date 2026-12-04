"""O `#2432` — *quem e' o icone `Ouvir` que ainda tem `viewBox 0 0 16 16`.*

=============================================================================
E O `#2430`/`#2431` — *o play esta corrigido, *e as `12` nao sao ele*
=============================================================================
    ** o `path` do play ** ... *so' em `2` sitios (`index.html:L543`, *`L969`)
        *— *e os dois tem `viewBox="2.5 0.512 13.29 14.976"`*
    ** o DOM vivo ** ....... *`2` svg com esse `path`, *os dois corrigidos*

***E a medida continua a dar `12` tortos com `viewBox ** 0 0 16 16 **`*** *— *
*logo **outro** icone, *parecido, *com a **mesma** tinta (`3,1.01,12.29,13.98`).*

> ### ***"E o `#2432`: *e' a `#243` outra vez — *dois icones **diferentes** com a
> ### mesma tinta *— *e eu assumi que eram o mesmo."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
***Pergunta ao DOM vivo: *para **cada** `<svg>` torto, *qual e' o `d` do `path`
e **quem** e' o pai*** *— *para eu o achar no ficheiro **pelo `d`**, *nao pelo
nome do botao.
"""
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "backups", "os-prints")

print("=" * 100, flush=True)
print("  O `#2432` — *o `d` de cada icone torto*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
ws = create_connection(aba["webSocketDebuggerUrl"], timeout=60,
                       max_size=64 * 1024 * 1024, suppress_origin=True)
n = {"i": 0}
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


def cmd(metodo, **params):
    n["i"] += 1
    i = n["i"]
    ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
    limite = time.time() + 60
    while time.time() < limite:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(expressao):
    r = cmd("Runtime.evaluate", expression=expressao, returnByValue=True, userGesture=True)
    res = r.get("result", {})
    if res.get("exceptionDetails"):
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:250]
    return (res.get("result", {}) or {}).get("value")


cmd("Runtime.enable")
time.sleep(1.5)

dados = ev("""(function(){
  var out = [];
  Array.prototype.forEach.call(document.querySelectorAll('svg'), function(s){
    var r = s.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var vb = (s.getAttribute('viewBox') || '').trim().split(/[\\s,]+/).map(Number);
    if (vb.length !== 4 || vb.some(isNaN)) return;
    var bb = null;
    try { bb = s.getBBox(); } catch (e) { return; }
    if (!bb || !bb.width || !bb.height) return;
    var cx = (bb.x + bb.width/2) - (vb[0] + vb[2]/2);
    var cy = (bb.y + bb.height/2) - (vb[1] + vb[3]/2);
    if (Math.abs(cx) <= 0.25 && Math.abs(cy) <= 0.25) return;
    var p = s.querySelector('path, rect, circle, polygon, line, polyline');
    var pai = s.closest('button, a, [role="button"]');
    var rot = '';
    if (pai) {
      var clone = pai.cloneNode(true);
      Array.prototype.forEach.call(clone.querySelectorAll('svg'), function(x){ x.remove(); });
      rot = (pai.getAttribute('aria-label') || pai.getAttribute('title')
             || (clone.textContent || '').replace(/\\s+/g,' ').trim()).slice(0, 22);
    }
    out.push({
      rotulo: rot || '(solto)',
      viewBox: s.getAttribute('viewBox'),
      css: getComputedStyle(s).width,
      tinta: [+bb.x.toFixed(2), +bb.y.toFixed(2), +bb.width.toFixed(2), +bb.height.toFixed(2)],
      desvio: [+cx.toFixed(2), +cy.toFixed(2)],
      d: (p ? (p.getAttribute('d') || p.tagName) : '(nada)').slice(0, 70),
      svgClasse: String(s.getAttribute('class') || ''),
      paiClasse: pai ? String(pai.className || '').slice(0, 40) : '(sem pai)',
      paiId: pai ? (pai.id || '') : ''
    });
  });
  return JSON.stringify(out);
})()""")

try:
    lista = json.loads(dados)
except Exception as e:
    print("  ** nao consegui ler: " + str(e)[:70] + " **", flush=True)
    print("  " + str(dados)[:250], flush=True)
    ws.close()
    raise SystemExit(1)

print(f"\n  === os ** {len(lista)} ** tortos, *com o `d` e o pai* ===\n", flush=True)
vistos = {}
for x in lista:
    chave = x["d"][:34]
    vistos.setdefault(chave, []).append(x)

for d, itens in vistos.items():
    x = itens[0]
    print(f"  ** {len(itens)}x **  rotulo «{x['rotulo']}»  viewBox `{x['viewBox']}`  css {x['css']}", flush=True)
    print(f"        tinta {x['tinta']}   desvio {x['desvio']}", flush=True)
    print(f"        pai  `{x['paiClasse']}`  id `{x['paiId']}`", flush=True)
    print(f"        d    `{x['d']}`", flush=True)
    print(flush=True)

with open(os.path.join(SAIDA, "tortos-com-d.json"), "w", encoding="utf-8") as f:
    json.dump(lista, f, ensure_ascii=False, indent=1)
print(f"  guardado em `backups/os-prints/tortos-com-d.json`", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO altera nada ***", flush=True)
print("    - e agrupa por **`d`** *— *logo dois icones diferentes com a mesma tinta aparecem **separados**", flush=True)

ws.close()
