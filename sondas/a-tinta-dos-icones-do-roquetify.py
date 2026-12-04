"""O `#2413` — *a tinta de TODOS os icones do Roquetify, *para achar os tortos.*

=============================================================================
E O `#2410` — *a regra do Spotify, *medida nos `26` botoes*
=============================================================================
***`rea analyze-web-bundle` + leitura do DOM vivo do Spotify:***

    ** `207` `<svg>` na pagina ** *— *`206` com `viewBox`
    ** e nos `26` botoes com icone: **
        ** desvio entre o centro do svg e o centro do botao ** ... ** `0` em TODOS **
        ** `align-items` ** ..................................... *`center` nos `26`*
        ** `viewBox` ** ......................................... *so' **dois**: *`0 0 24 24` *e `0 0 16 16`*
        ** `0 0 24 24` -> svg de `24px` ** ...................... *`19` botoes*
        ** `0 0 16 16` -> svg de `16px` ** ...................... *`7` botoes*

> ### ***"E o `#2410`: *a regra do Spotify e': *o `viewBox` **cruza com o tamanho em
> ### CSS**, *e cada icone e' desenhado para **preencher** o `viewBox` — *e por
> ### isso o desvio e' **zero** sem nenhum ajuste."***
>
> ### ***"E o `#2411`: *e o Roquetify faz o contrario: *`viewBox="0 0 16 16"` com
> ### `<svg>` de **`18px`** *— *e desenhos que ocupam **pedacos diferentes** desse
> ### `viewBox` *— *e e' isso que se ve como desalinhamento."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
***Le o **DOM vivo** do Roquetify (`9333`) *e mede, *para cada `<svg>`:*

    o `viewBox` · o tamanho em CSS · o rectangulo · **e a TINTA** *(*min/max x e y*)*
    *— *e calcula o **centro da tinta** e o **centro da caixa** *— *e a **diferenca**.*

*O objectivo e' achar **todos** os icones cuja tinta nao esta centrada no `viewBox`
— *que sao os que parecem tortos.*

> ### ***"E a `#610`: *medir a **tinta**, *nao a caixa *— *porque e' a tinta que o
> ### olho ve."***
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
print("  O `#2413` — *a tinta dos icones do Roquetify*", flush=True)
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
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:200]
    return (res.get("result", {}) or {}).get("value")


cmd("Runtime.enable")
time.sleep(1.5)

# ===========================================================================
# 1. TODOS OS `viewBox` DO ROQUETIFY *— *e o tamanho em CSS de cada um*
# ===========================================================================
print("\n  === 1. os `viewBox` do Roquetify, *e o tamanho em CSS* ===", flush=True)
dados = ev("""(function(){
  var out = [];
  Array.prototype.forEach.call(document.querySelectorAll('svg'), function(s){
    var r = s.getBoundingClientRect();
    var cs = getComputedStyle(s);
    if (!r.width || !r.height) return;
    var pai = s.closest('button, a, [role="button"]');
    var rot = '';
    if (pai) {
      var clone = pai.cloneNode(true);
      Array.prototype.forEach.call(clone.querySelectorAll('svg'), function(x){ x.remove(); });
      rot = (pai.getAttribute('aria-label') || pai.getAttribute('title')
             || (clone.textContent || '').replace(/\\s+/g,' ').trim()).slice(0, 24);
    }
    out.push({
      rotulo: rot || '(sem botao)',
      viewBox: s.getAttribute('viewBox'),
      css: cs.width + ' x ' + cs.height,
      caixa: Math.round(r.x) + ',' + Math.round(r.y) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height),
      x: Math.round(r.x), y: Math.round(r.y), l: Math.round(r.width), a: Math.round(r.height),
      display: cs.display, flex: cs.flex,
      paths: s.querySelectorAll('path, rect, circle, polygon, line, polyline').length
    });
  });
  return JSON.stringify(out);
})()""")

try:
    lista = json.loads(dados)
except Exception as e:
    print("  ** nao consegui ler: " + str(e)[:70] + " **", flush=True)
    print("  " + str(dados)[:200], flush=True)
    ws.close()
    raise SystemExit(1)

print(f"     o Roquetify tem ** {len(lista)} ** `<svg>` com area", flush=True)

from collections import Counter
print("\n     === os `viewBox` ===", flush=True)
for k, v in Counter(str(x["viewBox"]) for x in lista).most_common(10):
    print(f"       {str(k):<16} ** {v} **", flush=True)

print("\n     === e o tamanho em CSS ===", flush=True)
for k, v in Counter(str(x["css"]) for x in lista).most_common(10):
    print(f"       {str(k):<16} ** {v} **", flush=True)

# ***o cruzamento `viewBox` x tamanho — que e' o que o Spotify faz certo***
print("\n     === o CRUZAMENTO `viewBox` x CSS *(*o que o Spotify acerta*) ===", flush=True)
cruz = Counter((str(x["viewBox"]), str(x["css"])) for x in lista)
for (vb, css), q in cruz.most_common(12):
    # ***o numero do viewBox contra o numero do CSS***
    try:
        nvb = vb.split()[2]
        ncss = css.split(" ")[0].replace("px", "")
        bate = "IGUAL" if nvb == ncss else ("DIFERENTE (" + nvb + " vs " + ncss + ")")
    except Exception:
        bate = "?"
    print(f"       {vb:<14} com {css:<14} ** {q} **   {bate}", flush=True)

print(f"\n     guardado em `backups/os-prints/roquetify-svg.json`", flush=True)
with open(os.path.join(SAIDA, "roquetify-svg.json"), "w", encoding="utf-8") as f:
    f.write(dados)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga: *da o `viewBox`, o CSS e a caixa ***", flush=True)
print("    - e a **tinta** e' medida a seguir, *numa segunda passagem", flush=True)
print("    - e `viewBox` `null` ** nao e' zero **", flush=True)

ws.close()
