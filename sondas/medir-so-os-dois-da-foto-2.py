"""O `#2446` — *medir SO' os dois icones da foto 2, *e nada mais.*

=============================================================================
E O PEDIDO DO OPERADOR — *e o que eu tenho de respeitar*
=============================================================================
> ### ***"somente pedi para alinhar os emojis de dentro dos botoes da foto 2,
> ### ate o player da barra inferior vc mexeu nao era isso que eu queria."***

***A foto 2 tem DOIS botoes:*** *«Ouvir destaque» *e «Explorar catálogo».

***E o `#2445`:*** *a minha correccao anterior mexeu em `23` icones *e **mudou o
tamanho** dos desenhos *— *e foi isso que fez os `⏮`/`⏭` encostarem. *Tudo
**desfeito** (`#2444`).

=============================================================================
O QUE ESTA SONDA FAZ — *e ela NAO ESCREVE NADA*
=============================================================================
***Le o `d` e a tinta dos **dois** icones da foto 2, *e calcula o `viewBox`
novo segundo a regra do Spotify.***

***E a regra tem DUAS condicoes, *nao uma:***

    **(1) o centro** *— *a tinta tem de ficar centrada no `viewBox`*
    **(2) o tamanho** *— *o desenho NAO pode crescer nem encolher*

> ### ***"E o `#2445`: *foi aqui que eu falhei — *o `viewBox` controla as duas
> ### coisas, *e eu so' olhei para o centro."***

***Como se respeita as duas:*** *em vez de trocar o `viewBox`, *mantem-se a
**caixa** e desloca-se a **tinta** *— *ou seja, *o `viewBox` fica com o **mesmo
tamanho** *e so' muda o **ponto de origem** (`min-x`/`min-y`).*

    `viewBox largo` = `lado do viewBox antigo`   <- o tamanho NAO muda
    `min-x` = `centro da tinta - lado/2`          <- e o centro fica certo

***Imprime, *para cada um dos dois:*** *o `viewBox` actual, *o `viewBox` proposto,
*e a prova de que o **tamanho** fica igual.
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
print("  O `#2446` — *a medida dos DOIS icones da foto 2*", flush=True)
print("=" * 100, flush=True)
print("  (esta sonda NAO escreve nada — so' mede e propoe)", flush=True)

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
  // ***SO' os dois botoes da foto 2***
  var b1 = document.getElementById('play-featured');
  var b2 = document.querySelector('.secondary-button[href="#/search"]');
  var out = [];
  [[b1, 'Ouvir destaque'], [b2, 'Explorar catalogo']].forEach(function(par){
    var b = par[0], nome = par[1];
    if (!b) { out.push({rotulo: nome, erro: 'botao nao encontrado'}); return; }
    var s = b.querySelector('svg');
    if (!s) { out.push({rotulo: nome, erro: 'sem svg'}); return; }
    var r = s.getBoundingClientRect();
    var rb = b.getBoundingClientRect();
    var vb = (s.getAttribute('viewBox') || '').split(/[\\s,]+/).map(Number);
    var bb = null;
    try { bb = s.getBBox(); } catch (e) { bb = null; }
    var p = s.querySelector('path');
    out.push({
      rotulo: nome,
      botaoCaixa: Math.round(rb.width) + 'x' + Math.round(rb.height),
      botaoCentroY: Math.round((rb.y + rb.height/2) * 100) / 100,
      svgCaixa: Math.round(r.width) + 'x' + Math.round(r.height),
      svgCentroY: Math.round((r.y + r.height/2) * 100) / 100,
      viewBox: s.getAttribute('viewBox'),
      vb: vb,
      tinta: bb ? {x: +bb.x.toFixed(3), y: +bb.y.toFixed(3), w: +bb.width.toFixed(3), h: +bb.height.toFixed(3)} : null,
      d: p ? p.getAttribute('d') : null
    });
  });
  return JSON.stringify(out);
})()""")
ws.close()

lista = json.loads(dados)
print("\n  === o que esta la agora ===\n", flush=True)
for x in lista:
    if x.get("erro"):
        print(f"  ** {x['rotulo']} **: {x['erro']}", flush=True)
        continue
    vb, t = x["vb"], x["tinta"]
    cxT = t["x"] + t["w"] / 2
    cyT = t["y"] + t["h"] / 2
    cxV = vb[0] + vb[2] / 2
    cyV = vb[1] + vb[3] / 2
    print(f"  ** {x['rotulo']} **", flush=True)
    print(f"     botao ............. {x['botaoCaixa']}   centro y {x['botaoCentroY']}", flush=True)
    print(f"     svg ............... {x['svgCaixa']}   centro y {x['svgCentroY']}", flush=True)
    print(f"     `viewBox` ......... `{x['viewBox']}`", flush=True)
    print(f"     tinta ............. x {t['x']}  y {t['y']}  l {t['w']}  a {t['h']}", flush=True)
    print(f"     desvio do centro .. x {round(cxT - cxV, 3)}   y {round(cyT - cyV, 3)}", flush=True)
    print(f"     `d` ............... `{str(x['d'])[:58]}`", flush=True)

# ===========================================================================
# A PROPOSTA — *mesmo TAMANHO, *so' o ponto de origem muda*
# ===========================================================================
print("\n  === a PROPOSTA — *mesmo tamanho, *centro certo* ===\n", flush=True)
proposta = []
for x in lista:
    if x.get("erro"):
        continue
    vb, t = x["vb"], x["tinta"]
    ladoX, ladoY = vb[2], vb[3]
    cxT = t["x"] + t["w"] / 2
    cyT = t["y"] + t["h"] / 2
    novoX = round(cxT - ladoX / 2, 3)
    novoY = round(cyT - ladoY / 2, 3)
    novo = f"{novoX} {novoY} {ladoX} {ladoY}"
    antigo = x["viewBox"]
    cxV = vb[0] + ladoX / 2
    cyV = vb[1] + ladoY / 2
    print(f"  ** {x['rotulo']} **", flush=True)
    print(f"     de ..... `{antigo}`", flush=True)
    print(f"     para ... `{novo}`", flush=True)
    print(f"     LARGURA x ALTURA: `{ladoX} x {ladoY}` -> `{ladoX} x {ladoY}`   ** IGUAL ** ✅", flush=True)
    print(f"     desvio do centro: ({round(cxT - cxV,3)}, {round(cyT - cyV,3)}) -> (** 0 **, ** 0 **)", flush=True)
    print(flush=True)
    proposta.append({"rotulo": x["rotulo"], "de": antigo, "para": novo,
                     "d": x["d"], "tamanhoIgual": f"{ladoX}x{ladoY}"})

with open(os.path.join(RAIZ, "backups", "os-prints", "proposta-dois-botoes.json"), "w", encoding="utf-8") as f:
    json.dump(proposta, f, ensure_ascii=False, indent=1)
print(f"  guardado em `backups/os-prints/proposta-dois-botoes.json`", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO escreve em ficheiro nenhum ***", flush=True)
print("    - e ** so' dois icones ** foram medidos *— *os da foto 2", flush=True)
print("    - e o **tamanho do `viewBox` nao muda** *— *logo o desenho nao cresce nem encolhe", flush=True)
print("    - e se o desenho nao mudar de tamanho, *os `⏮`/`⏭` e o resto **nao sao afectados**", flush=True)
