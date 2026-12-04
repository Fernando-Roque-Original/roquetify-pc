"""O `#2338` — *a POSICAO do `?`, *com e sem a classe da barra.*

=============================================================================
E O `#2334` — *o passo 3 deu `0` e os outros cinco deram `31`*
=============================================================================
    `1. o estado de partida` .............. `31`
    `2. sem a barra da janela` ............ `31`   *(*esconder a barra NAO move o conteudo*)*
    ** `3. sem a classe da barra` ** ...... ** `0` **   *(*tirar a classe **move-o** `34` px*)*
    `4. sem os 3 <link>` .................. `31`
    `5. body inteiro escondido` ........... `31`   *(*sobrevive*)*
    `6. depois do reload` ................. `31`

> ### ***"E o `#2337`: *e o `?` **acompanha o `padding-top` do `body`** — *e **nao e'**
> ### filho dele, *porque sobrevive a esconder o `body`."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
***Acha a POSICAO do `?` nas duas situacoes*** *— *com a classe e sem ela.*

*E acha-a **por procura**, *nao por suposicao: *varre a faixa `x 0..10` de `y 0`
a `y 120` e regista **as linhas com tinta** *— *e o bloco onde ela esta' e' a
posicao.*

> ### ***"E a `#610`: *o que estiver **entre** as duas posicoes e' o que o
> ### desenha."***

***Prova negativa:*** *se as duas posicoes forem **iguais**, *a classe nao o
move *e a conclusao do `#2335` cai.*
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
print("  O `#2338` — *a POSICAO do `?`, *com e sem a classe da barra*", flush=True)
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


def achar(nome):
    """Onde esta' o `?`: *as linhas com tinta em `x 0..10`, *de `y 0` a `120`.*"""
    r = cmd("Page.captureScreenshot", format="png")
    d = (r.get("result", {}) or {}).get("data")
    if not d:
        return None, None
    p = os.path.join(SAIDA, "_pos_" + nome + ".png")
    with open(p, "wb") as f:
        f.write(base64.b64decode(d))
    im = Image.open(p).convert("RGB")
    px = im.load()
    linhas = []
    for y in range(0, min(120, im.height)):
        cont = 0
        for x in range(0, 10):
            r0, g0, b0 = px[x, y]
            if abs(r0 - FUNDO[0]) + abs(g0 - FUNDO[1]) + abs(b0 - FUNDO[2]) >= LIMITE:
                cont += 1
        if cont:
            linhas.append(y)
    # ***o bloco com tinta: *o `?` e' pequeno, *e a barra e' uma linha so'***
    if not linhas:
        return "sem tinta", im
    # ***agrupa em blocos consecutivos***
    blocos = []
    inicio = linhas[0]
    anterior = linhas[0]
    for y in linhas[1:]:
        if y - anterior > 1:
            blocos.append((inicio, anterior))
            inicio = y
        anterior = y
    blocos.append((inicio, anterior))
    return blocos, im


cmd("Runtime.enable")
cmd("Page.enable")
time.sleep(2.0)

print("\n  === 1. COM a classe (o estado normal) ===", flush=True)
print("    " + str(ev("document.body.classList.contains('tem-barra-da-janela')")), flush=True)
b1, _ = achar("com")
print(f"    blocos de tinta em x 0..10, y 0..120: ** {b1} **", flush=True)

print("\n  === 2. SEM a classe ===", flush=True)
ev("(function(){document.body.classList.remove('tem-barra-da-janela'); return 1;})()")
time.sleep(2.0)
print("    " + str(ev("document.body.classList.contains('tem-barra-da-janela')")), flush=True)
b2, _ = achar("sem")
print(f"    blocos de tinta: ** {b2} **", flush=True)

print("\n  === 3. e reponho ===", flush=True)
ev("(function(){document.body.classList.add('tem-barra-da-janela'); return 1;})()")
time.sleep(1.5)
b3, _ = achar("reposto")
print(f"    blocos de tinta: ** {b3} **", flush=True)

print("\n  === 4. e as posicoes, comparadas ===", flush=True)
print(f"    com a classe .... {b1}", flush=True)
print(f"    sem a classe .... {b2}", flush=True)
print(f"    reposto ......... {b3}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga: *da os BLOCOS de tinta e a posicao ***", flush=True)
print("    - e se as posicoes forem iguais, *a classe nao o move* *e o `#2335` cai", flush=True)
print("    - e `sem tinta` ** NAO e' `0` px ** *— *e' «nao achei»", flush=True)
print("    - e o leitor do CDP ** nao morre** *— *conta os erros e continua (`#2333`)", flush=True)

ws.close()
