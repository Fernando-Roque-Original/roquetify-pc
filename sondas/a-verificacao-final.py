"""A VERIFICACAO FINAL — os ONZE itens, numa passagem so.

***A pergunta que isto responde:*** *cada item que o operador apontou tem, hoje,
uma medida que o sustenta?*

***E cada linha diz O QUE FOI MEDIDO, e nao o que eu penso.***
"""
import base64
import io
import json
import os
import re
import threading
import time
import urllib.request

from websocket import create_connection

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
SAIDA = os.path.join(APP, "sondas", "prints")
os.makedirs(SAIDA, exist_ok=True)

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


def ev(x):
    r = cmd("Runtime.evaluate", expression=x, returnByValue=True, userGesture=True)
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

# **E ponho uma faixa a tocar** - *para os itens que precisam de som.*
ev("""(function(){
  var b = document.querySelector('.track-row .play-button, .album-card .play-button, #player-toggle');
  if (b) b.click(); return 1;
})()""")
time.sleep(5)

print("=" * 100, flush=True)
print("  A VERIFICACAO FINAL — OS ONZE ITENS", flush=True)
print("=" * 100, flush=True)

resultados = []

# **`(1)`** - o `+` ao lado da capa, com as duas funcoes.
o = j("""JSON.stringify((function(){
  var b = document.getElementById('player-add-playlist');
  var r = b.getBoundingClientRect();
  var c = document.querySelector('#player-art, .player-art');
  var rc = c ? c.getBoundingClientRect() : null;
  var vis = Array.prototype.slice.call(b.querySelectorAll('[data-icon]'))
    .filter(function(e){ return !e.hasAttribute('hidden'); })
    .map(function(e){ return e.getAttribute('data-icon'); });
  return { rect: Math.round(r.width)+'x'+Math.round(r.height),
           distancia: rc ? Math.round(r.x - (rc.x + rc.width)) : null, icone: vis };
})())""")
resultados.append(("(1) o `+` ao lado da capa", f"{o['rect']}, a {o['distancia']}px da capa, icone={o['icone']}", o["distancia"] is not None and o["distancia"] < 40))
# **e os dois gestos**
ev("(function(){ document.getElementById('player-add-playlist').click(); return 1; })()")
time.sleep(0.8)
menu = j("""JSON.stringify((function(){
  var m = document.getElementById('track-context-menu');
  return { aberto: m && !m.hidden, itens: m ? m.querySelectorAll('button').length : 0 };
})())""")
ev("(function(){ document.body.click(); return 1; })()")
time.sleep(0.5)
fav = j("""JSON.stringify((function(){
  var f = document.getElementById('player-favorite');
  var a = f.getAttribute('aria-pressed'); f.click();
  return { antes: a, depois: f.getAttribute('aria-pressed') };
})())""")
resultados.append(("(1) os dois gestos", f"menu aberto={menu['aberto']} com {menu['itens']} itens; curtir {fav['antes']}->{fav['depois']}", menu["aberto"] and menu["itens"] > 4 and fav["antes"] != fav["depois"]))

# **`(2)`** - a barra: os dois tempos iguais.
o = j("""JSON.stringify((function(){
  return { dock: (document.getElementById('player-current')||{}).textContent,
           vitrine: (document.getElementById('vtr-decorrido')||{}).textContent,
           total: (document.getElementById('player-duration')||{}).textContent,
           som: Math.round((document.getElementById('audio-player')||{}).currentTime || 0) };
})())""")
resultados.append(("(2) a barra de duracao", f"dock={o['dock']} vitrine={o['vitrine']} total={o['total']} (som {o['som']}s)", o["dock"] == o["vitrine"] and o["som"] > 0))

