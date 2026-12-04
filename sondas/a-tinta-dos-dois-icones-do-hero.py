"""O `#2404` — *o `▶` do hero tinha METADE da pegada da lupa.*

=============================================================================
E O `#2392` — *a causa, *medida pelo mapa de tinta*
=============================================================================
***Os dois `svg` tem o MESMO `viewBox="0 0 16 16"`*** *— *e os desenhos
preenchem-no de formas **diferentes**, *e e' isso que se ve como desalinhamento:*

    ** o `▶` ** ... *tinta de `x 5,2` a `12,96` — *largura **`7,76`** em `16`*
    ** a lupa ** . *tinta de `x 2` a `16` — *largura **`14`** em `16`*

> ### ***"E o `#2391`: *«centro da caixa igual» nao e' «alinhado ao olho» — *e o
> ### `align-items: center` nao arranja isto, *porque o centro das CAIXAS e'
> ### `580` nos dois."***

=============================================================================
AS TRES TENTATIVAS — *e as duas primeiras estavam erradas*
=============================================================================
    ** original ** ......... *tinta de **`9`** px de largura, *`10` de altura*
    ** `#2392` ** *(`x 2..16`)* . *tinta de **`15`** px *— ***maior que a lupa** *(`12`)*
    ** `#2400` ** *(`x 3,6..14,4`)* *tinta de **`13`** px, *altura **`12`** *— *igual a lupa*

> ### ***"E o `#2398`: *igualar a **largura** nao e' igualar o **peso** — *e um `▶`
> ### solido e uma lupa de contorno nunca pesam igual."***
>
> ### ***"E o `#2401`: *e o que se media era a **altura** — *`10` contra `12` — *e o
> ### valor de agora iguala-a."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
***Mede a tinta dos dois icones lado a lado*** *— *largura, *altura *e **centro** —
*e diz se estao alinhados **por tinta**, *e nao por caixa.*

> ### ***"E a `#610`: *o criterio e' a **tinta** — *porque e' a tinta que o olho ve."***
"""
import base64
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection
from PIL import Image

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "backups", "os-prints")

print("=" * 100, flush=True)
print("  O `#2404` — *a tinta dos dois icones do hero, *lado a lado*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
ws = create_connection(aba["webSocketDebuggerUrl"], timeout=60,
                       max_size=64 * 1024 * 1024, suppress_origin=True)
n = {"i": 0}
resp = {}
erros = [0]


def ler():
    while True:
        try:
            m = json.loads(ws.recv())
        except Exception:
            erros[0] += 1
            if erros[0] > 400:
                return
            time.sleep(0.05)
            continue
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
        return "EXCECAO"
    return (res.get("result", {}) or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
time.sleep(2.0)

# ***as caixas reais dos dois `svg`***
caixas = ev("""(function(){
  var b1 = document.getElementById('play-featured');
  var b2 = document.querySelector('.secondary-button[href="#/search"]');
  function cx(b){ var s = b ? b.querySelector('svg') : null; if (!s) return null;
    var r = s.getBoundingClientRect();
    return {x: Math.round(r.x), y: Math.round(r.y), l: Math.round(r.width), a: Math.round(r.height)}; }
  return JSON.stringify({play: cx(b1), lupa: cx(b2)});
})()""")
print("\n  === as caixas dos dois `svg` ===", flush=True)
print("    " + str(caixas), flush=True)
c = json.loads(caixas)
p, l = c["play"], c["lupa"]

r = cmd("Page.captureScreenshot", format="png")
d = (r.get("result", {}) or {}).get("data")
if not d:
    print("    ** SEM-CAPTURA ** — *nao e' `0`*", flush=True)
    ws.close()
    raise SystemExit(1)
pth = os.path.join(SAIDA, "_hero_tinta.png")
with open(pth, "wb") as f:
    f.write(base64.b64decode(d))
im = Image.open(pth).convert("RGB")
px = im.load()


def tinta(cx, escuro):
    xs, ys = [], []
    for y in range(cx["y"], cx["y"] + cx["a"]):
        for x in range(cx["x"], cx["x"] + cx["l"]):
            r0, g0, b0 = px[x, y]
            bate = (r0 < 90 and g0 < 90 and b0 < 90) if escuro else (r0 > 160 and g0 > 160 and b0 > 160)
            if bate:
                xs.append(x)
                ys.append(y)
    if not xs:
        return None
    return {"x0": min(xs), "x1": max(xs), "y0": min(ys), "y1": max(ys),
            "larg": max(xs) - min(xs) + 1, "alt": max(ys) - min(ys) + 1,
            "cx": round((min(xs) + max(xs)) / 2, 1), "cy": round((min(ys) + max(ys)) / 2, 1),
            "px": len(xs)}


t1 = tinta(p, True)
t2 = tinta(l, False)

print("\n  === a TINTA de cada um ===", flush=True)
for rot, t in (("o `▶`", t1), ("a lupa", t2)):
    if t:
        print(f"    {rot.ljust(8)} largura ** {t['larg']:>2} **  altura ** {t['alt']:>2} **  "
              f"centro ({t['cx']}, {t['cy']})  tinta {t['px']} px", flush=True)
    else:
        print(f"    {rot.ljust(8)} ** sem tinta na caixa **", flush=True)

print("\n  === e a comparacao ===", flush=True)
if t1 and t2:
    print(f"    largura ... {t1['larg']} vs {t2['larg']}   diferenca ** {abs(t1['larg'] - t2['larg'])} ** px", flush=True)
    print(f"    altura .... {t1['alt']} vs {t2['alt']}   diferenca ** {abs(t1['alt'] - t2['alt'])} ** px", flush=True)
    print(f"    centro y .. {t1['cy']} vs {t2['cy']}   diferenca ** {abs(t1['cy'] - t2['cy'])} ** px", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga estetica: *da largura, altura e centro de TINTA ***", flush=True)
print("    - e ** mede a TINTA, nao a caixa** *— *a caixa e' `18x18` nos dois e nao diz nada", flush=True)
print("    - e `SEM-CAPTURA` != `0 px de tinta`", flush=True)

ws.close()
