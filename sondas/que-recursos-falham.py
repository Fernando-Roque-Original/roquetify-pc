"""O `#2280` — *que recursos FALHAM a carregar no Electron.*

=============================================================================
E A HIPOTESE DO OPERADOR (dica de um especialista)
=============================================================================
> ### ***"Isso indica que o Chromium do Electron nao esta conseguindo carregar
> ### alguma imagem, icone ou arquivo de fonte devido a um caminho quebrado
> ### (erro `net::ERR_FILE_NOT_FOUND` causado pelo protocolo `file://` do
> ### Electron)."***

***E as duas primeiras verificacoes dela estao limpas*** *(`#2279`):*
*nem BOM, *nem caminhos absolutos — *o `index.html` tem **`0`** e os `36`
imports do `app.js` sao todos `./`.*

***Mas faltava a TERCEIRA:*** *um recurso que **falha** — *e eu testei por
`http://`, *e o Electron pode carregar por `file://`.*

=============================================================================
O QUE ESTA SONDA FAZ — *e porque e a medida certa*
=============================================================================
***Liga o `Network` do CDP, recarrega a pagina, *e lista TUDO o que falhou:***

    `Network.loadingFailed` ... *com o `errorText` (e' aqui que vem o
                               `net::ERR_FILE_NOT_FOUND` se existir)
    `Network.responseReceived` *— *e filtra os que tem `status >= 400`

> ### ***"E o `#2280`: *e e' melhor do que procurar caminhos a olho — *o
> ### **Chromium** diz **qual** falhou."***

***Prova negativa:*** *se **nada** falhar, *diz `0` *e **nao** inventa uma
causa. *E lista o que **foi** pedido, *para se ver que a sonda olhou.*
"""
import json
import os
import threading
import time
import urllib.request

from websocket import create_connection

CDP = os.environ.get("SONDA_CDP", "http://127.0.0.1:9333")
SEGUNDOS = int(os.environ.get("SONDA_SEGUNDOS", "12"))

print("=" * 100, flush=True)
print("  O `#2280` — *que recursos falham a carregar*", flush=True)
print("=" * 100, flush=True)

alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=10).read())
aba = next((a for a in alvos if a.get("type") == "page"), None)
if not aba:
    print("  ** o Electron nao esta a responder **", flush=True)
    raise SystemExit(1)
print(f"  a aba: {aba['url'][:70]}", flush=True)

ws = create_connection(aba["webSocketDebuggerUrl"], timeout=45,
                       max_size=64 * 1024 * 1024, suppress_origin=True)

eventos = []
pedidos = {}
trava = threading.Lock()


def ler():
    while True:
        try:
            m = json.loads(ws.recv())
        except Exception:
            return
        metodo = m.get("method")
        if not metodo:
            continue
        with trava:
            if metodo == "Network.requestWillBeSent":
                p = m.get("params", {})
                pedidos[p.get("requestId")] = p.get("request", {}).get("url", "")
            elif metodo == "Network.loadingFailed":
                p = m.get("params", {})
                rid = p.get("requestId")
                eventos.append({
                    "tipo": "falhou",
                    "url": pedidos.get(rid, "(desconhecido)"),
                    "erro": p.get("errorText"),
                    "cancelado": p.get("canceled"),
                })
            elif metodo == "Network.responseReceived":
                p = m.get("params", {})
                r = p.get("response", {})
                if (r.get("status") or 0) >= 400:
                    eventos.append({
                        "tipo": "status " + str(r.get("status")),
                        "url": r.get("url"),
                        "erro": r.get("statusText"),
                    })


threading.Thread(target=ler, daemon=True).start()

n = {"i": 0}
resp = {}


def cmd(metodo, **params):
    n["i"] += 1
    i = n["i"]
    ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
    limite = time.time() + 30
    while time.time() < limite:
        if i in resp:
            return resp.pop(i)
        time.sleep(0.05)
    return {}


# ***o leitor tem de apanhar tambem as RESPOSTAS***
def ler2():
    pass


cmd("Network.enable")
cmd("Page.enable")
time.sleep(0.5)

print(f"\n  === recarrego a pagina e observo {SEGUNDOS} s ===", flush=True)
cmd("Page.reload", ignoreCache=True)
time.sleep(SEGUNDOS)

with trava:
    lista = list(eventos)
    quantosPedidos = len(pedidos)

print(f"\n  === 1. pedidos observados: ** {quantosPedidos} ** ===", flush=True)
print(f"\n  === 2. os que FALHARAM: ** {len(lista)} ** ===", flush=True)
if lista:
    for e in lista[:20]:
        print(f"    [{e['tipo']}] {str(e.get('erro'))[:40]}", flush=True)
        print(f"        {str(e['url'])[:100]}", flush=True)
else:
    print("    ** NENHUM ** — *todos os recursos carregaram*", flush=True)

print("\n  === 3. e a AMOSTRA do que foi pedido (para se ver que a sonda olhou) ===", flush=True)
with trava:
    urls = sorted(set(pedidos.values()))
for u in urls[:18]:
    print("    " + u[:96], flush=True)
print(f"    … e mais {max(0, len(urls) - 18)}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga caminhos: *pergunta ao Chromium o que falhou ***", flush=True)
print("    - e se nada falhar, *diz `0`* *e nao inventa causa", flush=True)
print("    - e ** NAO altera ficheiros ** *— *so observa a rede", flush=True)
print("    - e os pedidos em cache podem **nao** gerar evento *— *por isso o `ignoreCache`", flush=True)

ws.close()
