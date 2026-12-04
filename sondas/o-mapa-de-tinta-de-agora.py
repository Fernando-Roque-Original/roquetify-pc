"""O `#2324` — *porque e' que a captura falhou, *e o mapa de tinta de agora.*

=============================================================================
E O `#2321`/`#2323` — *e os numeros que nao sao comparaveis*
=============================================================================
***Duas rondas seguidas com `225` px e depois `41` px na MESMA caixa*** *— *e a
explicacao: *a caixa `x 0..14, y 0..60` **nao isola o `?`** *— *apanha tambem a
**capa do heroi**, *que muda de arranque para arranque.*

> ### ***"E a `#610`: *medir a **forma**, *nao a **area** — *a area muda com o
> ### fundo, *e a forma nao."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
1. ** tenta a captura *e mostra a **resposta inteira** se falhar ***— *porque
   um `None` que eu imprimo como numero e' o `#107`
2. ** e imprime o **mapa de tinta** *— *a **forma** — *que e' o que **nao**
   depende do fundo

> ### ***"E a `#2324`: *o `None` das rondas 96-97 nao era «captura falhada»
> ### nem «zero tinta» *— *e eu so' o soube porque fui ver a resposta."***
"""
import base64
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "backups", "os-prints")

print("=" * 100, flush=True)
print("  O `#2324` — *porque falhou a captura, *e o mapa de tinta*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
if not aba:
    print("  ** sem pagina **", flush=True)
    raise SystemExit(1)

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
        return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:160]
    return (res.get("result", {}) or {}).get("value")


cmd("Runtime.enable")
cmd("Page.enable")
time.sleep(2.0)

# ===========================================================================
# 1. A CAPTURA — *com a resposta inteira se falhar*
# ===========================================================================
print("\n  === 1. a captura, e a resposta inteira ===", flush=True)
r = cmd("Page.captureScreenshot", format="png")
d = (r.get("result", {}) or {}).get("data")
if not d:
    print("    ** FALHOU ** — *a resposta foi:*", flush=True)
    print("    " + json.dumps(r)[:600], flush=True)
else:
    print(f"    ** OK ** — {len(d)} caracteres base64", flush=True)

print("\n  === 2. e a pagina esta viva? ===", flush=True)
print("    " + str(ev(
        "document.readyState + ' / ' + location.hash + ' / ' + document.title"
    )), flush=True)

# ===========================================================================
# 2. O MAPA DE TINTA — *a FORMA, que nao depende do fundo*
# ===========================================================================
if d:
    p = os.path.join(SAIDA, "_mapa_agora.png")
    with open(p, "wb") as f:
        f.write(base64.b64decode(d))
    from PIL import Image
    im = Image.open(p).convert("RGB")
    px = im.load()
    print("\n  === 3. o mapa de tinta em x 0..10, y 30..56 ===", flush=True)
    print("      (`#` = distancia ao fundo >= 200,  `+` = >= 100,  `.` = fundo)", flush=True)
    for y in range(30, 57):
        linha = ""
        for x in range(0, 10):
            r0, g0, b0 = px[x, y]
            dist = abs(r0 - 20) + abs(g0 - 16) + abs(b0 - 28)
            linha += "#" if dist >= 200 else ("+" if dist >= 100 else ".")
        print(f"  y={y:>3}  {linha}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga: *mostra a resposta e a forma ***", flush=True)
print("    - e se a captura falhar, *mostra a RESPOSTA INTEIRA* *— nao um `None`", flush=True)
print("    - e a **forma** nao depende do fundo *— *e a **area** depende", flush=True)

ws.close()
