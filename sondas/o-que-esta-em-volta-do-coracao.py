"""O QUE ESTA EM VOLTA DO CORACAO — *e o que lhe passa por cima.*

=============================================================================
E O `#1845` — *tres hipoteses minhas, *tres descartadas pela medicao*
=============================================================================
***Medido nas rondas 5 a 16:***

    ** `#1786` ** ... *«dois tracos»* ......... *nao ha: *um `path` visivel, *o outro `display: none`
    ** `#1836` ** ... *«traco grosso»* ........ *o nosso e `10.0%` da largura, *o dele `11.7%`*
    ** `#1842` ** ... *«vale fundo»* .......... *`7.1%` nos DOIS — *o mesmo numero*

> ### ***"E o `#1844`: *tres criterios, *tres «nao distingue» — *e e isso que diz
> ### que eu estou a medir a coisa **errada**."***

=============================================================================
O QUE ESTA SONDA MEDE — *e e a hipotese que faltava*
=============================================================================
***O operador disse «um traçao em cima»*** *— *e «em cima» pode querer dizer
**acima** do coracao, *e nao dentro dele.*

1. ** quem sobrepoe a caixa do coracao ** *— *os vizinhos, *a 6 px de margem
2. ** e a ORDEM no DOM ** *— *quem vem depois, *e pinta por cima

> ### ***"E a `#610`: *medir **fora** do coracao, *depois de o ter medido
> ### todo por dentro."***
"""
import json
import os
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")

