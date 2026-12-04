"""O CORACAO, AMPLIADO — *e o recorte e feito AQUI, de uma imagem inteira.*

=============================================================================
E O `#1805`/`#1806` — *o `clip` do CDP falhou DUAS vezes, pelas mesmas coords*
=============================================================================
***O que eu fiz de errado, duas vezes:*** *medi a caixa com
`getBoundingClientRect()` — que da coordenadas de **viewport** — *e passei-as
ao `clip` do `Page.captureScreenshot`, *que e da **pagina** *— *e o scroll
diferiu, *e o recorte caiu fora.*

> ### ***"E o `#1806`: *repetir o mesmo instrumento que falhou duas vezes e o
> ### `#243` — *e por isso este metodo e **outro**."***

=============================================================================
COMO ESTA SONDA FAZ — *e porque assim nao pode falhar do mesmo modo*
=============================================================================
1. ** le a caixa do elemento ** *— *em viewport px
2. ** tira um print da PAGINA INTEIRA ** *— *sem `clip`, *sem `scale`
3. ** e recorta ** com o `PIL` *— *nas coordenadas do passo 1

> ### ***"E a diferenca: *o recorte passa a ser feito **depois**, *sobre uma
> ### imagem que eu vejo *— *e se as coordenadas estiverem erradas, *ve-se
> ### **logo** na imagem guardada."***

***E a prova negativa:*** *esta sonda **nao** julga o desenho — *guarda a
imagem ampliada *e diz as coordenadas que usou.*
"""
import base64
import io
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

try:
    from PIL import Image
except ImportError:
    print("  ** sem PIL — nao ha recorte **", flush=True)
    raise SystemExit(2)

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")
SAIDA = os.environ.get(
    "SONDA_SAIDA",
    os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                 "backups", "os-prints"))

print("=" * 100, flush=True)
print("  O CORACAO, AMPLIADO — *o recorte e feito aqui, sobre a imagem inteira*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
pagina = [a for a in alvos if a.get("type") == "page"][0]
ws = create_connection(pagina["webSocketDebuggerUrl"], timeout=60,
                       max_size=200 * 1024 * 1024, suppress_origin=True)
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


def ev(expr):
    r = cmd("Runtime.evaluate", expression=expr, returnByValue=True, userGesture=True)
    return (r.get("result", {}) or {}).get("result", {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
time.sleep(1.0)
ev("window.location.hash='#/home'")
time.sleep(3.0)

# ===========================================================================
# 1. O PRINT DA PAGINA INTEIRA — *sem `clip` e sem `scale`*
# ===========================================================================
print("\n  === 1. o print da pagina inteira ===", flush=True)
r = cmd("Page.captureScreenshot", format="png", captureBeyondViewport=False)
dados = (r.get("result", {}) or {}).get("data")
if not dados:
    print("    ** sem imagem **", flush=True)
    ws.close()
    raise SystemExit(1)
os.makedirs(SAIDA, exist_ok=True)
inteira = os.path.join(SAIDA, "_pagina-inteira.png")
with open(inteira, "wb") as f:
    f.write(base64.b64decode(dados))
img = Image.open(inteira)
print(f"    `_pagina-inteira.png` ... {os.path.getsize(inteira)} bytes, {img.size}", flush=True)

# ===========================================================================
# 2. AS CAIXAS — *em viewport px, e o dpr*
# ===========================================================================
print("\n  === 2. as caixas dos coracoes ===", flush=True)
info = ev("""(function(){
  function caixaDe(sel){
    var e = document.querySelector(sel);
    if (!e) return null;
    var r = e.getBoundingClientRect();
    return {x: r.x, y: r.y, w: r.width, h: r.height};
  }
  return JSON.stringify({
    dock: caixaDe('#player-favorite svg'),
    selo: caixaDe('.liked-shortcut svg'),
    dpr: window.devicePixelRatio,
    scrollX: window.scrollX, scrollY: window.scrollY,
    janela: {w: window.innerWidth, h: window.innerHeight}
  });
})()""")
try:
    caixas = json.loads(info)
except Exception:
    print(f"    ** nao deu para ler: {info}", flush=True)
    ws.close()
    raise SystemExit(1)
print(f"    {json.dumps(caixas)}", flush=True)

dpr = caixas.get("dpr") or 1

# ===========================================================================
# 3. E O RECORTE — *aqui, com o PIL*
# ===========================================================================
print("\n  === 3. o recorte ===", flush=True)
for nome, c in (("dock", caixas.get("dock")), ("selo", caixas.get("selo"))):
    if not c:
        print(f"    ** {nome}: nao ha caixa **", flush=True)
        continue
    margem = 6
    # =======================================================================
    # O `#1810` — *e eu SOMEI o `scrollY` a coordenadas que ja o continham*
    # =======================================================================
    # ***O erro, medido na ronda 10:***
    #
    #     `getBoundingClientRect()` ... coordenadas de **viewport** (`y = 933.5`)
    #     `scrollY` ................... ** `21` **
    #     e o `y0` que eu calculei .... `933.5 + 21 - 6 = 948.5`  <<< ** desceu 21 px **
    #
    # > ### ***"E o `#1810`: *o recorte apanhou a **ponta** do coracao, *e nao
    # > ### o coracao — *porque a coordenada ja trazia o scroll."***
    #
    # > ### ***"E o `#1811`: *e o `#101` pela **quadragesima-primeira** vez —
    # > ### *e desta vez o erro e de **aritmetica**: *duas convencoes de
    # > ### coordenadas, *e eu misturei-as."***
    #
    # ***E a cura e NAO SOMAR*** *— *porque o `Page.captureScreenshot` sem
    # `clip` devolve o **viewport** tal como o `getBoundingClientRect` o ve.*
    # =======================================================================
    x0 = int((c["x"] - margem) * dpr)
    y0 = int((c["y"] - margem) * dpr)
    x1 = int((c["x"] + c["w"] + margem) * dpr)
    y1 = int((c["y"] + c["h"] + margem) * dpr)
    # ***e o clamp: um recorte fora da imagem e o erro que eu ja fiz duas vezes***
    L, A = img.size
    cx = (max(0, x0), max(0, y0), min(L, x1), min(A, y1))
    print(f"    {nome}: caixa=({round(c['x'])},{round(c['y'])} {round(c['w'])}x{round(c['h'])})"
          f"  recorte={cx}  (dpr={dpr}, imagem={img.size})", flush=True)
    if cx[2] <= cx[0] or cx[3] <= cx[1]:
        print(f"      ** o recorte ficou VAZIO — nao guardo nada **", flush=True)
        continue
    recorte = img.crop(cx)
    grande = recorte.resize((recorte.width * 8, recorte.height * 8), Image.NEAREST)
    saida = os.path.join(SAIDA, f"o-coracao-{nome}-zoom.png")
    grande.save(saida)
    print(f"      -> `o-coracao-{nome}-zoom.png` ... {os.path.getsize(saida)} bytes, {grande.size}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga o desenho: *guarda a imagem e diz as coordenadas ***", flush=True)
print("    - e ** NAO usa o `clip` do CDP** *— *que foi o que falhou duas vezes*", flush=True)
print("    - e se a caixa cair fora da imagem, *di-lo* *e nao guarda um recorte vazio*", flush=True)

ws.close()
