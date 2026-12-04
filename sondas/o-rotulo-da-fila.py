"""O `(7)` — O ROTULO, e nao o controlo. (o meu erro `#13`)

***MEDIDO em 22/10/2026, na sonda anterior:***

    queue-autoplay ........ 13x13  icone = SEM SVG  texto = ''
    queue-sort-upcoming ... 13x13  icone = SEM SVG  texto = ''

> ***"E eu conclui «sem nada» - *mas eu tinha medido o `<input>`, e nao o ROTULO."***
>
> ***"O `index.html` diz:***
>
>     L686  <label class="queue-autoplay"><input id="queue-autoplay" type="checkbox" checked />
>           Continuar com musicas do mesmo artista ao terminar a fila</label>
>
> ***"Logo o texto EXISTE, no `<label>` a volta."***

***A pergunta certa nao e «tem texto?», e: ***o texto APARECE, e LE-SE?****
    - o tamanho da letra
    - a cor, e o contraste com o fundo
    - a posicao relativa ao quadrado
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
  function lum(cor) {
    var m = String(cor).match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    var p = m[1].split(',').map(parseFloat);
    if (p.length > 3 && p[3] === 0) return null;
    function c(v){ v = v/255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); }
    return 0.2126*c(p[0]) + 0.7152*c(p[1]) + 0.0722*c(p[2]);
  }
  function raz(f, b) {
    var a = lum(f), c = lum(b);
    if (a === null || c === null) return null;
    return Math.round(((Math.max(a,c)+0.05)/(Math.min(a,c)+0.05))*100)/100;
  }
  function fundoReal(e) {
    var n = e;
    while (n) {
      var c = getComputedStyle(n).backgroundColor;
      if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c;
      n = n.parentElement;
    }
    return getComputedStyle(document.body).backgroundColor;
  }
  var f = document.getElementById('queue-panel') || document.querySelector('.queue-panel');
  if (!f || f.hidden) return JSON.stringify({ erro: 'a fila esta fechada' });

  var out = { rotulos: [] };
  ['queue-autoplay', 'queue-sort-upcoming'].forEach(function(id){
    var inp = document.getElementById(id);
    if (!inp) { out.rotulos.push({ id: id, existe: false }); return; }
    var lab = inp.closest('label');
    var ri = inp.getBoundingClientRect();
    var csI = getComputedStyle(inp);
    var ficha = {
      id: id,
      existe: true,
      // **O CONTROL0.**
      controle: { rect: Math.round(ri.width) + 'x' + Math.round(ri.height),
                  x: Math.round(ri.x), y: Math.round(ri.y),
                  fundo: csI.backgroundColor, accent: csI.accentColor },
      // **E O ROTULO, que e o que interessa.**
      temLabel: !!lab,
      textoDoLabel: lab ? (lab.textContent || '').replace(/\\s+/g, ' ').trim() : '(sem label)',
      label: null
    };
    if (lab) {
      var rl = lab.getBoundingClientRect();
      var cs = getComputedStyle(lab);
      var fundo = fundoReal(lab);
      ficha.label = {
        rect: Math.round(rl.width) + 'x' + Math.round(rl.height),
        x: Math.round(rl.x), y: Math.round(rl.y),
        fonte: cs.fontSize,
        peso: cs.fontWeight,
        cor: cs.color,
        fundo: fundo,
        contraste: raz(cs.color, fundo),
        display: cs.display,
        gap: cs.gap,
        padding: cs.padding,
        // **E o rotulo TAPA o controlo?** *Ou os dois dividem o espaco.*
        sobrepoe: false
      };
    }
    out.rotulos.push(ficha);
  });
  // **E o cabecalho: os botoes do topo, com o `data-icon` que falta.**
  out.topo = [];
  f.querySelectorAll('header [id], .panel-actions [id]').forEach(function(e){
    var svg = e.querySelector('svg');
    out.topo.push({
      id: e.id,
      rect: (function(){ var r = e.getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); })(),
      icone: svg ? (svg.getAttribute('data-icon') || '(svg SEM data-icon)') : '(sem svg)',
      title: e.getAttribute('title') || '(sem)'
    });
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

ev("(function(){ document.getElementById('queue-toggle').click(); return 1; })()")
time.sleep(1.2)

print("=" * 100)
print("  (7) O ROTULO, e nao o controlo")
print("=" * 100)
d = ev(MEDIR)
try:
    o = json.loads(d)
    if o.get("erro"):
        print("\n  ** " + o["erro"])
    for r in o.get("rotulos", []):
        if not r.get("existe"):
            print(f"\n  ** {r['id']}: nao existe")
            continue
        print(f"\n  --- `#{r['id']}` ---")
        print(f"    o CONTROL O: {r['controle']}")
        print(f"    tem label? {r['temLabel']}")
        print(f"    e o texto: ** {r['textoDoLabel'][:70]} **")
        if r.get("label"):
            L = r["label"]
            c = L.get("contraste")
            aviso = "  ** ILEGIVEL" if (c is not None and c < 3) else ("  (fraco)" if (c is not None and c < 4.5) else "  ok")
            print(f"    o LABEL: rect={L['rect']} fonte={L['fonte']} peso={L['peso']} "
                  f"cor={L['cor']} contraste={c}{aviso}")
            print(f"             display={L['display']} gap={L['gap']} padding={L['padding']}")
    print(f"\n  --- E O TOPO (o `data-icon`) ---")
    for t in o.get("topo", []):
        print(f"    {t['id']:16} {t['rect']:10} icone={t['icone']:26} title={t['title'][:20]}")
except Exception as e:
    print("  ** " + str(e)[:120])
    print(str(d)[:1400])

print()
print("  --- PROVA NEGATIVA ---")
print("    - medi dois rotulos: o resto da fila nao entrou")
print("    - e o `contraste` e do texto do label contra o primeiro fundo opaco")
ws.close()
