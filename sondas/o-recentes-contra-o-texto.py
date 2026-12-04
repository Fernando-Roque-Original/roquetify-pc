"""O `#2501` — *o «Recentes» nao esta' alinhado com o **texto** do lado.*

=============================================================================
O PEDIDO — *e agora esta' claro*
=============================================================================
> ### ***«o atual ta otimo mas ele nao ta alinhado com o texto do lado recentes
> ### percebe?»***

***O **desenho** esta' bom*** *— *ele disse-o.* *O que falta e' o **alinhamento
com o rotulo** *— *e e' a mesma classe de defeito dos dois botoes do hero
*(*`#2466`: *a baseline*).*

> ### ***"E o `#2501`: *e e' a **terceira** vez que este defeito aparece nesta
> ### sessao — *o hero, *e agora a barra. *Nao e' coincidencia: *e' o mesmo
> ### mecanismo, *e eu ja' tenho a ferramenta que o mede."***

=============================================================================
PORQUE O «Recentes» DESALINHA — *a hipotese, *a testar*
=============================================================================
***Os tres icones da barra tem o **mesmo** `20x20` em CSS*** *— *mas:*

    ** «Inicio» ** ... *`viewBox 0 0 16 16`* *— *a tinta ocupa **quase tudo** *(`1..15`)*
    ** «Buscar» ** ... *`viewBox -0.25 -0.25 17.03 16.77`* *— *a tinta ocupa `0.25..15.77`*
    ** «Recentes» ** . *`viewBox ** 0 0 24 24 **`* *— *e a tinta so' ocupa **`2..22`***

***E a tinta do «Recentes» e' `20` de `24` = `83%`** *— *e as outras sao `~92%`.*

> ### ***"E se a tinta for **menor** dentro do mesmo `20px`, *o desenho fica
> ### **mais pequeno em ecra** *— *e o olho le' isso como **desalinhamento**
> ### vertical contra o texto."***
>
> ### ***"E ha' um segundo suspeito: *o `viewBox` do «Recentes» e' **quadrado**
> ### (`24x24`) *e o do «Buscar» **nao** (`17.03x16.77`) *— *e um `viewBox` nao
> ### quadrado *com `preserveAspectRatio` por omissao **encaixa** de forma
> ### diferente."***

=============================================================================
O QUE ESTA SONDA MEDE — *e ela NAO altera nada*
=============================================================================
***A **tinta** e a **caixa** dos tres icones *e do texto ao lado:***

    o `getBBox` *(*a tinta, *em unidades do `viewBox`*)*
    o `getBoundingClientRect` *(*a caixa, *em px de ecra*)*
    a tinta em **px de ecra** *(*a escala `px/unidade`*)*
    e a **baseline** do texto *(*com o `span` de altura `0` do `#2466`*)*

***E compara:*** *o centro da **tinta** de cada icone com o centro da **faixa da
capital** do texto* *— *que e' o que o olho usa, *como o `#2466` provou.*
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
print("  O `#2501` — *o «Recentes» contra o texto do lado*", flush=True)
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
  var c = document.createElement('canvas');
  var g = c.getContext('2d');
  var out = [];

  Array.prototype.forEach.call(document.querySelectorAll('a, button'), function(b){
    var rot = (b.textContent || '').replace(/\\s+/g,' ').trim();
    if (['Início','Buscar','Biblioteca','Recentes'].indexOf(rot) === -1) return;
    var s = b.querySelector('svg');
    var span = null;
    Array.prototype.forEach.call(b.querySelectorAll('span, div'), function(x){
      if (!span && (x.textContent||'').trim() === rot && !x.querySelector('svg')) span = x;
    });
    if (!s) return;

    var rs = s.getBoundingClientRect();
    var bb = null;
    try { bb = s.getBBox(); } catch(e) { bb = null; }
    var vb = (s.getAttribute('viewBox')||'').split(/[\\s,]+/).map(Number);
    var escala = (rs.width && vb[2]) ? rs.width / vb[2] : null;

    // ***a tinta em px de ecra***
    var tintaTopo = (bb && escala) ? rs.y + (bb.y - vb[1]) * escala : null;
    var tintaAltura = (bb && escala) ? bb.height * escala : null;
    var tintaCentro = (tintaTopo !== null) ? tintaTopo + tintaAltura/2 : null;

    // ***e a baseline do texto***
    var baseline = null, capAltura = null, centroCap = null;
    if (span) {
      var sonda = document.createElement('span');
      sonda.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline;';
      span.appendChild(sonda);
      baseline = sonda.getBoundingClientRect().top;
      span.removeChild(sonda);
      var cs = getComputedStyle(span);
      g.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      capAltura = g.measureText('H').actualBoundingBoxAscent;
      centroCap = baseline - capAltura/2;
    }

    out.push({
      rotulo: rot,
      viewBox: s.getAttribute('viewBox'),
      svgCaixa: Math.round(rs.x)+','+Math.round(rs.y)+' '+Math.round(rs.width)+'x'+Math.round(rs.height),
      escala: escala ? Math.round(escala*1000)/1000 : null,
      tintaVB: bb ? {x:+bb.x.toFixed(2), y:+bb.y.toFixed(2), l:+bb.width.toFixed(2), a:+bb.height.toFixed(2)} : null,
      tintaPx: (tintaAltura !== null) ? Math.round(tintaAltura*100)/100 : null,
      tintaCentro: tintaCentro !== null ? Math.round(tintaCentro*100)/100 : null,
      centroCap: centroCap !== null ? Math.round(centroCap*100)/100 : null,
      // ***O DESVIO: *a tinta do icone contra a faixa da capital do texto***
      desvio: (tintaCentro !== null && centroCap !== null)
              ? Math.round((centroCap - tintaCentro)*100)/100 : null,
      capAltura: capAltura
    });
  });
  return JSON.stringify(out, null, 1);
})()""")
ws.close()

