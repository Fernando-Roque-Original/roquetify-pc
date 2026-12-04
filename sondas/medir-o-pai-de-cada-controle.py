"""A BARRA INFERIOR - o pai REAL de cada controle, medido no navegador.

O QUE O PRINT DO OPERADOR MOSTROU (21/10, a janela grande)
=============================================================================
**Onze controles empilhados na VERTICAL, a direita, vazando da barra:**

    ✓ baixar · 🖼 vitrine · 🎤 letras · [1x1x ▾] · [⏱ ▾] · [⇄ ▾] ·
    VOL ————• · 🎚 equalizador · ⚙ · 📋 fila · ▶ fonte

**E a correcao do `?v=112` (`flex-wrap: wrap; min-width: 0`) NAO resolveu.**

> ***Ou o `?v=` nao chegou na tela, ou o pai desses onze NAO e o
> `.player-tools` — e eu estava corrigindo o elemento errado.***

**Esta sonda responde as duas perguntas, e nao deduz nenhuma:**

    1. o `?v=` SERVIDO contra o do DISCO
    2. a GRADE do `#player-dock`: linhas, colunas, altura de cada celula
    3. **CADA UM dos controles: quem e o PAI, e a posicao**
    4. e o `flex-wrap` computado do pai

**A PROVA NEGATIVA:** *ela **conta** os filhos do dock e imprime o pai de cada
controle pelo `id`.* *Se o pai nao for o `.player-tools`, ela diz — *em vez de eu
corrigir o elemento errado pela terceira vez.*
"""

import io
import json
import os
import re
import sys
import threading
import time
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CDP = "http://127.0.0.1:9333"

# ===========================================================================
# A EXPRESSAO VEM DE UM ARQUIVO `.js` — e nao de 60 pedacos de string no Python
# ===========================================================================
# **MEDIDO, e o erro foi meu DUAS vezes:**
#
#     ** Uncaught | SyntaxError: Unexpected end of input
#
# *Uma expressao de sessenta linhas montada com `+` no Python perde um pedaco,
# e eu so descubro quando o navegador reclama.*
#
# > ***Escrever a expressao num arquivo `.js` faz o erro de sintaxe aparecer
# > na hora de escrever — e nao na hora de medir.***
EXPR_PATH = os.path.join(APP, "sondas", "_expr-medir-o-dock.js")
EXPR = io.open(EXPR_PATH, encoding="utf-8", errors="replace").read()


def versao_no_disco():
    t = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
    m = re.search(r"styles\.css\?v=(\d+)", t)
    return m.group(1) if m else "?"


def main():
    print("=" * 78)
    print("  A BARRA INFERIOR - o pai REAL de cada controle")
    print("=" * 78)
    print()

    v_disco = versao_no_disco()
    print(f"  styles.css no disco: v={v_disco}")
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** sem pagina na 9333 — o app esta aberto com ROQUETIFY_DEBUG?")
        return 1

    ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=25,
                           max_size=60 * 1024 * 1024, suppress_origin=True)
    n, resp = [0], {}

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
        n[0] += 1
        i = n[0]
        ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        t0 = time.time()
        while time.time() - t0 < 12:
            if i in resp:
                return resp.pop(i)
            time.sleep(0.03)
        return {}

    def ev(expr):
        r = cmd("Runtime.evaluate", expression=expr, returnByValue=True, userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            ex = res["exceptionDetails"]
            partes = [str(ex.get("text") or "")]
            if ex.get("exception"):
                partes.append(str(ex["exception"].get("description") or ""))
            return "** " + " | ".join(p for p in partes if p)[:300]
        return (res.get("result") or {}).get("value")

    cmd("Runtime.enable")
    cmd("Page.enable")
    for _ in range(25):
        if ev("1+1") == 2:
            break
        time.sleep(0.6)
    else:
        print("  ** instrumento nao respondeu")
        return 1

    print("  --- recarregando, para o CSS ser o do disco ---")
    cmd("Page.reload", ignoreCache=True)
    for _ in range(35):
        if ev("1+1") == 2:
            break
        time.sleep(0.8)
    else:
        print("  ** o instrumento nao voltou apos o reload")
        return 1
    time.sleep(2.5)
    print("  instrumento ok")
    print()

    v = ev(EXPR)
    for linha in str(v).split("\\n"):
        for parte in linha.split(" | "):
            print(f"  {parte}")
    print()
    print("=" * 78)
    ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
