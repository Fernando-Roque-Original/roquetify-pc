"""A VERIFICACAO DOS SEIS — *numa passagem so, e com o resultado de cada um.*

***E desta vez eu separo os passos, por causa do erro `#49`:***
    *a verificacao final da lista anterior deu duas falhas, e as duas eram da SONDA -
     *porque o `(9)` mudou o disco e o `(10)` mediu um canvas escondido.*

***Logo aqui, o que precisa de um estado proprio, e posto ANTES de ser medido.***
"""
import io
import json
import os
import re
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
h = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
versoes = dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))
print("  o DISCO pede: " + json.dumps(versoes), flush=True)

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=60,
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
    while time.time() - t0 < 60:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(x, esperar=False):
    """***E o `esperar` e o erro `#57`:*** *sem `awaitPromise` o `ev()` devolve o
    `Promise` como se fosse o valor - *e o `caches.keys()` deu «vazio».*"""
    p = {"expression": x, "returnByValue": True, "userGesture": True}
    if esperar:
        p["awaitPromise"] = True
    r = cmd("Runtime.evaluate", **p)
    res = r.get("result") or {}
    if res.get("exceptionDetails"):
        e = res["exceptionDetails"]
        raise RuntimeError(str((e.get("exception") or {}).get("description", ""))[:110])
    if "value" not in (res.get("result") or {}):
        raise RuntimeError("sem valor")
    return res["result"]["value"]


def j(x):
    v = ev(x)
    return json.loads(v) if isinstance(v, str) else v


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
cmd("Page.reload", ignoreCache=True)
time.sleep(9)

print("=" * 100, flush=True)
print("  A VERIFICACAO DOS SEIS", flush=True)
print("=" * 100, flush=True)

res = []

# **As versoes batem?**
pag = j("""JSON.stringify(Array.prototype.slice.call(
  document.querySelectorAll('link[href*=styles], script[src*=app]')).map(function(e){
    return (e.href || e.src).split('/').pop(); }))""")
batem = all(any(v in p for p in pag) for v in ("styles.css?v=" + versoes["styles.css"], "app.js?v=" + versoes["app.js"]))
res.append(("as versoes da pagina vs o disco", f"{pag}", batem))

# **Som a tocar, para o dock acordar - e o `(1)`.**
ev("""(function(){
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (b) b.click(); return 1;
})()""")
time.sleep(5)

o = j("""JSON.stringify((function(){
  var d = document.getElementById('player-dock');
  var np = d.querySelector('.now-playing');
  var t = document.getElementById('player-title');
  var svg = document.querySelector('.play-button > svg, .primary-button > svg');
  return { dockH: Math.round(d.getBoundingClientRect().height),
           linhas: getComputedStyle(np).gridTemplateRows,
           tituloW: Math.round(t.getBoundingClientRect().width),
           cortado: t.scrollWidth > t.clientWidth,
           icone: svg ? Math.round(svg.getBoundingClientRect().width) : 0 };
})())""")
res.append(("(1) o dock", f"altura {o['dockH']} · linhas {o['linhas']} · titulo {o['tituloW']}", o["dockH"] <= 100 and o["linhas"].count("px") == 1 and not o["cortado"]))

# **(3) os icones de accao — e este passo tem de correr no INICIO.**
# ***O erro `#59`: ele corria na Biblioteca, onde o unico botao com `svg` e o
# `.text-button` de `16px`, e reportava `0px`.***
# ***A regra: cada item mede-se com o ESTADO que ele precisa.***
o = j("""JSON.stringify((function(){
  var por = {};
  document.querySelectorAll('.play-button, .primary-button, .secondary-button, .text-button').forEach(function(b){
    var s = b.querySelector('svg');
    if (!s) return;
    if (b.getBoundingClientRect().width < 20) return;
    var px = Math.round(s.getBoundingClientRect().width) + 'px';
    por[b.classList.contains('text-button') ? 'pequeno' : 'grande'] = px;
  });
  return por;
})())""")
res.append(("(3) os icones de accao",
            f"os grandes {o.get('grande', '(nenhum)')} · o `.text-button` {o.get('pequeno', '(nenhum)')}",
            o.get("grande") == "18px"))

# **(2) o dialogo de importar.**
ev("(function(){ location.hash = '#/library'; return 1; })()")
time.sleep(2.5)
ev("(function(){ document.getElementById('playlist-import-open').click(); return 1; })()")
time.sleep(2)
o = j("""JSON.stringify((function(){
  var d = document.getElementById('playlist-import-dialog');
  if (!d || !d.open) return { erro: 'nao abriu' };
  var p = d.querySelector('p');
  var cs = p ? getComputedStyle(p) : null;
  var canc = document.getElementById('playlist-import-cancel');
  var ins = document.getElementById('playlist-import-inspect');
  var rc = canc ? canc.getBoundingClientRect() : null;
  var ri = ins ? ins.getBoundingClientRect() : null;
  return { maxWidth: cs ? cs.maxWidth : '(sem)',
           largura: p ? Math.round(p.getBoundingClientRect().width) : 0,
           paddingCancelar: canc ? getComputedStyle(canc).padding : '(sem)',
           espacoNoRodape: rc && ri ? Math.round(rc.x - (ri.x + ri.width)) : '(sem)' };
})())""")
res.append(("(2) o importar playlist", f"maxWidth {o.get('maxWidth')} · texto {o.get('largura')}px · rodape {o.get('espacoNoRodape')}px · padding {o.get('paddingCancelar')}",
            str(o.get("maxWidth", "")).startswith("500" ) and o.get("espacoNoRodape") == 10))
