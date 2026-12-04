"""QUEM COBRE O PLAY - o que o print ve e a medicao nao.

O QUE ACONTECEU
=============================================================================
    a MEDICAO diz:  #player-toggle = 48x48 em(208,113)  DENTRO DA JANELA=true
    o PRINT mostra: a capa, o titulo, a barra — e **NENHUM botao**

> ***Duas leituras do mesmo instante, e elas nao podem estar as duas certas.***

**Esta sonda responde com o `elementFromPoint`** — *o instrumento que pegou o
texto atras da capa e os onze icones empilhados.*

**A PROVA NEGATIVA:** *ela mede o `#player-previous` e o `#player-next` tambem.*
*Se os tres tiverem o mesmo veredito, o defeito e **um so** — e nao tres.*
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
EXPR_PATH = os.path.join(APP, "sondas", "_expr-quem-cobre-o-play.js")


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

    def ev(self, expr, await_p=False):
        r = self.cmd("Runtime.evaluate", expression=expr, returnByValue=True,
                     awaitPromise=await_p, userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            ex = res["exceptionDetails"]
            partes = [str(ex.get("text") or "")]
            if ex.get("exception"):
                partes.append(str(ex["exception"].get("description") or ""))
            return "** " + " | ".join(p for p in partes if p)[:300]
        return (res.get("result") or {}).get("value")


def main():
    print("=" * 78)
    print("  QUEM COBRE O PLAY")
    print("=" * 78)
    print()

    expr = io.open(EXPR_PATH, encoding="utf-8", errors="replace").read()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos
                 if a.get("type") == "page" and "sw.js" not in a.get("url", "")), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    for _ in range(25):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.6)
    else:
        print("  ** instrumento nao respondeu")
        return 1
    print("  instrumento ok")

    estado = c.ev("document.body.classList.contains('is-mini-player') + '/' + "
                  "innerWidth + 'x' + innerHeight")
    print(f"  o estado: mini={estado}")
    if not str(estado).startswith("true"):
        print("  ** NAO esta em mini — ligando pelo caminho do app **")
        c.ev("(function(){var b=document.getElementById('mini-player-toggle');"
             " if (b) b.click(); return 1;})()")
        time.sleep(5)
        estado = c.ev("document.body.classList.contains('is-mini-player') + '/' + "
                      "innerWidth + 'x' + innerHeight")
        print(f"  agora: mini={estado}")
    print()

    for linha in str(c.ev(expr)).split("\n"):
        print(f"  {linha}")
    print()
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
