"""O `#2529` — *a faixa que mostra o fundo quando se rola o home.*

=============================================================================
O PEDIDO — *e agora esta' claro*
=============================================================================
> ### ***«atualmente quando scrollamos para baixo no home a faixa superior do
> ### menu de busca musicas acompanha mas tem um espaco destacado em vermelho
> ### que fica mostrando o fundo do app precisamos resolver isso»***

***A barra de busca e' `sticky`*** *— *acompanha o scroll, *e isso funciona.*
*O defeito e' **outro**: *fica uma **faixa** *entre a barra da janela e a barra
de busca *onde se ve o **fundo do app**.*

=============================================================================
A GEOMETRIA, *medida antes de rolar*
=============================================================================
    ** a barra da janela ** ... `0,0` `1920x34` *— *`fixed`, *`z=200`
    ** o `.topbar` ** ....... `298, ** 50 **` `1604x72` *— *`sticky`, *`z=20`
    ** o `.workspace` ** .... `298, ** 42 **` `1614x990` *— *`overflow: auto`

***E o `topbar` comeca a `50` *e o `workspace` a `42`*** *— *e a barra da
janela acaba a **`34`** *— *logo ha' **`8`** px *entre a barra e o `topbar`.

> ### ***"E o `#2529`: *e a faixa suspeita e' essa — *mas ela pode ser **maior**
> ### *(*ate' `16` px*) *se o `workspace` tambem tiver folga no topo."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
***Escuta em DOIS estados*** *— *antes de rolar e depois de rolar `200` px:*

    a caixa do `.topbar` *e do `.workspace`
    o `top`, *o `position`, *o `z-index` *e o **fundo** de cada um
    *e **o que esta' a' vista** na faixa entre a barra da janela e o `topbar`
    *(*com o `elementFromPoint`, *que diz **quem** esta' la')

> ### ***"E a `#610`: *perguntar **quem esta' na faixa** *— *em vez de derivar
> ### do CSS."***
"""
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")

print("=" * 100, flush=True)
print("  O `#2529` — *a faixa que mostra o fundo*", flush=True)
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
# ***garanto que estou no home***
ev("location.hash = '#/home'")
time.sleep(2.5)

MEDIDA = """(function(){
  function cx(sel, nome){
    var e = document.querySelector(sel);
    if (!e) return nome + ': ** nao existe **';
    var r = e.getBoundingClientRect();
    var cs = getComputedStyle(e);
    return nome + ': ' + Math.round(r.x)+','+Math.round(r.y)+' '+Math.round(r.width)+'x'+Math.round(r.height)
      + '  pos=' + cs.position + '  top=' + cs.top + '  z=' + cs.zIndex
      + '  fundo=' + cs.backgroundColor + '  margem=' + cs.marginTop;
  }
  var w = document.querySelector('.workspace');
  var tb = document.querySelector('.topbar');
  var out = [];
  out.push(cx('.workspace', 'workspace'));
  out.push(cx('.topbar', 'topbar'));
  out.push(cx('#main-content', 'main-content'));
  out.push('workspace scrollTop: ' + (w ? w.scrollTop : '?'));
  out.push('workspace padding-top: ' + (w ? getComputedStyle(w).paddingTop : '?'));
  out.push('workspace fundo: ' + (w ? getComputedStyle(w).backgroundColor : '?'));
  if (tb) {
    var rtb = tb.getBoundingClientRect();
    var faixa = Math.round(rtb.y - 34);
    out.push('--- ** A FAIXA: da barra (34) ao topbar (' + Math.round(rtb.y) + ') = ' + faixa + ' px **');
    // ***quem esta' a' vista no meio da faixa?***
    var y = Math.round((34 + rtb.y) / 2);
    var el = document.elementFromPoint(960, y);
    out.push('em (960,' + y + ') esta: '
      + (el ? el.tagName.toLowerCase() + (el.id ? '#'+el.id : '') + (el.className ? '.'+String(el.className).split(' ')[0] : '') : 'nada'));
    out.push('   e o fundo desse elemento: ' + (el ? getComputedStyle(el).backgroundColor : '?'));
    // ***e o fundo do BODY, *que e' o que se ve' se ninguem pintar***
    out.push('fundo do body: ' + getComputedStyle(document.body).backgroundColor);
    out.push('fundo do html: ' + getComputedStyle(document.documentElement).backgroundColor);
  }
  return out.join('\\n');
})()"""

print("\n  === 1. ANTES de rolar ===", flush=True)
print("  " + str(ev(MEDIDA)), flush=True)

print("\n  === 2. rolo o `.workspace` em 200 px ===", flush=True)
print("  " + str(ev("""(function(){
  var w = document.querySelector('.workspace');
  if (!w) return 'sem workspace';
  w.scrollTop = 200;
  return 'scrollTop = ' + w.scrollTop;
})()""")), flush=True)
time.sleep(1.0)

print("\n  === 3. DEPOIS de rolar ===", flush=True)
print("  " + str(ev(MEDIDA)), flush=True)

print("\n  === 4. e reponho o scroll ===", flush=True)
print("  " + str(ev("""(function(){
  var w = document.querySelector('.workspace');
  if (w) w.scrollTop = 0;
  return 'scrollTop = ' + (w ? w.scrollTop : '?');
})()""")), flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO altera ficheiros ***", flush=True)
print("    - e pergunta **quem esta' na faixa** (`elementFromPoint`), *nao deriva do CSS", flush=True)
print("    - e mede **antes e depois** de rolar *— *para se ver o que **muda**", flush=True)
print("    - e **reponho o scroll a `0`** *— *para nao deixar a pagina rolada", flush=True)

ws.close()