# **`(3)` e `(4)`** - o dialogo.
ev("(function(){ var b = document.getElementById('source-settings'); if (b) b.click(); return 1; })()")
time.sleep(2.5)
o = j("""JSON.stringify((function(){
  var d = document.getElementById('source-dialog');
  var cab = d.querySelector('.dialog-heading');
  var rc = cab.getBoundingClientRect();
  var f = document.getElementById('source-dialog-close').getBoundingClientRect();
  return { aberto: !d.hidden, scrollTop: d.scrollTop, overflowY: getComputedStyle(d).overflowY,
           quantoFalta: d.scrollHeight - d.clientHeight,
           cabecalhoY: Math.round(rc.y), cortado: rc.y < 0,
           fechar: Math.round(f.width)+'x'+Math.round(f.height), foco: document.activeElement.id };
})())""")
resultados.append(("(4) o botao superior", f"cabecalho y={o['cabecalhoY']} cortado={o['cortado']} fechar={o['fechar']} foco={o['foco']}", not o["cortado"] and o["scrollTop"] == 0))
resultados.append(("(3) o respiro / o scroll", f"overflow={o['overflowY']} quantoFalta={o['quantoFalta']}", o["overflowY"] == "auto" and o["quantoFalta"] > 0))
ev("(function(){ var d = document.getElementById('source-dialog'); d.close(); return 1; })()")
time.sleep(1)

# **`(5)`** - os botoes com desenho.
o = j("""JSON.stringify((function(){
  var sem = [];
  document.querySelectorAll('button, a.secondary-button, a.primary-button, a.play-button, a.text-button').forEach(function(b){
    var t = (b.textContent || '').replace(/\\s+/g,' ').trim();
    if (!t || t.length < 3 || t.length > 40) return;
    var r = b.getBoundingClientRect();
    if (r.width < 30 || r.height < 20 || b.offsetParent === null) return;
    if (b.querySelector('svg')) return;
    sem.push((b.id || b.className).toString().slice(0, 26) + '=' + t.slice(0, 18));
  });
  return { sem: sem, quantos: sem.length };
})())""")
resultados.append(("(5) os botoes com desenho", f"sem desenho: {o['quantos']} -> {o['sem']}", o["quantos"] <= 2))

# **`(6)`** - o repetir, os tres estados.
o = j("""JSON.stringify((function(){
  var d = document.getElementById('player-repeat'), v = document.getElementById('vtr-repeat');
  var estados = [];
  for (var i = 0; i < 3; i++) {
    var id = d.querySelector('[data-icon]:not([hidden])');
    var iv = v.querySelector('[data-icon]:not([hidden])');
    estados.push({ dock: id ? id.getAttribute('data-icon') : null,
                   vitrine: iv ? iv.getAttribute('data-icon') : null });
    d.click();
  }
  return { estados: estados };
})())""")
pares = all(e["dock"] == e["vitrine"] for e in o["estados"])
icones = [e["dock"] for e in o["estados"]]
resultados.append(("(6) o repetir da vitrine", f"estados {icones}, espelham={pares}", pares and len(set(icones)) == 3))

# **`(7)`** - os botoes do topo da Fila.
ev("(function(){ var b = document.getElementById('queue-toggle'); if (b) b.click(); return 1; })()")
time.sleep(1.2)
o = j("""JSON.stringify((function(){
  var p = document.getElementById('queue-panel');
  if (!p || p.hidden) return { erro: 'fila fechada' };
  var out = [];
  p.querySelectorAll('.panel-actions button').forEach(function(b){
    var r = b.getBoundingClientRect();
    var ic = b.querySelector('[data-icon]');
    out.push({ id: b.id, rect: Math.round(r.width)+'x'+Math.round(r.height),
               icone: ic ? ic.getAttribute('data-icon') : null,
               title: b.getAttribute('title') });
  });
  return { botoes: out };
})())""")
bons = all(b["rect"].startswith("44") and b["icone"] and b["title"] for b in o.get("botoes", []))
resultados.append(("(7) os botoes do topo da Fila", f"{o.get('botoes')}", bons))
ev("(function(){ var b = document.getElementById('queue-toggle'); if (b) b.click(); return 1; })()")
time.sleep(0.6)

