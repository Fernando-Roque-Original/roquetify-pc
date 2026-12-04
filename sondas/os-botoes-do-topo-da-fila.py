"""O `(7)` — OS BOTOES DO TOPO DA FILA, que o operador nao sabe o que sao.

***As palavras dele:***
    "na fila nao sei oq significam aqueles botoes la em cima"
***E o PRINT 6 mostra TRES coisas circuladas: uma seta/?, uma seta, e um quadrado.***

***A meta e simples e exigente:*** *cada um com `title` (o rato) e um rotulo visivel,
ou icones claros.*

***Esta sonda: ***
    1. abre a Fila
    2. lista TODOS os controlos do topo dela, um a um
    3. e diz, para cada um: o `title`, o `aria-label`, o texto, e o icone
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
  var f = document.getElementById('queue-panel') || document.querySelector('.queue-panel');
  if (!f) return JSON.stringify({ erro: 'nao ha painel de fila' });
  if (f.hidden) return JSON.stringify({ erro: 'a fila esta FECHADA', id: f.id || f.className });

  var r = f.getBoundingClientRect();
  var out = {
    painel: { rect: Math.round(r.width) + 'x' + Math.round(r.height),
              y: Math.round(r.y), hidden: f.hidden },
    // **O TOPO: o cabecalho, e a primeira faixa.**
    topo: [],
    todos: []
  };
  // **Tudo o que e clicavel dentro do painel, com a posicao.**
  f.querySelectorAll('button, select, input, a, [role=button]').forEach(function(e, i){
    if (i > 20) return;
    var cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    var rr = e.getBoundingClientRect();
    var svg = e.querySelector('svg');
    var ficha = {
      quem: (e.id || e.className || e.tagName).toString().slice(0, 30),
      tag: e.tagName + (e.type ? ':' + e.type : ''),
      rect: Math.round(rr.width) + 'x' + Math.round(rr.height),
      y: Math.round(rr.y), x: Math.round(rr.x),
      texto: (e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 24),
      title: e.getAttribute('title') || '** SEM TITLE **',
      aria: e.getAttribute('aria-label') || '** SEM ARIA **',
      pressed: e.getAttribute('aria-pressed') || '',
      icone: svg ? (svg.getAttribute('data-icon') || '(svg sem data-icon)') : '** SEM SVG **',
      visivel: rr.width > 2 && rr.height > 2
    };
    out.todos.push(ficha);
    // **O topo: os que estao nos primeiros 90px do painel.**
    if (rr.y - r.y < 90) out.topo.push(ficha);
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

print("\n  a abrir a Fila, pelo botao que o operador usa:")
print("    " + str(ev("""(function(){
  var b = document.getElementById('queue-toggle');
  if (!b) return '** nao ha #queue-toggle';
  b.click();
  return 'cliquei';
})()""")))
time.sleep(1.2)

print("=" * 108)
print("  (7) OS BOTOES DO TOPO DA FILA")
print("=" * 108)
d = ev(MEDIR)
try:
    o = json.loads(d)
    if o.get("erro"):
        print("\n  ** " + o["erro"])
    else:
        print(f"\n  o painel: {o['painel']}")
        print(f"\n  --- O TOPO DA FILA ({len(o['topo'])} controlos) ---")
        print(f"  {'quem':30} {'rect':10} {'x,y':12} icone                title / aria")
        print("  " + "-" * 104)
        for f in o["topo"]:
            print(f"  {f['quem']:30} {f['rect']:10} {str(f['x']) + ',' + str(f['y']):12} "
                  f"{str(f['icone'])[:20]:20}")
            print(f"       title={f['title'][:40]:42} aria={f['aria'][:34]:36} texto={f['texto'][:18]!r}")
        print(f"\n  --- E TODOS OS CONTROLES DO PAINEL ({len(o['todos'])}) ---")
        sem = [f for f in o["todos"] if "SEM" in f["title"] and "SEM" in f["aria"]]
        print(f"  ** sem title E sem aria: {len(sem)} **")
        for f in sem[:10]:
            print(f"     {f['quem']:30} {f['rect']:10} icone={f['icone'][:22]:24} texto={f['texto'][:18]!r}")
except Exception as e:
    print("  ** " + str(e)[:120])
    print(str(d)[:1400])

print()
print("  --- PROVA NEGATIVA ---")
print("    - medi so o painel da fila: o dock e a vitrine nao entraram")
print("    - e o `icone` le o `data-icon` do primeiro `svg`: um botao com dois icones conta 1")
ws.close()
