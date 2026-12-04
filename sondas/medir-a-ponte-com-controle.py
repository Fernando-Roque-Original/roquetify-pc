"""A PONTE, COM `1+1` ANTES DE TUDO - e uma conexao so.

O ERRO DA CONSULTA ANTERIOR
=============================================================================
   1+1 .................. None      <<< ISTO devia ser 2
   roquetifyDesktop ..... None

**O `None` no `1+1` significa que a AVALIACAO nao devolveu nada** — *e por isso
tudo abaixo tambem era `None`.* ***E nao porque a ponte falhou.***

> *Dois consumidores no mesmo WebSocket: o CDP atende **uma** conexao por alvo,
> e a segunda nao recebe resposta.* **Foi o job antigo que ficou aberto.**

O QUE ESTA FAZ
=============================================================================
1. **`1+1` PRIMEIRO** — *se nao voltar `2`, ela PARA e diz isso;*
2. **uma conexao so**, fechada no fim;
3. e so entao mede a ponte.

**A PROVA NEGATIVA:** *ela nao conclui nada se o `1+1` falhar.*
"""

import json
import sys
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

CDP = "http://127.0.0.1:9333"


def main():
    print("=" * 78)
    print("  A PONTE - com a prova do instrumento ANTES")
    print("=" * 78)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    paginas = [a for a in alvos if a.get("type") == "page"]
    print(f"  alvos de pagina: {len(paginas)}")
    for a in paginas:
        print(f"    {a.get('url')}")
    if not paginas:
        print("  ** sem pagina")
        return 1

    ws = create_connection(paginas[0]["webSocketDebuggerUrl"], timeout=25,
                           max_size=50 * 1024 * 1024, suppress_origin=True)
    n = [0]

    def ev(expr, await_p=False):
        n[0] += 1
        ws.send(json.dumps({"id": n[0], "method": "Runtime.evaluate",
                            "expression": expr, "returnByValue": True,
                            "awaitPromise": await_p, "userGesture": True}))
        while True:
            r = json.loads(ws.recv())
            if r.get("id") == n[0]:
                res = r.get("result") or {}
                if res.get("exceptionDetails"):
                    return "** EXCECAO: " + str(res["exceptionDetails"].get("text"))[:90]
                return (res.get("result") or {}).get("value")

    # **O INSTRUMENTO PRIMEIRO**
    print()
    print("  --- 0. O INSTRUMENTO (1+1 tem de ser 2) ---")
    ctrl = ev("1+1")
    print(f"    1+1 = {ctrl!r}")
    if ctrl != 2:
        print("    ** O INSTRUMENTO NAO FUNCIONA. Nao concluo nada abaixo.")
        print("    *Provavel: outra conexao CDP aberta neste alvo.*")
        ws.close()
        return 1
    print("    ok — o instrumento responde.")
    print()

    # **e so agora a pergunta**
    print("  --- 1. A PONTE ---")
    for rotulo, expr, await_p in [
        ("typeof roquetifyDesktop", "typeof window.roquetifyDesktop", False),
        ("e undefined?", "window.roquetifyDesktop === undefined", False),
        ("metodos", "window.roquetifyDesktop ? Object.keys(window.roquetifyDesktop).join(',') : 'sem objeto'", False),
        ("typeof setMiniPlayer", "window.roquetifyDesktop ? typeof window.roquetifyDesktop.setMiniPlayer : 'n/a'", False),
        ("platform", "window.roquetifyDesktop ? window.roquetifyDesktop.platform : 'n/a'", False),
        ("versao (a Promise)", "window.roquetifyDesktop ? String(window.roquetifyDesktop.versao) : 'n/a'", True),
    ]:
        print(f"    {rotulo:24} {ev(expr, await_p)!r}")
    print()

    # **e o que a TELA mostra**
    print("  --- 2. o que a TELA mostra ---")
    print(f"    #desktop-version .... {ev(chr(39)+'#'+chr(39)) if False else ev('(document.querySelector(\"#desktop-version\")||{}).textContent')!r}")
    print(f"    body tem is-desktop? . {ev('document.body.classList.contains(\"is-desktop\")')!r}")
    print()

    ws.close()
    print("=" * 78)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
