"""O `#2350` — *qual das TRES propriedades da classe faz o `?` aparecer.*

=============================================================================
E O `#2348` — *o `?` **existe** com a classe *e **nao existe** sem ela*
=============================================================================
    ** COM a classe ** ... tinta em `[33, 40..47, 49..50]`   *(*`33` e' a barra, *o resto e' o `?`)*
    ** SEM a classe ** ... tinta em ** `[33]` ** *— *so' a barra
    ** e reposto ** ..... *volta a `[33, 40..47, 49..50]`*

***E a classe `body.tem-barra-da-janela` tem TRES propriedades:***

    `min-height: calc(100vh + var(--altura-da-barra))`
    `padding-top: var(--altura-da-barra)`
    `overflow: hidden`

> ### ***"E o `#2349`: *nao e' «onde esta'», *e' «**quando** esta'» — *e das tres,
> ### a que **pode** criar um desenho e' o `overflow: hidden`."***

=============================================================================
O QUE ESTA SONDA FAZ — *uma propriedade de cada vez*
=============================================================================
***Aplica a classe *e* substitui UMA propriedade, *medindo depois de cada:*

    1. as tres (o estado normal) .......... *o `?` aparece*
    2. `overflow: visible` ................ *so' o overflow muda*
    3. `padding-top: 0` ................... *so' o padding muda*
    4. `min-height: auto` ................. *so' o min-height muda*
    5. e repor tudo

> ### ***"E a `#610`: *uma variavel de cada vez — *e o numero muda no passo que
> ### interessa."***

***E a sonda **repoe sempre** antes de sair** *— *uma sonda que deixa a barra
escondida estraga a sonda seguinte (`#2347`).*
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
# ***a caixa que so' tem o `?` *— *medida na ronda 100***
X0, X1, Y0, Y1 = 0, 10, 39, 52

print("=" * 100, flush=True)
print("  O `#2350` — *qual das tres propriedades faz o `?` aparecer*", flush=True)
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


def medir(nome):
    """`SEM-CAPTURA` != `0` *— *e o codigo distingue os dois (`#2333`)."""
    r = cmd("Page.captureScreenshot", format="png")
    d = (r.get("result", {}) or {}).get("data")
    if not d:
        return "SEM-CAPTURA"
    p = os.path.join(SAIDA, "_p3_" + nome + ".png")
    with open(p, "wb") as f:
        f.write(base64.b64decode(d))
    im = Image.open(p).convert("RGB")
    px = im.load()
    cont = 0
    for y in range(Y0, Y1):
        for x in range(X0, X1):
            r0, g0, b0 = px[x, y]
            if abs(r0 - FUNDO[0]) + abs(g0 - FUNDO[1]) + abs(b0 - FUNDO[2]) >= LIMITE:
                cont += 1
    return cont


cmd("Runtime.enable")
cmd("Page.enable")
time.sleep(2.0)

print("\n  === as tres propriedades, *uma de cada vez* ===", flush=True)

# ***1. o estado normal***
ev("(function(){document.body.classList.add('tem-barra-da-janela'); return 1;})()")
time.sleep(1.5)
print(f"    {'1. as tres (normal)'.ljust(34)} `?` = {medir('1-normal')}", flush=True)

# ***2. so' o `overflow` muda***
ev("document.body.style.overflow = 'visible'")
time.sleep(1.5)
print(f"    {'2. overflow: visible'.ljust(34)} `?` = {medir('2-overflow')}", flush=True)

# ***3. so' o `padding` muda***
ev("document.body.style.overflow = ''; document.body.style.paddingTop = '0px'")
time.sleep(1.5)
print(f"    {'3. padding-top: 0'.ljust(34)} `?` = {medir('3-padding')}", flush=True)

# ***4. so' o `min-height` muda***
ev("document.body.style.paddingTop = ''; document.body.style.minHeight = 'auto'")
time.sleep(1.5)
print(f"    {'4. min-height: auto'.ljust(34)} `?` = {medir('4-minheight')}", flush=True)

# ***5. e reponho***
ev("document.body.style.minHeight = ''; document.body.style.paddingTop = ''; document.body.style.overflow = ''")
time.sleep(1.5)
print(f"    {'5. reposto'.ljust(34)} `?` = {medir('5-reposto')}", flush=True)

print("\n  === e o estado do body, no fim ===", flush=True)
print("    " + str(ev(
        "JSON.stringify({classe: document.body.classList.contains('tem-barra-da-janela'), "
        "padding: getComputedStyle(document.body).paddingTop, "
        "overflow: getComputedStyle(document.body).overflow, "
        "estiloInline: document.body.getAttribute('style')})"
    )), flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a caixa `x 0..10, y 39..52` contem SO' o `?` ***", flush=True)
print("    - e `SEM-CAPTURA` ** NAO e' `0` **", flush=True)
print("    - e a sonda ** REPOE sempre ** *— *nao estraga a sonda seguinte (`#2347`)", flush=True)
print("    - e se nenhuma das tres mudar o numero, *a causa nao e' nenhuma delas", flush=True)

ws.close()
