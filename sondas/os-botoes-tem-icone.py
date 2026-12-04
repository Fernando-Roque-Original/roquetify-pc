"""O `(5)` MEDIDO — os botoes de accao TEM icone desenhado?

***O erro de instrumento `#12`:***

    eu media a **COR** do botao amarelo, e o defeito era a **FALTA DE ICONE**.

> ***"O instrumento olhava para o sitio errado. *A pergunta certa nao e «que cor
> tem», e «tem `<svg>` dentro?»."***

***Esta sonda conta os `<svg data-icon>` em cada botao de accao, e diz o que cada um mostra.***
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

CONTAR = """(function(){
  var out = { botoes: [], semIcone: [] };
  // **Todos os botoes de accao: os `play-button` e os `secondary-button`.**
  document.querySelectorAll('.play-button, .secondary-button, .card-actions button, .card-actions a')
    .forEach(function(b, i){
      if (i > 20) return;
      var r = b.getBoundingClientRect();
      var svg = b.querySelector('svg[data-icon], svg');
      var texto = (b.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 26);
      var ficha = {
        quem: (b.id || b.className || b.tagName).toString().slice(0, 28),
        rect: Math.round(r.width) + 'x' + Math.round(r.height),
        visivel: r.width > 2 && r.height > 2,
        texto: texto,
        temSvg: !!svg,
        icone: svg ? (svg.getAttribute('data-icon') || '(sem data-icon)') : '(NENHUM)',
        viewBox: svg ? svg.getAttribute('viewBox') : '',
        bbox: null,
        corta: null,
        rotulo: b.getAttribute('aria-label') || '(sem)',
        titulo: b.getAttribute('title') || '(sem)'
      };
      // **E o desenho cabe na caixa?** *Foi o defeito da perninha.*
      if (svg) {
        try {
          var bb = svg.getBBox();
          ficha.bbox = [Math.round(bb.x), Math.round(bb.y),
                        Math.round(bb.width), Math.round(bb.height)].join(',');
          var p = String(ficha.viewBox).split(/\\s+/).map(Number);
          if (p.length === 4) {
            ficha.corta = (bb.x < p[0] - 0.5) || (bb.y < p[1] - 0.5) ||
                          (bb.x + bb.width > p[0] + p[2] + 0.5) ||
                          (bb.y + bb.height > p[1] + p[3] + 0.5) ? '** SIM' : 'nao';
          }
        } catch (e) { ficha.bbox = '** erro'; }
      }
      out.botoes.push(ficha);
      if (!svg) out.semIcone.push(texto || ficha.quem);
    });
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

ev("""(function(){
  var c = document.getElementById('search-input');
  var f = document.getElementById('search-form');
  c.value = 'djonga';
  if (f.requestSubmit) f.requestSubmit();
  return 1;
})()""")
time.sleep(11)

print("=" * 104)
print("  (5) OS BOTOES DE ACCAO — TEM ICONE?")
print("=" * 104)
d = ev(CONTAR)
try:
    o = json.loads(d)
    bs = o.get("botoes") or []
    print(f"\n  --- BOTOES DE ACCAO: ** {len(bs)} ** ---")
    print(f"  {'quem':30} {'rect':10} {'visivel':8} {'icone':16} {'bbox':18} corta   texto")
    print("  " + "-" * 100)
    vistos = set()
    for b in bs:
        chave = (b["quem"], b["texto"], b["icone"])
        if chave in vistos:
            continue
        vistos.add(chave)
        print(f"  {b['quem']:30} {b['rect']:10} {str(b['visivel']):8} {str(b['icone'])[:16]:16} "
              f"{str(b['bbox'] or ''):18} {str(b['corta'] or ''):8} {b['texto'][:20]}")
    sem = o.get("semIcone") or []
    print(f"\n  ** BOTOES SEM NENHUM SVG: {len(sem)} **")
    for s in sem[:10]:
        print(f"     {s}")
except Exception as e:
    print("  ** " + str(e)[:120])
    print(str(d)[:1200])

print()
print("  --- PROVA NEGATIVA ---")
print("    - so os botoes `.play-button`/`.secondary-button` e os das accoes de cartao")
print("    - e nao testei o hover (o botao pode ganhar o icone so no hover)")
ws.close()
