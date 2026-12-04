"""O `#2343` — *a faixa INTEIRA, *com e sem a classe, *e a FORMA comparada.*

=============================================================================
E O `#2342` — *e o dado que sobra e' «existir», *nao «mover»*
=============================================================================
    ** COM a classe ** ... *tinta em `y 33` (a barra), *`40..47` e `49..50`*  <- o `?`
    ** SEM a classe ** ... *tinta ** so' ** em `y 33`*

> ### ***"E a barra esta' nos DOIS casos — *enta nao e' geometria, *e'
> ### **existencia**."***

=============================================================================
O QUE ESTA SONDA FAZ — *e conserta os dois erros das sondas anteriores*
=============================================================================
***Erro 1:*** *a caixa `y 34..57` **so'** apanha o `?` **quando a classe esta' la'**.*

***Erro 2:*** *o `achar()` devolvia `None` *— *e o `None` foi impresso como
resultado. *Agora `None` e' **`SEM-TINTA`**, *e distingue-se de `[]`.*

***Logo:*** *varre-se a faixa **inteira** (`y 0` a `y 200`) *— *e imprime-se o
**mapa** nos dois estados, *para se ver a **forma** e nao so' a contagem.*

> ### ***"E a `#610`: *a forma e' o que nao depende do fundo — *e uma contagem
> ### muda com a capa."***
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
print("  O `#2343` — *a faixa INTEIRA, *com e sem a classe*", flush=True)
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
            if erros[0] > 500:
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


def mapa(nome):
    """A faixa inteira. `SEM-TINTA` != `0`. *E devolve a imagem para se ver a forma.*"""
    r = cmd("Page.captureScreenshot", format="png")
    d = (r.get("result", {}) or {}).get("data")
    if not d:
        return "SEM-CAPTURA", None
    p = os.path.join(SAIDA, "_faixa_" + nome + ".png")
    with open(p, "wb") as f:
        f.write(base64.b64decode(d))
    im = Image.open(p).convert("RGB")
    px = im.load()
    linhas = []
    for y in range(0, min(200, im.height)):
        cont = 0
        for x in range(0, 10):
            r0, g0, b0 = px[x, y]
            if abs(r0 - FUNDO[0]) + abs(g0 - FUNDO[1]) + abs(b0 - FUNDO[2]) >= LIMITE:
                cont += 1
        if cont:
            linhas.append(y)
    if not linhas:
        return "SEM-TINTA", im
    return linhas, im


cmd("Runtime.enable")
cmd("Page.enable")
time.sleep(2.0)

print("\n  === COM a classe ===", flush=True)
l1, im1 = mapa("com")
print(f"    linhas com tinta: ** {l1} **", flush=True)

print("\n  === SEM a classe ===", flush=True)
ev("(function(){document.body.classList.remove('tem-barra-da-janela'); return 1;})()")
time.sleep(2.0)
l2, im2 = mapa("sem")
print(f"    linhas com tinta: ** {l2} **", flush=True)

print("\n  === e reponho ===", flush=True)
ev("(function(){document.body.classList.add('tem-barra-da-janela'); return 1;})()")
time.sleep(1.5)
l3, _ = mapa("reposto")
print(f"    linhas com tinta: ** {l3} **", flush=True)

# ===========================================================================
# O MAPA COMPLETO, *para se ver a forma*
# ===========================================================================
if im1 is not None:
    px = im1.load()
    print("\n  === o mapa COM a classe — x 0..10, y 28..56 ===", flush=True)
    for y in range(28, 57):
        linha = ""
        for x in range(0, 10):
            r0, g0, b0 = px[x, y]
            dist = abs(r0 - FUNDO[0]) + abs(g0 - FUNDO[1]) + abs(b0 - FUNDO[2])
            linha += "#" if dist >= 200 else ("+" if dist >= LIMITE else ".")
        print(f"  y={y:>3}  {linha}", flush=True)

if im2 is not None:
    px = im2.load()
    print("\n  === o mapa SEM a classe — x 0..10, y 28..56 ===", flush=True)
    for y in range(28, 57):
        linha = ""
        for x in range(0, 10):
            r0, g0, b0 = px[x, y]
            dist = abs(r0 - FUNDO[0]) + abs(g0 - FUNDO[1]) + abs(b0 - FUNDO[2])
            linha += "#" if dist >= 200 else ("+" if dist >= LIMITE else ".")
        print(f"  y={y:>3}  {linha}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga: *da as linhas e o mapa ***", flush=True)
print("    - e ** `SEM-TINTA` != `0` px ** *— *e' «nao ha tinta nenhuma»", flush=True)
print("    - e ** `SEM-CAPTURA` != `SEM-TINTA` ** *— *sao falhas diferentes", flush=True)
print("    - e a **forma** e' o que vale *— *a contagem muda com a capa por baixo", flush=True)

ws.close()
