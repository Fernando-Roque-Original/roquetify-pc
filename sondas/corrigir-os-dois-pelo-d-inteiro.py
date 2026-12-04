"""O `#2436` — *corrigir os DOIS icones, *casando pelo `d` INTEIRO.*

=============================================================================
E O `#2433`/`#2434` — *o que eu estraguei, *e porque*
=============================================================================
    ** as `12` do `play-button` ** ... *`viewBox ** 0 0 16 16 **`, *`d` = `M3 1.713…`
        *— *e **nao e'** o `M3.3 1…` que eu corrigi *— *e' **outro** desenho de play*
    ** o `#player-previous` ** ..... *`viewBox ** 2.5 0.512 13.29 14.976 **` *— *desvio ** `-1,14` **
        *— *e ele **herdou** o `viewBox` que eu pus no play *— *e a tinta dele e' outra

> ### ***"E o `#2434`: *substituir por **texto** apanha o que **nao** devia — *e
> ### devia ter casado pelo `d` **completo**, *nao pelo principio."***

=============================================================================
O QUE ESTA SONDA FAZ — *e agora sem `replace` cego*
=============================================================================
1. ***Le o DOM vivo*** *— *e de cada `<svg>` torto tira o **`d` inteiro** do
   primeiro desenho *e a **tinta** (`getBBox`).*
2. ***Calcula o `viewBox` novo*** *— *tinta ± `0,5` de margem.*
3. ***Substitui no FICHEIRO casando pelo `d` **inteiro** dentro do bloco `<svg>`*** *
   *— *um bloco de cada vez, *da direita para a esquerda.*

> ### ***"E a `#610`: *o `d` inteiro e' a identidade do desenho *— *nao o prefixo."***
"""
import io
import json
import os
import re
import shutil
import threading
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FICHEIROS = [os.path.join(RAIZ, "index.html"), os.path.join(RAIZ, "src", "app.js")]
MARGEM = 0.5

print("=" * 100, flush=True)
print("  O `#2436` — *os dois icones, *pelo `d` inteiro*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# 1. O DOM VIVO *— *o `d` inteiro e a tinta de cada torto*
# ===========================================================================
alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
ws = create_connection(aba["webSocketDebuggerUrl"], timeout=60,
                       max_size=64 * 1024 * 1024, suppress_origin=True)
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


threading.Thread(target=ler, daemon=True).start()


def cmd(metodo, **params):
    n["i"] += 1
    i = n["i"]
    ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
    limite = time.time() + 60
    while time.time() < limite:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


def ev(expressao):
    r = cmd("Runtime.evaluate", expression=expressao, returnByValue=True, userGesture=True)
    res = r.get("result", {})
    if res.get("exceptionDetails"):
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:250]
    return (res.get("result", {}) or {}).get("value")


cmd("Runtime.enable")
time.sleep(1.5)

bruto = ev("""(function(){
  var out = [];
  Array.prototype.forEach.call(document.querySelectorAll('svg'), function(s){
    var r = s.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var vb = (s.getAttribute('viewBox') || '').trim().split(/[\\s,]+/).map(Number);
    if (vb.length !== 4 || vb.some(isNaN)) return;
    var bb = null;
    try { bb = s.getBBox(); } catch (e) { return; }
    if (!bb || !bb.width || !bb.height) return;
    var cx = (bb.x + bb.width/2) - (vb[0] + vb[2]/2);
    var cy = (bb.y + bb.height/2) - (vb[1] + vb[3]/2);
    if (Math.abs(cx) <= 0.25 && Math.abs(cy) <= 0.25) return;
    var p = s.querySelector('path');
    if (!p) return;
    out.push({
      d: p.getAttribute('d'),
      viewBox: s.getAttribute('viewBox'),
      tinta: [+bb.x.toFixed(3), +bb.y.toFixed(3), +bb.width.toFixed(3), +bb.height.toFixed(3)],
      desvio: [+cx.toFixed(2), +cy.toFixed(2)]
    });
  });
  return JSON.stringify(out);
})()""")
ws.close()

try:
    tortos = json.loads(bruto)
except Exception as e:
    print("  ** nao consegui ler: " + str(e)[:70] + " **", flush=True)
    print("  " + str(bruto)[:200], flush=True)
    raise SystemExit(1)

# ***agrupar por `d` inteiro — *cada desenho distinto e' um alvo***
alvosD = {}
for t in tortos:
    alvosD.setdefault(t["d"], t)
print(f"\n  tortos: ** {len(tortos)} **, desenhos distintos: ** {len(alvosD)} **", flush=True)

planos = []
for d, t in alvosD.items():
    x, y, w, h = t["tinta"]
    novo = f"{round(x - MARGEM, 3)} {round(y - MARGEM, 3)} {round(w + 2*MARGEM, 3)} {round(h + 2*MARGEM, 3)}"
    planos.append({"d": d, "de": t["viewBox"], "para": novo, "tinta": t["tinta"], "desvio": t["desvio"]})
    print(f"\n    `{t['viewBox']}`  ->  ** `{novo}` **", flush=True)
    print(f"        tinta {t['tinta']}   desvio antes {t['desvio']}", flush=True)
    print(f"        d: `{d[:64]}`", flush=True)

# ===========================================================================
# 2. SUBSTITUIR NO FICHEIRO *— *casando pelo `d` INTEIRO*
# ===========================================================================
for CAMINHO in FICHEIROS:
    if not os.path.exists(CAMINHO):
        continue
    texto = io.open(CAMINHO, encoding="utf-8").read()
    mudou = 0

    # ***todos os blocos `<svg>`, *com a posicao***
    BLOCOS = []
    for m in re.finditer(r"<svg\b[^>]*>.*?</svg>", texto, re.S):
        b = m.group(0)
        vb = re.search(r'viewBox="([^"]+)"', b)
        p = re.search(r'<path\b[^>]*\bd="([^"]*)"', b)
        BLOCOS.append({"ini": m.start(), "fim": m.end(),
                       "viewBox": vb.group(1) if vb else None,
                       "d": p.group(1) if p else None})

    trabalho = []
    for plano in planos:
        for b in BLOCOS:
            if b["d"] != plano["d"]:
                continue
            if b["viewBox"] != plano["de"]:
                continue
            mvb = re.search(r'viewBox="' + re.escape(b["viewBox"]) + r'"', texto[b["ini"]:b["fim"]])
            if not mvb:
                continue
            ini = b["ini"] + mvb.start() + len('viewBox="')
            fim = b["ini"] + mvb.end() - 1
            trabalho.append((ini, fim, plano["para"]))
            break

    trabalho.sort(key=lambda t: -t[0])
    saida = texto
    for ini, fim, novo in trabalho:
        saida = saida[:ini] + novo + saida[fim:]
        mudou += 1

    rel = os.path.relpath(CAMINHO, RAIZ)
    if mudou:
        bk = CAMINHO + ".antes-do-viewbox2"
        if not os.path.exists(bk):
            shutil.copy2(CAMINHO, bk)
        io.open(CAMINHO, "w", encoding="utf-8", newline="").write(saida)
        print(f"\n  ** {rel} **: *{mudou} substituicoes escritas*", flush=True)
    else:
        print(f"\n  {rel}: *nada a substituir*", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** o casamento e' pelo `d` INTEIRO ** *— *nao por prefixo (`#2434`)", flush=True)
print("    - e ha copia `index.html.antes-do-viewbox2`", flush=True)
print("    - e o `viewBox` novo centra a tinta **por construcao**", flush=True)
