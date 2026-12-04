"""O `(10)` — O ANEL DO EQUALIZADOR EM VOLTA DO DISCO, na vitrine.

***As palavras do operador:***
    "na vitrine ainda nao vejo as opçoes de aparecer o equalizador em volta do disco,
     tipo assim foto 7"
***E o PRINT 7 mostra um ANEL de barras em volta de um circulo.***

***E eu ja medi que os controlos EXISTEM:***
    #vtr-visual-ligar / 'estilo' / 'forma' / 'sensibilidade'

***Logo a pergunta e: ***o anel DESENHA-SE?*****

***Esta sonda:***
    1. abre a vitrine
    2. liga o visualizador, e poe-no em `circular`
    3. ** e procura o elemento que DESENHA as barras **
    4. e mede: o tamanho, a posicao em relacao ao disco, e se tem filhos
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
print("  o DISCO pede: " + json.dumps(dict(re.findall(r"(styles\.css|app\.js|theme\.css)\?v=(\d+)", h))))

MEDIR = """(function(){
  var v = document.getElementById('vitrine');
  if (!v || v.hidden) return JSON.stringify({ erro: 'a vitrine esta FECHADA' });

  var disco = document.querySelector('#vitrine .vtr-disco, #vitrine [class*=disco], #vitrine canvas');
  var out = {
    vitrineAberta: true,
    // **O que o `body` diz sobre o visualizador.**
    dataVisualizador: document.body.dataset.visualizador || '(sem)',
    dataDisco: document.body.dataset.disco || '(sem)',
    // **E os controlos da vitrine.**
    controlos: {},
    // **E o desenho.**
    desenho: null,
    canvas: []
  };
  ['vtr-visual-ligar','vtr-visual-estilo','vtr-visual-forma','vtr-visual-sensibilidade'].forEach(function(id){
    var e = document.getElementById(id);
    if (!e) { out.controlos[id] = '(sem)'; return; }
    out.controlos[id] = e.type === 'checkbox' ? (e.checked ? 'sim' : 'nao') : (e.value || '(vazio)');
  });
  // **Todos os canvas da vitrine, e o que eles medem.**
  v.querySelectorAll('canvas').forEach(function(c, i){
    var r = c.getBoundingClientRect();
    out.canvas.push({
      i: i,
      id: c.id || c.className || '(sem)',
      rect: Math.round(r.width) + 'x' + Math.round(r.height),
      y: Math.round(r.y), x: Math.round(r.x),
      visivel: r.width > 2 && r.height > 2,
      opacity: getComputedStyle(c).opacity,
      display: getComputedStyle(c).display
    });
  });
  // **E o elemento do anel, se existir.**
  ['vtr-anel','vtr-visualizador','vtr-visual','anel-do-equalizador'].forEach(function(id){
    var e = document.getElementById(id) || document.querySelector('.' + id);
    if (!e) { return; }
    var r = e.getBoundingClientRect();
    out.desenho = {
      id: id,
      rect: Math.round(r.width) + 'x' + Math.round(r.height),
      visivel: r.width > 2 && r.height > 2,
      filhos: e.children.length,
      display: getComputedStyle(e).display,
      opacity: getComputedStyle(e).opacity
    };
  });
  // **E a posicao do disco, para comparar.**
  var d = document.querySelector('#vitrine .vtr-capa, #vitrine img, #vitrine .vtr-disco');
  if (d) {
    var rd = d.getBoundingClientRect();
    out.disco = { quem: (d.id || d.className || d.tagName).toString().slice(0, 30),
                  rect: Math.round(rd.width) + 'x' + Math.round(rd.height),
                  y: Math.round(rd.y), x: Math.round(rd.x) };
  }
  return JSON.stringify(out, null, 1);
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
time.sleep(15)

print("  1. a abrir a vitrine:")
print("     " + str(ev("(function(){ if (document.getElementById('vitrine').hidden) "
                        "document.getElementById('vitrine-toggle').click(); return 1; })()")))
time.sleep(2)

print("\n  2. o estado, ANTES de ligar o visualizador:")
print(str(ev(MEDIR)))

print("\n  3. e agora LIGO o visualizador, pelo controlo da vitrine:")
print("     " + str(ev("""(function(){
  var b = document.getElementById('vtr-visual-ligar');
  if (!b) return '** nao ha controlo';
  b.click();
  return 'cliquei · agora aria-pressed=' + b.getAttribute('aria-pressed');
})()""")))
time.sleep(1.5)
print("     e o estado: " + str(ev("JSON.stringify({visualizador: document.body.dataset.visualizador, "
                                     "disco: document.body.dataset.disco})")))

print("\n  4. e depois de ligado:")
print(str(ev(MEDIR)))

print("\n  5. e ponho o estilo em `circular`, que e o do print:")
print("     " + str(ev("""(function(){
  var s = document.getElementById('vtr-visual-estilo');
  if (!s) return '** nao ha controlo';
  s.value = 'circular';
  s.dispatchEvent(new Event('change', { bubbles: true }));
  return 'estilo -> ' + s.value;
})()""")))
time.sleep(1.5)
print("     e o estado: " + str(ev("JSON.stringify({visualizador: document.body.dataset.visualizador, "
                                     "disco: document.body.dataset.disco})")))

print()
print("  --- PROVA NEGATIVA ---")
print("    - nao olhei para o print do operador: medi o DOM")
print("    - e o `canvas` so aparece se a musica estiver a tocar")
ws.close()
