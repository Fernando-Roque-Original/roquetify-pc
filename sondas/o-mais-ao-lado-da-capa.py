"""O `(1)` — O `⊕` AO LADO DA CAPA, medido.

***O que o operador pediu, e as duas coisas:***

    "ainda falta o botao de mais ao lado da capa da musica ali que teria a funçao
     de adicionar as musica curtidas ou a outras playlist assim como no spotify"
    "( as duas coisas como no spotify)"

***Esta sonda mede:***
    1. o `⊕` existe, onde esta, e cabe na caixa (o `getBBox` contra o `viewBox`)
    2. ele esta AO LADO DA CAPA, e antes do titulo
    3. curte num toque (`#player-favorite`) continua a funcionar
    4. e o `⊕` ABRE a lista, com as playlists la dentro
"""
import json
import threading
import time
import urllib.request

from websocket import create_connection

MEDIR = """(function(){
  var add = document.getElementById('player-add-playlist');
  var fav = document.getElementById('player-favorite');
  var arte = document.getElementById('player-art');
  var copy = document.querySelector('.player-copy');
  var out = {};
  function ficha(e, nome) {
    if (!e) return nome + '=** nao existe';
    var r = e.getBoundingClientRect();
    return nome + '=x' + Math.round(r.x) + ' y' + Math.round(r.y) +
           ' ' + Math.round(r.width) + 'x' + Math.round(r.height);
  }
  out.ordem = [];
  var np = document.querySelector('.now-playing');
  if (np) np.childNodes.forEach(function(n){
    if (n.nodeType === 1) out.ordem.push(n.id || n.className);
  });
  out.add = ficha(add, 'add');
  out.arte = ficha(arte, 'arte');
  out.copy = ficha(copy, 'copy');
  out.fav = ficha(fav, 'fav');
  // **E o desenho cabe na caixa?**
  if (add) {
    var svg = add.querySelector('svg');
    var vb = svg.getAttribute('viewBox');
    var bb = svg.getBBox();
    out.svg = { viewBox: vb, bbox: [Math.round(bb.x), Math.round(bb.y),
                                    Math.round(bb.width), Math.round(bb.height)].join(',') };
    var p = vb.split(/\\s+/).map(Number);
    var corta = (bb.x < p[0]) || (bb.y < p[1]) ||
                (bb.x + bb.width > p[0] + p[2]) || (bb.y + bb.height > p[1] + p[3]);
    out.svg.corta = corta ? '** SIM' : 'nao';
    // **E qual dos dois icones esta visivel?**
    var vis = [];
    add.querySelectorAll('[data-icon]').forEach(function(f){
      if (!f.hasAttribute('hidden')) vis.push(f.dataset.icon);
    });
    out.svg.visivel = vis.join(',') || '(nenhum)';
    out.rotulo = add.getAttribute('aria-label');
    out.title = add.title;
    out.desabilitado = add.disabled;
    out.opacidade = getComputedStyle(add).opacity;
    out.display = getComputedStyle(add).display;
  }
  // **E o coracao, para comparar.**
  out.favVisivel = [];
  if (fav) fav.querySelectorAll('[data-icon]').forEach(function(f){
    if (!f.hasAttribute('hidden')) out.favVisivel.push(f.dataset.icon);
  });
  out.menuAberto = !document.getElementById('track-context-menu').hidden;
  return JSON.stringify(out, null, 0);
})()"""

MENU = """(function(){
  var m = document.getElementById('track-context-menu');
  var itens = [];
  m.querySelectorAll('button').forEach(function(b){ itens.push(b.textContent.trim()); });
  return JSON.stringify({ aberto: !m.hidden, itens: itens.slice(0, 12) });
})()"""

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=90,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
n = [0]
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


def cmd(met, **p):
    n[0] += 1
    i = n[0]
    ws.send(json.dumps({"id": i, "method": met, "params": p}))
    t0 = time.time()
    while time.time() - t0 < 75:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        return "** " + str((e.get("exception") or {}).get("description", ""))[:200]
    return (res.get("result") or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
cmd("Page.reload", ignoreCache=True)
time.sleep(14)

print("=" * 84)
print("  (1) O `⊕` AO LADO DA CAPA")
print("=" * 84)
print("\n  1. a barra, com a musica a tocar:")
print("     " + str(ev(MEDIR)))

print("\n  2. e o `⊕` a ABRIR a lista:")
ev("(function(){ document.getElementById('player-add-playlist').click(); return 1; })()")
time.sleep(0.8)
print("     " + str(ev(MENU)))
ev("(function(){ document.getElementById('track-context-menu').hidden = true; return 1; })()")

print("\n  3. e a CURTIR num toque (o coracao):")
antes = ev("document.getElementById('player-favorite').getAttribute('aria-pressed')")
ev("(function(){ document.getElementById('player-favorite').click(); return 1; })()")
time.sleep(0.6)
depois = ev("document.getElementById('player-favorite').getAttribute('aria-pressed')")
print(f"     aria-pressed: {antes} -> {depois}   {'** CURTIU' if antes != depois else '** NAO mudou'}")
ev("(function(){ document.getElementById('player-favorite').click(); return 1; })()")

print("\n  --- PROVA NEGATIVA ---")
print("    - nao escolhi uma playlist de verdade (isso mexe nos dados do operador)")
print("    - e nao medi o `⊕` nos cartoes da lista, so na barra")
ws.close()
