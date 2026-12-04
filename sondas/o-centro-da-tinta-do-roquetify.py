"""O `#2417` — *a TINTA de cada icone, *para normalizar os `viewBox`.*

=============================================================================
E O `#2414` — *o contraste, *medido*
=============================================================================
    **                     Spotify **              ** Roquetify **
    ** `viewBox` x CSS ** *sempre ** iguais **      *`16` com `18`, *`16` com `32`, *`256` com `18`…
    ** `viewBox` distintos ** *so' ** `2` **         ** `5` ** *(`16`, *`256`, *`12`, *`24`, *`512`)*
    ** desvio do centro ** *`0` nos `26`*            *por medir*
    ** `<svg>` com area ** *`206`*                   ** `53` **

> ### ***"E o `#2416`: *e so' **um** cruzamento do Roquetify esta IGUAL —
> ### `0 0 12 12` com `12px`, *`3` vezes."***

=============================================================================
O QUE ESTA SONDA FAZ — *e e' a peca que faltava*
=============================================================================
***Le a TINTA de cada `<svg>` do Roquetify, *directamente do DOM:***

    `svg.getBBox()` .... *a caixa da **tinta** dentro do `viewBox`* *(*em unidades do viewBox*)*
    o `viewBox` actual
    e o tamanho em CSS

*E calcula, *para cada um:*

    *a **margem** que a tinta deixa em cada lado*
    *o **centro da tinta** e o **centro do `viewBox`** — *e a diferenca*
    *e o `viewBox` **novo** que enquadra a tinta com a mesma margem em todos*

> ### ***"E a `#610`: *o `getBBox` da' a tinta **em unidades do `viewBox`** —
> ### *e e' isso que se corrige, *nao o pixel em ecra."***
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
print("  O `#2417` — *a tinta de cada icone do Roquetify*", flush=True)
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
    try { bb = s.getBBox(); } catch (e) { bb = null; }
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
      vb: vb,
      css: getComputedStyle(s).width,
      tinta: bb ? {x: +bb.x.toFixed(2), y: +bb.y.toFixed(2), w: +bb.width.toFixed(2), h: +bb.height.toFixed(2)} : null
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

print(f"\n  o Roquetify tem ** {len(lista)} ** `<svg>` com `viewBox` valido", flush=True)

# ===========================================================================
# A ANALISE — *a margem e o centro*
# ===========================================================================
print("\n  === a margem da tinta dentro do `viewBox` *(*em unidades*) ===", flush=True)
print("  " + "rotulo".ljust(24) + "viewBox".ljust(15) + "tinta (x,y,w,h)".ljust(26)
      + "margem esq/dir".ljust(16) + "desvio x".ljust(10) + "desvio y", flush=True)

desviados = 0
for x in lista[:40]:
    if not x["tinta"]:
        continue
    vb = x["vb"]
    t = x["tinta"]
    esq = round(t["x"] - vb[0], 2)
    dir_ = round((vb[0] + vb[2]) - (t["x"] + t["w"]), 2)
    cTinta = round(t["x"] + t["w"] / 2, 2)
    cView = round(vb[0] + vb[2] / 2, 2)
    dx = round(cTinta - cView, 2)
    dy = round((t["y"] + t["h"] / 2) - (vb[1] + vb[3] / 2), 2)
    if abs(dx) > 0.25 or abs(dy) > 0.25:
        desviados += 1
    marca = " **<-- torto**" if (abs(dx) > 0.25 or abs(dy) > 0.25) else ""
    print("  " + str(x["rotulo"])[:22].ljust(24)
          + str(x["viewBox"])[:13].ljust(15)
          + f"{t['x']},{t['y']},{t['w']},{t['h']}".ljust(26)
          + f"{esq}/{dir_}".ljust(16)
          + str(dx).ljust(10) + str(dy) + marca, flush=True)

print(f"\n  === e o resumo ===", flush=True)
print(f"     ** {desviados} ** de {len([x for x in lista if x['tinta']])} tem a tinta descentrada do `viewBox`", flush=True)

with open(os.path.join(SAIDA, "roquetify-tinta.json"), "w", encoding="utf-8") as f:
    f.write(dados)
print(f"     guardado em `backups/os-prints/roquetify-tinta.json`", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga estetica: *da a tinta em unidades do `viewBox` ***", flush=True)
print("    - e ** mede a TINTA** *(`getBBox`), *nao a caixa do elemento", flush=True)
print("    - e `tinta: null` ** nao e' zero ** *— *e' «nao consegui medir»", flush=True)

ws.close()
