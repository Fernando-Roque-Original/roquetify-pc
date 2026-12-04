"""A BARRA INFERIOR - por que os onze NAO quebram linha, mesmo com `wrap`.

A LICAO DO DIA, aplicada: a expressao vive num `.js`, e nao em 60 pedacos.
=============================================================================
**Duas sondas minhas morreram com `SyntaxError: Unexpected end of input`** —
*uma expressao longa montada com `+` no Python perde um pedaco.*

> ***Escrever a expressao num arquivo `.js` faz o erro de sintaxe aparecer na
> hora de escrever — e o `node --check` o pega antes do navegador.***

**A PROVA NEGATIVA:** *esta sonda imprime `CABEM POR LINHA` e `LINHAS DE FATO`.*
*Se `cabem >= 2` e as linhas de fato forem `1 filho` cada, **o `wrap` nao esta
funcionando** — e ela diz isso, em vez de eu deduzir do CSS.*
"""

import io
import json
import os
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
EXPR_PATH = os.path.join(APP, "sondas", "_expr-por-que-nao-quebra.js")


class Cdp:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=25, max_size=60 * 1024 * 1024,
                                    suppress_origin=True)
        self.n, self.resp = 0, {}
        threading.Thread(target=self._ler, daemon=True).start()

    def _ler(self):
        while True:
            try:
                m = json.loads(self.ws.recv())
            except Exception:
                return
            if "id" in m:
                self.resp[m["id"]] = m

    def cmd(self, metodo, **params):
        self.n += 1
        i = self.n
        self.ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        t0 = time.time()
        while time.time() - t0 < 15:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.03)
        return {}

    def ev(self, expr):
        r = self.cmd("Runtime.evaluate", expression=expr, returnByValue=True,
                     userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            ex = res["exceptionDetails"]
            partes = [str(ex.get("text") or "")]
            if ex.get("exception"):
                partes.append(str(ex["exception"].get("description") or ""))
            return "** " + " | ".join(p for p in partes if p)[:300]
        return (res.get("result") or {}).get("value")

    def ok(self, tent=30):
        for _ in range(tent):
            if self.ev("1+1") == 2:
                return True
            time.sleep(0.6)
        return False


def main():
    print("=" * 78)
    print("  A BARRA INFERIOR - por que os onze nao quebram linha")
    print("=" * 78)
    print()

    expr = io.open(EXPR_PATH, encoding="utf-8", errors="replace").read()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    c.cmd("Page.enable")
    if not c.ok():
        print("  ** instrumento nao respondeu")
        return 1
    c.cmd("Page.reload", ignoreCache=True)
    if not c.ok(35):
        print("  ** o instrumento nao voltou apos o reload")
        return 1
    time.sleep(2)
    print("  instrumento ok")
    print()

    v = c.ev(expr)
    for linha in str(v).split("\n"):
        print(f"  {linha}")
    print()
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
