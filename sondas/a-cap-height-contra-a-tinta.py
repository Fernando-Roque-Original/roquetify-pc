"""O `#2457` — *a CAP HEIGHT do texto contra a tinta do icone.*

=============================================================================
E O `#2455`/`#2456` — *a hipotese que sobra, *depois de tres fontes*
=============================================================================
    ** 21st.dev ** ... *`14` botoes, *desvio **`0`**, *`align-items: center`,
                        *`transform: none`, *`margin-top: 0` *— *e icone de **`14px`/`16px`**
                        *com texto do **mesmo** tamanho
    ** Spotify ** .. *`26` botoes, *desvio **`0`**, *icone `16px`/`24px` *— *quadrado e cheio
    ** o nosso ** .. *icone **`18px`** *com texto de **`16px`** *— *e tinta de `12x12` dentro de `18x18`

> ### ***"E o `#2456`: *o deslocamento nao resolve — *e e' por isso que os tres
> ### `translateY` que eu tentei nao pegaram: *o problema **nao e' a posicao**, *e'
> ### o **tamanho relativo**."***

=============================================================================
O QUE ESTA SONDA MEDE
=============================================================================
***A altura REAL das letras, *medida no DOM* — *nao estimada:***

    *desenha o texto num `<canvas>` com a mesma fonte e mede:*
        `actualBoundingBoxAscent`  — *a altura acima da linha de base*
        `actualBoundingBoxDescent` — *a altura abaixo (descendentes)*
        *e a `cap height` da letra `H` *e a `x-height` da letra `x`*

*E compara com a **tinta do icone** *— *que eu ja' sei: *`12x12` px em ecra.*

> ### ***"E a `#610`: *a `cap height` e' o que o olho usa para julgar a altura de
> ### uma linha de texto — *nao a caixa do `span`, *que inclui `leading`."***
"""
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

print("=" * 100, flush=True)
print("  O `#2457` — *a altura real das letras*", flush=True)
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
  var b1 = document.getElementById('play-featured');
  var b2 = document.querySelector('.secondary-button[href="#/search"]');
  var c = document.createElement('canvas');
  var g = c.getContext('2d');

  function medirTexto(span, texto){
    var cs = getComputedStyle(span);
    g.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    var m = g.measureText(texto);
    var mH = g.measureText('H');
    var mx = g.measureText('x');
    return {
      fonte: g.font,
      fontSize: cs.fontSize,
      // ***a altura REAL das letras***
      ascent: +m.actualBoundingBoxAscent.toFixed(2),
      descent: +m.actualBoundingBoxDescent.toFixed(2),
      capHeight: +mH.actualBoundingBoxAscent.toFixed(2),
      xHeight: +mx.actualBoundingBoxAscent.toFixed(2),
      larguraTotal: +m.width.toFixed(2),
      lineHeight: cs.lineHeight
    };
  }

  var out = [];
  [[b1,'Ouvir destaque','Ouvir destaque'],[b2,'Explorar catalogo','Explorar catálogo']].forEach(function(par){
    var b = par[0], nome = par[1], txt = par[2];
    if (!b) { out.push({rotulo: nome, erro: 'sem botao'}); return; }
    var s = b.querySelector('svg');
    var sp = b.querySelector('span');
    var rs = s ? s.getBoundingClientRect() : null;
    var rp = sp ? sp.getBoundingClientRect() : null;
    var bb = null;
    try { bb = s.getBBox(); } catch(e) {}
    var vb = s ? (s.getAttribute('viewBox') || '').split(/[\\s,]+/).map(Number) : null;
    // ***a tinta em px de ecra***
    var escala = (rs && vb) ? rs.width / vb[2] : null;
    out.push({
      rotulo: nome,
      textoMetricas: sp ? medirTexto(sp, txt) : null,
      spanCaixa: rp ? Math.round(rp.height*100)/100 : null,
      svgCaixa: rs ? Math.round(rs.width*100)/100 : null,
      svgTinta: (bb && escala) ? {
        l: +(bb.width * escala).toFixed(2),
        a: +(bb.height * escala).toFixed(2)
      } : null
    });
  });
  return JSON.stringify(out, null, 1);
})()""")
ws.close()

print("\n  === o que esta la agora ===\n", flush=True)
lista = json.loads(dados)
for x in lista:
    if x.get("erro"):
        print(f"  ** {x['rotulo']} **: {x['erro']}", flush=True)
        continue
    m = x["textoMetricas"]
    print(f"  ** {x['rotulo']} **", flush=True)
    print(f"     fonte ............. {m['fonte'][:52]}", flush=True)
    print(f"     `font-size` ....... {m['fontSize']}   `line-height` {m['lineHeight']}", flush=True)
    print(f"     ascendente ........ {m['ascent']} px   descendente {m['descent']} px", flush=True)
    print(f"     ** cap height ** .. ** {m['capHeight']} px **   *(*a altura da letra `H`*)", flush=True)
    print(f"     x-height .......... {m['xHeight']} px   *(*a altura da letra `x`*)", flush=True)
    print(f"     largura do texto .. {m['larguraTotal']} px", flush=True)
    print(f"     span em ecra ...... {x['spanCaixa']} px de altura   *(*inclui `leading`, *nao e' a letra*)", flush=True)
    print(f"     `<svg>` ............ {x['svgCaixa']} px", flush=True)
    print(f"     ** tinta do icone ** ** {x['svgTinta']} ** px", flush=True)
    print(flush=True)

print("  === e a CONTA ===", flush=True)
for x in lista:
    if x.get("erro") or not x.get("svgTinta"):
        continue
    cap = x["textoMetricas"]["capHeight"]
    tinta = x["svgTinta"]["a"]
    print(f"     {x['rotulo']}: `cap height` ** {cap} ** vs tinta do icone ** {tinta} ** "
          f"-> diferenca ** {round(tinta - cap, 2)} ** px", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO altera nada ***", flush=True)
print("    - e mede a **letra**, *nao a caixa do `span`* *— *a caixa inclui `leading`", flush=True)
print("    - e o `actualBoundingBox*` e' a **tinta real**, *nao uma estimativa", flush=True)