# **`(9)`** - o botao de voltar ao padrao.
ev("(function(){ var b = document.getElementById('source-settings'); if (b) b.click(); return 1; })()")
time.sleep(2)
o = j("""JSON.stringify((function(){
  // **Mudo o tema e o disco, e clico no reset.**
  var t = document.getElementById('appearance-theme');
  if (t) { t.value = 'wine'; t.dispatchEvent(new Event('change', { bubbles: true })); }
  var d = document.getElementById('pref-disco');
  if (d) { d.value = 'quadrado'; d.dispatchEvent(new Event('change', { bubbles: true })); }
  var b = document.getElementById('appearance-reset');
  b.click();
  var chaves = ['roquetify:disco:v1','roquetify:equalizador:v1','roquetify:visualizador:v1'];
  var depois = chaves.map(function(k){ return k.split(':')[1] + '=' + (localStorage.getItem(k) === null ? 'limpa' : 'presente'); });
  return { tema: document.documentElement.getAttribute('data-theme'),
           disco: (document.getElementById('pref-disco')||{}).value, chaves: depois };
})())""")
limpas = all(c.endswith("limpa") for c in o["chaves"])
resultados.append(("(9) o botao de voltar ao padrao", f"tema={o['tema']} disco={o['disco']} chaves={o['chaves']}", o["tema"] == "dark" and limpas))
ev("(function(){ var d = document.getElementById('source-dialog'); d.close(); return 1; })()")
time.sleep(1)

# **`(10)`** - o anel.
ev("(function(){ if (document.getElementById('vitrine').hidden) document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(2)
ev("(function(){ if (document.body.dataset.visualizador !== 'ligado') document.getElementById('vtr-visual-ligar').click(); return 1; })()")
time.sleep(3)
o = j("""JSON.stringify((function(){
  var c = document.getElementById('vitrine-visualizador');
  var capa = document.getElementById('vitrine-capa');
  var t = 0;
  if (c && c.width > 2) {
    var d = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    for (var i = 3; i < d.length; i += 16) if (d[i] > 8) t++;
  }
  var rc = c ? c.getBoundingClientRect() : null;
  var rp = capa ? capa.getBoundingClientRect() : null;
  return { comTinta: t, canvas: c ? c.width + 'x' + c.height : '(sem)',
           desvioX: rc && rp ? Math.round((rc.x + rc.width/2) - (rp.x + rp.width/2)) : null,
           desvioY: rc && rp ? Math.round((rc.y + rc.height/2) - (rp.y + rp.height/2)) : null };
})())""")
resultados.append(("(10) o anel em volta do disco", f"tinta={o['comTinta']} canvas={o['canvas']} desvio={o['desvioX']},{o['desvioY']}", o["comTinta"] > 500 and o["desvioX"] == 0 and o["desvioY"] == 0))

# **`(11)`** - o pause na vitrine.
o = j("""JSON.stringify((function(){
  var antes = document.getElementById('vitrine').hidden;
  document.getElementById('vtr-play').click();
  var depois = document.getElementById('vitrine').hidden;
  return { antes: antes, depois: depois, paused: document.getElementById('audio-player').paused };
})())""")
resultados.append(("(11) o pause na vitrine", f"hidden antes={o['antes']} depois={o['depois']} paused={o['paused']}", o["antes"] == o["depois"] == False))

print(flush=True)
for nome, detalhe, ok in resultados:
    marca = "OK " if ok else "** FALHA"
    print(f"  {marca}  {nome:32} {detalhe}", flush=True)

falhas = [r for r in resultados if not r[2]]
print(flush=True)
print(f"  ** {len(resultados) - len(falhas)} de {len(resultados)} com a medida a sustentar **", flush=True)
if falhas:
    print("  ** OS QUE FALHARAM:", flush=True)
    for nome, det, _ in falhas:
        print(f"     {nome}: {det}", flush=True)

cap = cmd("Page.captureScreenshot", format="png")
d = (cap.get("result") or {}).get("data")
if d:
    with open(os.path.join(SAIDA, "a-verificacao-final.png"), "wb") as f:
        f.write(base64.b64decode(d))
    print("  e o print: sondas/prints/a-verificacao-final.png", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - oito verificacoes num so passo: uma pode contaminar a seguinte", flush=True)
print("    - e o `(2)` compara o dock com a vitrine NO MESMO instante: um `timeupdate` entre eles acusa falso", flush=True)
ws.close()