print("=" * 100, flush=True)
print("  O QUE ESTA EM VOLTA DO CORACAO — *e o que lhe passa por cima*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
pagina = [a for a in alvos if a.get("type") == "page"][0]
ws = create_connection(pagina["webSocketDebuggerUrl"], timeout=45,
                       max_size=8 * 1024 * 1024, suppress_origin=True)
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


import threading

threading.Thread(target=ler, daemon=True).start()


def ev(expressao, espera=30):
    n["i"] += 1
    i = n["i"]
    ws.send(json.dumps({"id": i, "method": "Runtime.evaluate",
                        "params": {"expression": expressao, "returnByValue": True,
                                   "userGesture": True}}))
    limite = time.time() + espera
    while time.time() < limite:
        if i in resp:
            r = resp.pop(i).get("result", {})
            if r.get("exceptionDetails"):
                return "** EXCECAO: " + str(r["exceptionDetails"].get("text"))[:200]
            return (r.get("result", {}) or {}).get("value")
    return None


# ===========================================================================
# 0. O SUJEITO — *e a rota certa*
# ===========================================================================
print("\n  === 0. o sujeito ===", flush=True)
estado = ev("""(function(){
  var b = document.getElementById('player-favorite');
  if (!b) return JSON.stringify({erro: 'sem #player-favorite nesta rota', hash: location.hash});
  var r = b.getBoundingClientRect();
  return JSON.stringify({hash: location.hash,
    caixa: Math.round(r.x)+','+Math.round(r.y)+' '+Math.round(r.width)+'x'+Math.round(r.height)});
})()""")
print(f"    {estado}", flush=True)
try:
    d = json.loads(estado or "{}")
except Exception:
    d = {}
if d.get("erro"):
    print("    ** o coracao nao esta nesta rota — a sonda nao pode medir **", flush=True)
    ws.close()
    raise SystemExit(1)

# ===========================================================================
# 1. OS VIZINHOS — *quem entra na caixa do coracao, com 6 px de margem*
# ===========================================================================
print("\n  === 1. quem sobrepoe a caixa do coracao (margem 6 px) ===", flush=True)
vizinhos = ev("""(function(){
  var b = document.getElementById('player-favorite');
  var r = b.getBoundingClientRect();
  var zona = {x0: r.left - 6, y0: r.top - 6, x1: r.right + 6, y1: r.bottom + 6};
  var achados = [];
  Array.prototype.forEach.call(document.querySelectorAll('*'), function(e){
    if (e === b || b.contains(e) || e.contains(b)) return;
    var q = e.getBoundingClientRect();
    if (!q.width || !q.height) return;
    var sobrepoe = !(q.right < zona.x0 || q.left > zona.x1 || q.bottom < zona.y0 || q.top > zona.y1);
    if (!sobrepoe) return;
    var cs = getComputedStyle(e);
    achados.push({tag: e.tagName.toLowerCase(), id: e.id || null,
      cls: String(e.className).slice(0, 34),
      caixa: Math.round(q.x)+','+Math.round(q.y)+' '+Math.round(q.width)+'x'+Math.round(q.height),
      z: cs.zIndex, pos: cs.position,
      texto: (e.children.length ? '' : (e.textContent||'').trim().slice(0, 24))});
  });
  return JSON.stringify({doCoracao: Math.round(r.x)+','+Math.round(r.y)+' '+Math.round(r.width)+'x'+Math.round(r.height),
    quantos: achados.length, vizinhos: achados.slice(0, 14)});
})()""")
print(f"    {vizinhos}", flush=True)

# ===========================================================================
# 2. A ORDEM NO DOM — *quem vem depois pinta por cima*
# ===========================================================================
print("\n  === 2. a ordem no DOM, entre os irmaos ===", flush=True)
ordem = ev("""(function(){
  var b = document.getElementById('player-favorite');
  var pai = b.parentElement;
  var irmaos = Array.prototype.map.call(pai.children, function(e, i){
    var r = e.getBoundingClientRect();
    var cs = getComputedStyle(e);
    return i + ': ' + e.tagName.toLowerCase() + (e.id ? '#'+e.id : '')
      + '  z=' + cs.zIndex + '  ' + Math.round(r.x)+','+Math.round(r.y)+' '+Math.round(r.width)+'x'+Math.round(r.height);
  });
  return JSON.stringify({pai: pai.tagName.toLowerCase() + (pai.id ? '#'+pai.id : '.'+String(pai.className).split(' ')[0]),
    doCoracao: Array.prototype.indexOf.call(pai.children, b), irmaos: irmaos});
})()""")
print(f"    {ordem}", flush=True)

# ===========================================================================
# 3. E A FAIXA ACIMA — *o que esta nos 40 px de cima do coracao*
# ===========================================================================
print("\n  === 3. os 40 px ACIMA do coracao ===", flush=True)
acima = ev("""(function(){
  var b = document.getElementById('player-favorite');
  var r = b.getBoundingClientRect();
  var achados = [];
  Array.prototype.forEach.call(document.querySelectorAll('svg, button, span, div, img'), function(e){
    if (e === b || b.contains(e) || e.contains(b)) return;
    var q = e.getBoundingClientRect();
    if (!q.width || !q.height) return;
    // ***esta horizontalmente por cima do coracao, e verticalmente logo acima***
    var mesmoX = !(q.right < r.left || q.left > r.right);
    var acimaDe = q.bottom <= r.top + 2 && q.bottom >= r.top - 40;
    if (mesmoX && acimaDe) {
      achados.push({tag: e.tagName.toLowerCase(), id: e.id || null,
        cls: String(e.className).slice(0, 30),
        caixa: Math.round(q.x)+','+Math.round(q.y)+' '+Math.round(q.width)+'x'+Math.round(q.height)});
    }
  });
  return JSON.stringify({quantos: achados.length, achados: achados.slice(0, 10)});
})()""")
print(f"    {acima}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga se o desenho e bonito: *lista vizinhos e ordem ***", flush=True)
print("    - e ** NAO ve o que o olho ve por transparencia** *— *so o que esta na arvore, *com caixa", flush=True)
print("    - e se o coracao nao estiver na rota, *diz «nao esta nesta rota»* *e nao inventa*", flush=True)

ws.close()
