"""O `#2423` — *corrigir o `viewBox` dos icones tortos, *pela regra do Spotify.*

=============================================================================
E O `#2418`/`#2421` — *a causa, *medida em unidades do `viewBox`*
=============================================================================
***`21` de `53` icones do Roquetify tem a **tinta** descentrada do `viewBox`.***

    ** `0 0 16 16` ** ... `33` svg, ***`18` tortos*** *— *e os piores estao aqui*
    ** `0 0 24 24` ** ... *`3` svg, ***`3` tortos*** *— *`±0,5`*
    ** `0 0 512 512` ** *`2` svg, ***`2` tortos*** *— *os coracoes, *`y` a `+5,1` e `+5,5`*
    ** `0 0 256 256` ** *`12` svg, *`0` tortos *— *margem `32/32` ✅*
    ** `0 0 12 12` ** .. *`3` svg, *`0` tortos *— *`2,5/2,5`, *`2,6/2,6`, *`3/3` ✅*

***E o pior de todos:*** *«Explorar catalogo»* *— *margem esquerda `5,49` *e
direita **`-1,26`** *— *a tinta **sai** do `viewBox` *— *desvio **`+3,38`**.*

> ### ***"E o `#2421`: *os que estao CERTOS tem todos a mesma assinatura:
> ### *margem **igual dos dois lados**. *E os tortos tem margem **desigual**."***
>
> ### ***"E o `#2410`: *e e' esta a **regra do Spotify**, *medida em `26` botoes com
> ### desvio **`0`**: *o `viewBox` enquadra o desenho, *e o desenho **enche-o**."***

=============================================================================
A CORRECCAO — *aritmetica, *nao gosto*
=============================================================================
***Para cada `<svg>` torto:*** *o `viewBox` novo = a **tinta** dele, *com a
**mesma margem** nos quatro lados.*

***E o resultado e' por construcao:*** *se o `viewBox` e' a tinta mais a mesma
margem em todos os lados, *o centro da tinta **e'** o centro do `viewBox` *—
*e o desvio passa a **`0`**, *como no Spotify.*

***Esta sonda NAO altera o `index.html`*** *— *mede a tinta de cada um, *calcula
o `viewBox` novo, *e **imprime a lista de substituicoes** para eu aplicar.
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

# ***a margem, *em unidades do `viewBox`* *— *0,5 e' o que os icones ja' usam
# *(`Mais opcoes`, *`Adicionar a uma playlist`) e da' folga ao `stroke`.***
MARGEM = 0.5

print("=" * 100, flush=True)
print("  O `#2423` — *os `viewBox` novos, *pela regra do Spotify*", flush=True)
print("=" * 100, flush=True)
print(f"  margem usada: ** {MARGEM} ** unidades do `viewBox`", flush=True)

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
  Array.prototype.forEach.call(document.querySelectorAll('svg'), function(s, idx){
    var r = s.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var vb = (s.getAttribute('viewBox') || '').trim().split(/[\\s,]+/).map(Number);
    if (vb.length !== 4 || vb.some(isNaN)) return;
    var bb = null;
    try { bb = s.getBBox(); } catch (e) { bb = null; }
    if (!bb || !bb.width || !bb.height) return;
    var pai = s.closest('button, a, [role="button"]');
    var rot = '';
    if (pai) {
      var clone = pai.cloneNode(true);
      Array.prototype.forEach.call(clone.querySelectorAll('svg'), function(x){ x.remove(); });
      rot = (pai.getAttribute('aria-label') || pai.getAttribute('title')
             || (clone.textContent || '').replace(/\\s+/g,' ').trim()).slice(0, 26);
    }
    // ***o `d` do primeiro `path`, *para eu achar o icone no ficheiro***
    var primeiro = s.querySelector('path, rect, circle, polygon, line, polyline');
    out.push({
      rotulo: rot || '(solto)',
      viewBox: s.getAttribute('viewBox'),
      vb: vb,
      css: getComputedStyle(s).width,
      tinta: {x: +bb.x.toFixed(3), y: +bb.y.toFixed(3), w: +bb.width.toFixed(3), h: +bb.height.toFixed(3)},
      chave: primeiro ? (primeiro.getAttribute('d') || primeiro.tagName).slice(0, 40) : '(vazio)',
      filhos: s.children.length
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

print(f"\n  === os `viewBox` novos, *icone a icone* ===\n", flush=True)
print("  " + "rotulo".ljust(24) + "viewBox actual".ljust(16) + "tinta".ljust(28)
      + "viewBox NOVO".ljust(22) + "desvio antes -> depois", flush=True)

tortos = 0
subs = []
for x in lista:
    vb, t = x["vb"], x["tinta"]
    cx = (t["x"] + t["w"] / 2) - (vb[0] + vb[2] / 2)
    cy = (t["y"] + t["h"] / 2) - (vb[1] + vb[3] / 2)
    if abs(cx) <= 0.25 and abs(cy) <= 0.25:
        continue
    tortos += 1
    nx = round(t["x"] - MARGEM, 3)
    ny = round(t["y"] - MARGEM, 3)
    nw = round(t["w"] + 2 * MARGEM, 3)
    nh = round(t["h"] + 2 * MARGEM, 3)
    novo = f"{nx} {ny} {nw} {nh}"
    subs.append({"rotulo": x["rotulo"], "de": x["viewBox"], "para": novo,
                 "css": x["css"], "chave": x["chave"],
                 "desvioAntes": [round(cx, 2), round(cy, 2)]})
    print("  " + str(x["rotulo"])[:22].ljust(24)
          + str(x["viewBox"]).ljust(16)
          + f"{t['x']},{t['y']},{t['w']},{t['h']}"[:26].ljust(28)
          + novo.ljust(22)
          + f"({round(cx,2)},{round(cy,2)}) -> (0,0)", flush=True)

print(f"\n  === e o resumo ===", flush=True)
print(f"     ** {tortos} ** icones tortos, *e ** {tortos} ** `viewBox` a corrigir", flush=True)

with open(os.path.join(SAIDA, "viewbox-novos.json"), "w", encoding="utf-8") as f:
    json.dump(subs, f, ensure_ascii=False, indent=1)
print(f"     guardado em `backups/os-prints/viewbox-novos.json`", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO altera ficheiros: *imprime as substituicoes ***", flush=True)
print("    - e o `viewBox` novo ** centra a tinta por construcao ** *— *nao e' estimativa", flush=True)
print("    - e `MARGEM` ** e' declarada** *— *muda-la muda todos os valores", flush=True)

ws.close()
