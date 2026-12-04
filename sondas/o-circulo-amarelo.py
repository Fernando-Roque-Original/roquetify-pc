"""O `(5)` — O CIRCULO AMARELO QUE APARECE AO PASSAR O DEDO NA MUSICA.

***As palavras do operador:***
    "esse botao nas musicas ao passar o dedo que aparece ainda nao sei oq é e nao tem emoji"
***E o PRINT 4 mostra um circulo AMARELO grande sobre a capa.***

***E ele NAO SABE o que e*** - *logo a meta e: descobrir, e decidir (icone ou tirar).*

***Esta sonda: ***
    1. procura **todos** os elementos com fundo amarelo/ambar no cartao de faixa
    2. mede-os: o `rect`, o `border-radius`, a cor, e o `opacity`
    3. e diz QUAL deles esta a `0` (escondido ate o hover)
    4. e le o `content`/`aria-label`/`title` dele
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

CAÇA = """(function(){
  function amarelo(cor) {
    var m = String(cor).match(/rgba?\\(([^)]+)\\)/);
    if (!m) return false;
    var p = m[1].split(',').map(parseFloat);
    if (p.length > 3 && p[3] === 0) return false;
    var r = p[0], g = p[1], b = p[2];
    // **Amarelo/ambar: o vermelho e o verde altos, e o azul baixo - e o vermelho >= verde.**
    return r > 150 && g > 100 && b < 140 && r >= g && (r - b) > 60;
  }
  var out = { amarelos: [], suspeitos: [] };

  // **1. Tudo o que tem fundo amarelo, em todo o documento.**
  var todos = document.querySelectorAll('*');
  for (var i = 0; i < todos.length && out.amarelos.length < 20; i++) {
    var e = todos[i];
    var cs = getComputedStyle(e);
    var r = e.getBoundingClientRect();
    var fundoOk = amarelo(cs.backgroundColor);
    var corOk = amarelo(cs.color);
    var ps = null;
    // **E os pseudo-elementos, que e onde um circulo costuma viver.**
    try {
      var a = getComputedStyle(e, '::before');
      var d = getComputedStyle(e, '::after');
      if (amarelo(a.backgroundColor) || amarelo(d.backgroundColor)) {
        ps = { antes: a.backgroundColor, depois: d.backgroundColor,
               antesRaio: a.borderRadius, depoisRaio: d.borderRadius,
               antesTam: a.width + 'x' + a.height, antesConteudo: a.content };
        fundoOk = true;
      }
    } catch (err) {}
    if (!fundoOk && !corOk && !ps) continue;
    out.amarelos.push({
      quem: (e.id || e.className || e.tagName).toString().slice(0, 34),
      tag: e.tagName,
      rect: Math.round(r.width) + 'x' + Math.round(r.height),
      y: Math.round(r.y),
      fundo: cs.backgroundColor,
      cor: cs.color,
      raio: cs.borderRadius,
      opacity: cs.opacity,
      visibilidade: cs.visibility,
      display: cs.display,
      transform: cs.transform.slice(0, 30),
      pseudo: ps,
      texto: (e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 26),
      rotulo: e.getAttribute('aria-label') || e.getAttribute('title') || '(sem)'
    });
  }

  // **2. E os elementos do cartao de faixa que estao ESCONDIDOS, a espera do hover.**
  var cartao = document.querySelector('.track-row, .album-card, .result-card');
  if (cartao) {
    cartao.querySelectorAll('button, span, i, div').forEach(function(e, i){
      if (i > 14) return;
      var cs = getComputedStyle(e);
      var r = e.getBoundingClientRect();
      out.suspeitos.push({
        quem: (e.id || e.className || e.tagName).toString().slice(0, 30),
        rect: Math.round(r.width) + 'x' + Math.round(r.height),
        fundo: cs.backgroundColor,
        opacity: cs.opacity,
        raio: cs.borderRadius,
        rotulo: e.getAttribute('aria-label') || e.getAttribute('title') || '(sem)',
        texto: (e.textContent || '').trim().slice(0, 20)
      });
    });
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

# **Fico numa tela com faixas: a pesquisa.**
ev("""(function(){
  var c = document.getElementById('search-input');
  var f = document.getElementById('search-form');
  c.value = 'djonga';
  if (f.requestSubmit) f.requestSubmit();
  return 1;
})()""")
time.sleep(11)

print("=" * 104)
print("  (5) O CIRCULO AMARELO — o que e?")
print("=" * 104)
d = ev(CAÇA)
try:
    o = json.loads(d)
    am = o.get("amarelos") or []
    print(f"\n  --- ELEMENTOS AMARELOS/AMBAR: ** {len(am)} ** ---")
    print(f"  {'quem':34} {'rect':12} {'fundo':24} {'raio':10} {'opac':6} rotulo/texto")
    print("  " + "-" * 100)
    for a in am:
        ps = ""
        if a.get("pseudo"):
            ps = f"  pseudo: {a['pseudo'].get('antes')} / {a['pseudo'].get('depois')} raio={a['pseudo'].get('depoisRaio')}"
        print(f"  {a['quem']:34} {a['rect']:12} {str(a['fundo'])[:24]:24} {str(a['raio'])[:10]:10} "
              f"{a['opacity']:6} {a['rotulo'][:20]} | {a['texto'][:18]}")
        if ps:
            print(f"       {ps}")
    print(f"\n  --- E OS SUSPEITOS DO CARTAO ({len(o.get('suspeitos') or [])}) ---")
    for s in (o.get("suspeitos") or []):
        if s["opacity"] == "1" and "0, 0, 0, 0" in s["fundo"]:
            continue
        print(f"  {s['quem']:30} {s['rect']:12} fundo={str(s['fundo'])[:22]:24} opac={s['opacity']:6} "
              f"rotulo={s['rotulo'][:22]}")
except Exception as e:
    print("  ** " + str(e)[:120])
    print(str(d)[:1400])

print()
print("  --- PROVA NEGATIVA ---")
print("    - o meu teste de «amarelo» e uma heuristica de RGB: *pode apanhar laranja")
print("    - e nao forcei o `:hover`, que e onde o circulo aparece")
ws.close()
