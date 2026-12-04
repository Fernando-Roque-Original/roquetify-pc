"""O `#2466` — *o TESTE DA BASELINE, *como o subagente pediu.*

=============================================================================
E O `#2465` — *o erro que eu cometi a verificar*
=============================================================================
***O subagente deu-me o teste exacto*** *— *um `<span>` de altura `0` com
`vertical-align: baseline`, *cujo topo **e'** a linha de base:*

    `baseline − centro do botao`   *deve dar* ** `+6,62` **
    `altura do span`               *deve dar* ** `21` **

***E eu, *em vez disso, *medi `getClientRects()` *— *que da' a **caixa**, *nao a
**baseline** *— *e voltei a obter `0`.*

> ### ***"E o `#2465`: *e' a `#243` outra vez: *verifiquei a caixa *e ele queria a
> ### baseline — *e na caixa os dois centros dao `0`, *e na baseline dao `-1,5`."***

=============================================================================
O QUE ESTA SONDA MEDE — *e o que cada resultado significa*
=============================================================================
    ** `+6,62` com span `21` ** ... *Segoe UI confirmada *— *o `translateY(1,5px)` esta' certo*
    ** `+5,39` com span `18` ** ... *caiu para **Arial** *— *e o remedio e' `~0,6px`, *nao `1,5`*
    ** outro valor ** ............ *a fonte e' outra *— *e o numero tem de ser recalculado*

***E mede tambem a `cap height` real *e a tinta dos dois icones*** *— *para o
calculo do deslocamento ser feito com o numero **medido**, *nao o previsto.*

> ### ***"E a `#610`: *a baseline e' o que o olho usa *— *nao a caixa do `span`,
> ### que inclui o `leading`."***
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
print("  O `#2466` — *o teste da baseline*", flush=True)
print("=" * 100, flush=True)
print("  previsao do subagente: `+6.62` de baseline, span de `21`", flush=True)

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
  var out = [];

  [[b1,'Ouvir destaque','Ouvir destaque'],[b2,'Explorar catalogo','Explorar catálogo']].forEach(function(par){
    var b = par[0], nome = par[1], txt = par[2];
    if (!b) { out.push({rotulo: nome, erro: 'sem botao'}); return; }
    var s = b.querySelector('svg');
    var sp = b.querySelector('span');
    if (!s || !sp) { out.push({rotulo: nome, erro: 'sem svg ou span'}); return; }

    var rb = b.getBoundingClientRect();
    var centroBotao = rb.y + rb.height / 2;

    // ***O TESTE: *um `<span>` de altura `0` com `vertical-align: baseline`***
    // ***O topo dele E' a linha de base.***
    var sonda = document.createElement('span');
    sonda.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline;';
    sp.appendChild(sonda);
    var baseline = sonda.getBoundingClientRect().top;
    sp.removeChild(sonda);

    // ***a `cap height` real, *medida na fonte do span***
    var cs = getComputedStyle(sp);
    g.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    var mH = g.measureText('H');
    var mx = g.measureText('x');
    var mT = g.measureText(txt);

    // ***a tinta do icone, *em px de ecra***
    var rs = s.getBoundingClientRect();
    var bb = s.getBBox();
    var vb = (s.getAttribute('viewBox') || '').split(/[\\s,]+/).map(Number);
    var escala = rs.width / vb[2];
    var tintaTopo = rs.y + (bb.y - vb[1]) * escala;
    var tintaAltura = bb.height * escala;
    var tintaCentro = tintaTopo + tintaAltura / 2;

    // ***a FAIXA DA CAPITAL: *da baseline para cima, *a `cap height`***
    var capAltura = mH.actualBoundingBoxAscent;
    var capTopo = baseline - capAltura;
    var capCentro = capTopo + capAltura / 2;

    out.push({
      rotulo: nome,
      fonte: cs.fontFamily.slice(0, 34),
      fontSize: cs.fontSize,
      spanAltura: Math.round(sp.getBoundingClientRect().height * 100) / 100,
      centroBotao: Math.round(centroBotao * 100) / 100,
      baseline: Math.round(baseline * 100) / 100,
      // ***O NUMERO QUE O SUBAGENTE PREVIU: *+6,62***
      baselineMenosCentro: Math.round((baseline - centroBotao) * 100) / 100,
      capHeight: capAltura,
      xHeight: mx.actualBoundingBoxAscent,
      capCentro: Math.round(capCentro * 100) / 100,
      tintaTopo: Math.round(tintaTopo * 100) / 100,
      tintaAltura: Math.round(tintaAltura * 100) / 100,
      tintaCentro: Math.round(tintaCentro * 100) / 100,
      // ***O DESLOCAMENTO NECESSARIO: *a tinta tem de descer ate ao centro da capital***
      deslocamento: Math.round((capCentro - tintaCentro) * 100) / 100
    });
  });
  return JSON.stringify(out, null, 1);
})()""")
ws.close()

print("\n  === o resultado ===\n", flush=True)
lista = json.loads(dados)
import math
for x in lista:
    if x.get("erro"):
        print(f"  ** {x['rotulo']} **: {x['erro']}", flush=True)
        continue
    print(f"  ** {x['rotulo']} **", flush=True)
    print(f"     fonte ................. {x['fonte']}  {x['fontSize']}", flush=True)
    print(f"     ** altura do span ** .. ** {x['spanAltura']} **   *(*previsao: 21*)", flush=True)
    print(f"     ** baseline − centro ** ** {x['baselineMenosCentro']} **   *(*previsao: +6,62*)", flush=True)
    print(f"     `cap height` .......... {x['capHeight']}   *(*previsao: 11,25*)", flush=True)
    print(f"     `x-height` ............ {x['xHeight']}", flush=True)
    print(f"     centro da capital ..... {x['capCentro']}", flush=True)
    print(f"     tinta do icone ........ topo {x['tintaTopo']}  altura {x['tintaAltura']}  centro {x['tintaCentro']}", flush=True)
    print(f"     ** DESLOCAMENTO ** .... ** {x['deslocamento']} px ** *(*positivo = descer*)", flush=True)
    print(flush=True)

print("  === e o veredicto sobre a previsao ===", flush=True)
for x in lista:
    if x.get("erro"):
        continue
    okBaseline = abs(x["baselineMenosCentro"] - 6.62) < 0.6
    okSpan = abs(x["spanAltura"] - 21) < 0.6
    print(f"     {x['rotulo']}: baseline ** {'CONFIRMA' if okBaseline else 'DIVERGE'} ** · "
          f"span ** {'CONFIRMA' if okSpan else 'DIVERGE'} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO altera nada ***", flush=True)
print("    - e mede a **baseline**, *nao a caixa do `span`* (`#2465`)", flush=True)
print("    - e se o span nao der `21`, *a fonte **nao e'** Segoe UI *— *e o deslocamento muda", flush=True)
print("    - e o deslocamento e' **positivo para descer** *— *o sinal importa", flush=True)
