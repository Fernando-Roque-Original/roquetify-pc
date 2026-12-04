"""O `#2353` — *o que muda no `body`/`html` quando o `padding-top` entra.*

=============================================================================
E O `#2351` — *e a causa esta' no `padding-top: 34px` do `body`*
=============================================================================
    1. as tres (normal) ........... ** `31` **
    2. `overflow: visible` ........ ** `31` **   *— *nao e' o overflow
    ** 3. `padding-top: 0` ** ............ ** `0` **    <<< ** E' ESTE **
    4. `min-height: auto` ......... ** `31` **   *— *nao e' o min-height
    5. reposto .................... ** `31` **

> ### ***"E o `#2351`: *e **so'** o `padding-top` — *e `34` px sao a diferenca entre
> ### o `?` **existir** e **nao existir**."***

=============================================================================
O QUE ESTA SONDA MEDE
=============================================================================
***Tudo o que muda no `body` e no `html` quando o `padding` entra:***

    `scrollHeight` · `clientHeight` · `scrollTop` · `offsetHeight`
    `overflow` (computed) · `position` · `display`
    *e o mesmo no `html`

> ### ***"E a `#610`: *medir **o que muda** *— *em vez de teorizar sobre o que
> ### poderia mudar."***

***E mede a **posicao do `?`** nos dois estados** *— *com a faixa `y 0..80`, *para
se ver para **onde** ele vai quando o `padding` sai.*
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

FUNDO = (20, 16, 28)
LIMITE = 100

print("=" * 100, flush=True)
print("  O `#2353` — *o que muda quando o `padding-top` entra*", flush=True)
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


MEDIDA = """(function(){
  var b = document.body, h = document.documentElement;
  var cb = getComputedStyle(b), ch = getComputedStyle(h);
  return JSON.stringify({
    body: {scrollHeight: b.scrollHeight, clientHeight: b.clientHeight, scrollTop: b.scrollTop,
           offsetHeight: b.offsetHeight, paddingTop: cb.paddingTop, overflow: cb.overflow,
           position: cb.position, display: cb.display, minHeight: cb.minHeight},
    html: {scrollHeight: h.scrollHeight, clientHeight: h.clientHeight, scrollTop: h.scrollTop,
           offsetHeight: h.offsetHeight, overflow: ch.overflow, position: ch.position}
  });
})()"""


def linhas(nome):
    r = cmd("Page.captureScreenshot", format="png")
    d = (r.get("result", {}) or {}).get("data")
    if not d:
        return "SEM-CAPTURA"
    p = os.path.join(SAIDA, "_pos4_" + nome + ".png")
    with open(p, "wb") as f:
        f.write(base64.b64decode(d))
    im = Image.open(p).convert("RGB")
    px = im.load()
    out = []
    for y in range(0, min(80, im.height)):
        for x in range(0, 10):
            r0, g0, b0 = px[x, y]
            if abs(r0 - FUNDO[0]) + abs(g0 - FUNDO[1]) + abs(b0 - FUNDO[2]) >= LIMITE:
                out.append(y)
                break
    return out if out else "SEM-TINTA"


cmd("Runtime.enable")
cmd("Page.enable")
time.sleep(2.0)

print("\n  === 1. COM o padding (o normal) ===", flush=True)
ev("(function(){document.body.style.paddingTop=''; return 1;})()")
time.sleep(1.5)
print("    medidas: " + str(ev(MEDIDA)), flush=True)
print("    tinta em `x 0..10`, `y 0..80`: " + str(linhas("com")), flush=True)

print("\n  === 2. SEM o padding ===", flush=True)
ev("(function(){document.body.style.paddingTop='0px'; return 1;})()")
time.sleep(1.5)
print("    medidas: " + str(ev(MEDIDA)), flush=True)
print("    tinta em `x 0..10`, `y 0..80`: " + str(linhas("sem")), flush=True)

print("\n  === 3. e reponho ===", flush=True)
ev("(function(){document.body.style.paddingTop=''; return 1;})()")
time.sleep(1.5)
print("    tinta: " + str(linhas("reposto")), flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga: *da as medidas e as linhas ***", flush=True)
print("    - e `SEM-TINTA` != `0` *— *e' «nao ha tinta nenhuma»", flush=True)
print("    - e a sonda ** repoe o `padding`** antes de sair", flush=True)
print("    - e se as medidas forem iguais, *o `padding` nao muda nada alem da posicao", flush=True)

ws.close()