ev("(function(){ document.getElementById('playlist-import-dialog').close(); return 1; })()")
time.sleep(1)

# **(4) o botao de redefinir.**
ev("(function(){ document.getElementById('source-settings').click(); return 1; })()")
time.sleep(2.5)
o = j("""JSON.stringify((function(){
  var b = document.getElementById('appearance-reset');
  var d = document.getElementById('source-dialog');
  var r = b.getBoundingClientRect();
  var rd = d.getBoundingClientRect();
  var ic = b.querySelector('[data-icon]');
  /* **A galeria: o WRAPPER `.tema-galeria`, e nao o `#tema-galeria`** - *o `#tema-galeria`
     existe no HTML e nao no DOM, e foi isso que deu «antesDoTema: False» (o erro `#58`). */
  var g = document.querySelector('.tema-galeria');
  var rg = g ? g.getBoundingClientRect() : null;
  return { texto: (b.textContent||'').trim(), y: Math.round(r.y),
           foraDaCaixa: r.y > rd.y + rd.height,
           icone: ic ? ic.getAttribute('data-icon') : '(sem)',
           galeriaY: rg ? Math.round(rg.y) : null,
           antesDoTema: rg ? r.y < rg.y : null };
})())""")
res.append(("(4) o botao de redefinir",
            f"«{o['texto']}» y {o['y']} < galeria {o['galeriaY']} · icone {o['icone']} · foraDaCaixa {o['foraDaCaixa']}",
            not o["foraDaCaixa"] and o["antesDoTema"] is True and o["icone"] == "voltar"))
ev("(function(){ document.getElementById('source-dialog').close(); return 1; })()")
time.sleep(1)

# **(5) o equalizador - e o disco tem de estar REDONDO, por causa do `#49`.**
ev("(function(){ if (document.getElementById('vitrine').hidden) document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)
ev("(function(){ if (document.body.dataset.visualizador !== 'ligado') document.getElementById('vtr-visual-ligar').click(); return 1; })()")
time.sleep(1.5)
ev("""(function(){ var b = document.getElementById('vtr-disco');
  for (var i = 0; i < 4 && document.body.dataset.disco !== 'redondo'; i++) b.click(); return 1; })()""")
time.sleep(3)
antes = j("""JSON.stringify((function(){
  var c = document.getElementById('vitrine-visualizador');
  var d = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  var n = 0; for (var i = 3; i < d.length; i += 4) if (d[i] > 8) n++;
  return { pintados: n, display: getComputedStyle(c).display,
           estilo: (document.getElementById('vtr-visual-estilo').textContent||'').trim() };
})())""")
ev("(function(){ document.getElementById('vtr-visual-estilo').click(); return 1; })()")
time.sleep(2.5)
depois = j("""JSON.stringify((function(){
  var c = document.getElementById('vitrine-visualizador');
  var d = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  var n = 0; for (var i = 3; i < d.length; i += 4) if (d[i] > 8) n++;
  return { pintados: n, estilo: (document.getElementById('vtr-visual-estilo').textContent||'').trim() };
})())""")
res.append(("(5) o equalizador", f"«{antes['estilo']}» {antes['pintados']} -> «{depois['estilo']}» {depois['pintados']}",
            antes["pintados"] != depois["pintados"] and antes["display"] != "none"))

# **(6) o download de cache.**
# ***E aqui o `esperar=True` e obrigatorio*** - *sem ele, o `ev()` devolve o `Promise`
# e a leitura da «vazio» (o erro `#57`).*
o = ev("""caches.keys().then(function(nomes){
  return Promise.all(nomes.map(function(n){
    return caches.open(n).then(function(c){ return c.keys().then(function(k){
      return { cache: n, quantos: k.length };
    }); });
  })).then(function(x){ return JSON.stringify(x); });
})""", esperar=True)
o = json.loads(o) if isinstance(o, str) else o
audio = next((c for c in o if "audio" in c["cache"]), None)
res.append(("(6) o download de cache", " · ".join(f"{c['cache']}({c['quantos']})" for c in o),
            audio is not None and audio["quantos"] >= 1))

print(flush=True)
for nome, detalhe, ok in res:
    print(f"  {'OK ' if ok else '** FALHA'}  {nome:30} {detalhe}", flush=True)

falhas = [r for r in res if not r[2]]
print(flush=True)
print(f"  ** {len(res) - len(falhas)} de {len(res)} com a medida a sustentar **", flush=True)
for nome, det, _ in falhas:
    print(f"     ** {nome}: {det}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o `(5)` depende do disco estar em `redondo`: se nao estiver, o canvas fica escondido (o `#49`)", flush=True)
print("    - e o `(2)` mede o PRIMEIRO `p` do dialogo, nao todos", flush=True)
ws.close()
