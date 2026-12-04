"""OS TRES, MEDIDOS DE UMA VEZ — o `#vtr-play`, o fecho, e o anel.

***As palavras do operador:***
    1. "estado do player nao se iguala a estado do player dentro da vitrine mesmo com
        a musica pausada la aparece para pausar"
    2. "ao tentar pausar ou despausar a musica pella vitrine ela fecha, e volta pro home"
    3. "ainda nao vejo os equalizadores e opçao de ligar ou desligar eles foto 3"

> ***"O `#vtr-play` e o BOTAO da vitrine — e se ele so CLICA o do dock, herda a
> ACCAO e nao o ESTADO."***

***Esta sonda mede os tres sintomas, e o que os causa.***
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
V_APP = (re.search(r"app\.js\?v=(\d+)", h) or [None, "?"])[1]

ESTADO = """(function(){
  function svgVisivel(id) {
    var b = document.getElementById(id);
    if (!b) return '(sem botao)';
    var svgs = b.querySelectorAll('svg');
    var mostrados = [];
    for (var i = 0; i < svgs.length; i++) {
      var s = svgs[i];
      var r = s.getBoundingClientRect();
      var cs = getComputedStyle(s);
      if (r.width > 0 && cs.display !== 'none' && cs.visibility !== 'hidden') {
        var m = s.querySelector('path[data-icon]');
        mostrados.push(m ? m.getAttribute('data-icon') : 'svg' + i);
      }
    }
    return mostrados.join(',') || '(nenhum)';
  }
  return JSON.stringify({
    hash: location.hash,
    vitrineAberta: !document.getElementById('vitrine').hidden,
    dock: {
      rotulo: document.getElementById('player-toggle').getAttribute('aria-label'),
      svg: svgVisivel('player-toggle')
    },
    vitrine: {
      rotulo: document.getElementById('vtr-play').getAttribute('aria-label'),
      svg: svgVisivel('vtr-play'),
      existe: !!document.getElementById('vtr-play')
    },
    // **O anel do equalizador: o que existe e o que se ve.**
    anel: {
      temLigar: !!document.getElementById('vtr-visual-ligar'),
      ligado: (document.getElementById('vtr-visual-ligar') || {}).checked ?? null,
      temEstilo: !!document.getElementById('vtr-visual-estilo'),
      temForma: !!document.getElementById('vtr-visual-forma'),
      temSens: !!document.getElementById('vtr-visual-sensibilidade'),
      canvas: document.querySelectorAll('canvas').length,
      corpoDisco: document.body.dataset.disco || '(sem)',
      visualNo: (function(){
        try { return JSON.parse(localStorage.getItem('roquetify:visualizador:v1') || 'null'); }
        catch (e) { return 'erro'; }
      })()
    }
  });
})()"""

alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list", timeout=8).read())
alvo = next(a for a in alvos if a.get("type") == "page" and "sw.js" not in (a.get("url") or ""))
ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=90,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
n = [0]
resp = {}
logs = []


def ler():
    while True:
        try:
            m = json.loads(ws.recv())
        except Exception:
            return
        if "id" in m:
            resp[m["id"]] = m
        elif m.get("method") == "Runtime.exceptionThrown":
            d = ((m.get("params") or {}).get("exceptionDetails") or {})
            logs.append(str(d.get("text"))[:120] + " " +
                        str((d.get("exception") or {}).get("description"))[:160])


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
        return "** " + str((e.get("exception") or {}).get("description", ""))[:220]
    return (res.get("result") or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
r = cmd("Browser.getWindowForTarget")
wid = (r.get("result") or {}).get("windowId")
if wid:
    cmd("Browser.setWindowBounds", windowId=wid, bounds={"windowState": "normal"})
    time.sleep(2)
cmd("Page.bringToFront")
print(f"  o index.html pede: app.js?v={V_APP}")
cmd("Page.reload", ignoreCache=True)
time.sleep(14)

print()
print("=" * 84)
print("  (1) O ESTADO NAO SE IGUALA — e (2) PAUSAR FECHA")
print("=" * 84)

ev("(function(){ location.hash = '#/home'; return 1; })()")
time.sleep(3)
print()
print("  A. com a vitrine FECHADA")
print("     " + str(ev(ESTADO)))

ev("(function(){ document.getElementById('vitrine-toggle').click(); return 1; })()")
time.sleep(3)
print()
print("  B. com a vitrine ABERTA (e a tocar)")
print("     " + str(ev(ESTADO)))

# **E agora o clique no play DA VITRINE — que e o defeito (2).**
print()
print("  C. a clicar no `#vtr-play` DA VITRINE")
ev("(function(){ var b = document.getElementById('vtr-play'); b.click(); return b.getAttribute('aria-label'); })()")
time.sleep(3)
print("     " + str(ev(ESTADO)))

print()
print("  D. e outra vez, para despausar")
ev("(function(){ var b = document.getElementById('vtr-play'); if (b) b.click(); return 1; })()")
time.sleep(3)
print("     " + str(ev(ESTADO)))

print()
print("=" * 84)
print("  (3) O ANEL DO EQUALIZADOR")
print("=" * 84)
print("     " + str(ev("""JSON.stringify({
  ligarExiste: !!document.getElementById('vtr-visual-ligar'),
  ligado: (document.getElementById('vtr-visual-ligar') || {}).checked ?? null,
  estilos: (function(){ var s = document.getElementById('vtr-visual-estilo');
    return s ? [].map.call(s.options, function(o){ return o.value; }).join(',') : '(sem)'; })(),
  formas: (function(){ var s = document.getElementById('vtr-visual-forma');
    return s ? [].map.call(s.options, function(o){ return o.value; }).join(',') : '(sem)'; })(),
  canvasNoDOM: document.querySelectorAll('canvas').length,
  campoFluido: (function(){
    // **O campo fluido e o desenho em volta do disco.**
    for (var i = 0; i < document.body.children.length; i++) {
      var c = document.body.children[i];
      if (c.id && c.id.indexOf('fluido') >= 0) return c.id + ' ' +
        (c.querySelector('canvas') ? 'tem canvas' : '** sem canvas');
    }
    return '(nao achei)';
  })(),
  bodyDisco: document.body.dataset.disco || '(sem)',
  visual: (function(){ try { return localStorage.getItem('roquetify:visualizador:v1'); }
                       catch (e) { return 'erro'; } })()
})""")))

print()
if logs:
    print(f"  ** {len(logs)} excecao(oes) na consola:")
    for l in logs[-6:]:
        print("     " + l)
else:
    print("  ** 0 excecoes na consola **")

print()
print("  --- PROVA NEGATIVA ---")
print("    - nao medi o `(6)` do repetir, nem o `+` da capa, nesta ronda")
print("    - e so o tema Escuro, em 1920x1009")
ws.close()
