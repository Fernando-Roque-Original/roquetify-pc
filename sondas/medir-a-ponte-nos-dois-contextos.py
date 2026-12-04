"""A PONTE NOS DOIS CONTEXTOS - e o contexto era o erro.

O QUE A RESPOSTA CRUA REVELOU
=============================================================================
Ao pedir o `Runtime.enable`, o CDP **emitiu dois eventos** antes de responder:

    {"method": "Runtime.executionContextCreated",
     "params": {"context": {"id": 2, "name": "Electron Isolated Context" ...}}}
    {"method": "Runtime.executionContextCreated",
     "params": {"context": {"id": 1, "name": "" ...}}}

> ***Ha DOIS contextos de execucao.*** *O `id: 2` e o ISOLADO (do preload), e o
> `id: 1` e o da PAGINA (onde o `app.js` roda).*
>
> **E o `Runtime.evaluate` SEM alvo explicito pode cair em qualquer um dos dois.**

**E por isso duas medicoes minhas da MESMA coisa deram respostas opostas:**

    contexto errado -> "typeof roquetifyDesktop = undefined"
    contexto certo  -> "object | platform,version,setMiniPlayer,..."

***E eu construi uma correcao inteira sobre a primeira.***

O QUE ESTA SONDA FAZ
=============================================================================
**Ela mede a ponte nos DOIS contextos, com o `executionContextId` EXPLICITO, e
diz qual e qual.** *Se ela aparecer num e nao no outro, a "ponte morta" era o
contexto — e nao o `require`.*

**A PROVA NEGATIVA:** *ela avalia `typeof window` nos dois.*
*O contexto onde o `app.js` roda tem `#player-dock` no DOM; o outro pode nao ter.*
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
    print("  A PONTE NOS DOIS CONTEXTOS DE EXECUCAO")
    print("=" * 78)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    paginas = [a for a in alvos if a.get("type") == "page"]
    if not paginas:
        print("  ** sem pagina")
        return 1

    ws = create_connection(paginas[0]["webSocketDebuggerUrl"], timeout=25,
                           max_size=50 * 1024 * 1024, suppress_origin=True)
    n = [0]
    eventos = []
    respostas = {}

    def leitor():
        while True:
            try:
                m = json.loads(ws.recv())
            except Exception:
                return
            if "id" in m:
                respostas[m["id"]] = m
            else:
                eventos.append(m)

    threading.Thread(target=leitor, daemon=True).start()

    def cmd(metodo, **params):
        n[0] += 1
        ident = n[0]
        ws.send(json.dumps({"id": ident, "method": metodo, "params": params}))
        t0 = time.time()
        while time.time() - t0 < 8:
            if ident in respostas:
                return respostas.pop(ident)
            time.sleep(0.03)
        return {"__timeout": True}

    cmd("Runtime.enable")
    time.sleep(1.5)

    # **os contextos que o CDP anunciou**
    contextos = {}
    for e in eventos:
        if e.get("method") == "Runtime.executionContextCreated":
            c = e["params"]["context"]
            contextos[c["id"]] = c
    print(f"  --- os contextos de execucao ---")
    for cid, c in sorted(contextos.items()):
        print(f"    id={cid}  name={c.get('name')!r}  origin={c.get('origin')!r}")
    print()

    if not contextos:
        print("  ** nenhum contexto anunciado. Uso o padrao (id ausente).")
        contextos = {None: {"name": "(padrao)"}}

    # **a mesma pergunta, em cada contexto**
    PERGUNTAS = [
        ("typeof roquetifyDesktop",
         "typeof window.roquetifyDesktop"),
        ("metodos da ponte",
         "window.roquetifyDesktop ? Object.keys(window.roquetifyDesktop).join(',') : '(sem ponte)'"),
        ("typeof setMiniPlayer",
         "window.roquetifyDesktop ? typeof window.roquetifyDesktop.setMiniPlayer : 'n/a'"),
        ("tem #player-dock no DOM?",
         "!!document.querySelector('#player-dock, .player-dock')"),
        ("tem #mini-player-toggle?",
         "!!document.querySelector('#mini-player-toggle')"),
        ("typeof window",
         "typeof window"),
    ]

    print("  --- a MESMA pergunta, em cada contexto ---")
    print(f"    {'pergunta':24} " + "  ".join(
        f"ctx {cid}" if cid else "padrao" for cid in sorted(contextos, key=lambda x: (x is None, x))))
    for rotulo, expr in PERGUNTAS:
        linha = f"    {rotulo:24} "
        celulas = []
        for cid in sorted(contextos, key=lambda x: (x is None, x)):
            params = {"expression": expr, "returnByValue": True}
            if cid:
                params["contextId"] = cid
            r = cmd("Runtime.evaluate", **params)
            res = (r.get("result") or {})
            v = (res.get("result") or {}).get("value")
            if res.get("exceptionDetails"):
                v = "** erro"
            if v is None and "__timeout" in r:
                v = "(sem resposta)"
            celulas.append(str(v)[:26])
        print(linha + "  ".join(celulas))
    print()

    print("=" * 78)
    print("  *o contexto que tem o `#player-dock` E o do app.js.*")
    print("  *e a ponte tem de aparecer NELE — e nao no outro.*")
    print("=" * 78)
    ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
