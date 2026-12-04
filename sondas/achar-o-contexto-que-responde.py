"""OS CONTEXTOS E O INSTRUMENTO - a pergunta que eu nao fiz.

O QUE ACONTECEU
=============================================================================
    contexto da pagina (novo): 3
    ** o instrumento nao respondeu no contexto novo (1+1 = None)

**O contexto `3` apareceu na lista, e avaliar nele NAO devolveu nada.**

> *E antes, o contexto `1` respondia `2`.* **Entao "o contexto da pagina" nao e
> simplesmente "o que tem `name` vazio".**

O QUE ESTA SONDA FAZ
=============================================================================
**Ela testa TODOS os contextos vivos, com tres expressoes de complexidade
crescente, e imprime a resposta de cada um:**

    1. `1+1`                    <- nao depende de DOM nenhum
    2. `document.readyState`    <- depende do documento
    3. `document.title`         <- depende do documento carregado

**A PROVA NEGATIVA:** *ela imprime o `id` de cada contexto e o resultado — e
**nao escolhe um** antes de saber qual responde.* *Se nenhum responder, ela diz
isso, e o problema e o meu `ev()` — nao o app.*
"""

import json
import sys
import threading
import time
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

CDP = "http://127.0.0.1:9333"


def main():
    print("=" * 78)
    print("  OS CONTEXTOS E O INSTRUMENTO - todos eles, e o que cada um responde")
    print("=" * 78)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=25,
                           max_size=50 * 1024 * 1024, suppress_origin=True)
    n, resp, ctx = [0], {}, {}

    def ler():
        while True:
            try:
                m = json.loads(ws.recv())
            except Exception:
                return
            if "id" in m:
                resp[m["id"]] = m
            elif m.get("method") == "Runtime.executionContextCreated":
                c = m["params"]["context"]
                ctx[c["id"]] = c
            elif m.get("method") == "Runtime.executionContextsCleared":
                ctx.clear()

    threading.Thread(target=ler, daemon=True).start()

    def cmd(metodo, **params):
        n[0] += 1
        i = n[0]
        ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        t0 = time.time()
        while time.time() - t0 < 10:
            if i in resp:
                return resp.pop(i)
            time.sleep(0.03)
        return {}

    cmd("Runtime.enable")
    cmd("Page.enable")
    time.sleep(2)

    print(f"  --- os contextos vivos ---")
    for cid, c in sorted(ctx.items()):
        print(f"    id={cid}  name={c.get('name')!r}  origin={c.get('origin')!r}")
    print()

    EXPRESSOES = [
        ("1+1", "1+1"),
        ("readyState", "document.readyState"),
        ("title", "document.title"),
        ("#player-dock?", "!!document.querySelector('#player-dock, .player-dock')"),
        ("ponte", "typeof window.roquetifyDesktop"),
    ]

    print("  --- a MESMA expressao, em CADA contexto (sem contextId) ---")
    print(f"    {'expressao':16} " + "  ".join(f"ctx{cid}".ljust(14) for cid in sorted(ctx)))
    for rotulo, expr in EXPRESSOES:
        linha = f"    {rotulo:16} "
        celulas = []
        for cid in sorted(ctx):
            r = cmd("Runtime.evaluate", expression=expr, returnByValue=True,
                    contextId=cid)
            res = r.get("result") or {}
            if res.get("exceptionDetails"):
                v = "** erro"
            else:
                v = (res.get("result") or {}).get("value")
            celulas.append(str(v)[:14].ljust(14))
        print(linha + "  ".join(celulas))
    print()

    # **e SEM contextId, que e o que as sondas anteriores faziam**
    print("  --- e SEM `contextId` (o comportamento das sondas anteriores) ---")
    for rotulo, expr in EXPRESSOES:
        r = cmd("Runtime.evaluate", expression=expr, returnByValue=True)
        res = r.get("result") or {}
        v = ((res.get("result") or {}).get("value") if not res.get("exceptionDetails")
             else "** erro")
        ctx_usado = (res.get("result") or {}).get("type")
        print(f"    {rotulo:16} {str(v)[:40]!r}   (tipo devolvido: {ctx_usado})")
    print()

    print("=" * 78)
    print("  *o contexto que responde `1+1 = 2` e o que serve para medir o app.*")
    print("=" * 78)
    ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