print("\n  === os quatro itens da barra ===", flush=True)
lista = json.loads(dados)
for x in lista:
    print(f"\n  ** {x['rotulo']} **", flush=True)
    print(f"     `viewBox` ......... `{x['viewBox']}`", flush=True)
    print(f"     svg ............... {x['svgCaixa']}", flush=True)
    print(f"     escala ............ {x['escala']} px por unidade", flush=True)
    print(f"     tinta (unidades) .. x {x['tintaVB']['x']}  y {x['tintaVB']['y']}  "
          f"l {x['tintaVB']['l']}  a {x['tintaVB']['a']}", flush=True)
    print(f"     ** tinta em px ** . ** {x['tintaPx']} ** px de altura", flush=True)
    print(f"     centro da tinta ... {x['tintaCentro']}", flush=True)
    print(f"     centro da capital . {x['centroCap']}   *(*cap height {x['capAltura']} px*)", flush=True)
    d = x["desvio"]
    marca = " ✅" if d is not None and abs(d) < 0.6 else "  **<<< DESALINHADO**"
    print(f"     ** DESVIO ** ...... ** {d} ** px{marca}", flush=True)

print("\n  === e o resumo ===", flush=True)
tortos = [x for x in lista if x["desvio"] is not None and abs(x["desvio"]) >= 0.6]
print(f"     ** {len(tortos)} ** de {len(lista)} fora de alinhamento (>= 0.6 px)", flush=True)
for x in tortos:
    print(f"        {x['rotulo']}: ** {x['desvio']} ** px  *(*tinta {x['tintaPx']} px*)", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO altera nada ***", flush=True)
print("    - e mede a **tinta** (`getBBox`) *e a **baseline** *— *nao a caixa do `<span>`", flush=True)
print("    - e a `cap height` e' **medida na fonte**, *nao estimada", flush=True)
print("    - e o sinal: *`desvio` **positivo** = *a tinta tem de **descer**", flush=True)
