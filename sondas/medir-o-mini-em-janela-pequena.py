"""O MINI PLAYER NUMA JANELA PEQUENA DE VERDADE - o estado do print.

O ERRO DA MEDICAO ANTERIOR, e ele e o mesmo de sempre
=============================================================================
**Eu liguei a CLASSE `is-mini-player` numa janela de `1920`, e medi.** *O
`rows` deu `[876 92 40]` — e eu quase concluí a partir dele.*

> ***Mas o operador usa o mini player numa janela de `464x237`.*** *O
> `setMiniPlayer(true)` **nao encolhe a janela** (medido tres vezes), entao a
> unica forma de medir o estado certo e **encolher a janela de verdade**.*

**Esta sonda:**

    1. encolhe a JANELA (`Browser.setWindowBounds`) para `464x237`
    2. confirma que `innerWidth/innerHeight` mudaram — *e para se nao mudaram*
    3. liga o mini player
    4. e mede o transporte, o play, e a grade do dock

**A PROVA NEGATIVA:** *ela imprime o `innerHeight` ANTES e DEPOIS.*
*Se nao mudou, ela diz **NAO REDIMENSIONOU** e nao conclui — *em vez de medir
`1920` e chamar de mini player, que foi exatamente o que eu fiz.*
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
EXPR_PATH = os.path.join(APP, "sondas", "_expr-onde-esta-o-transporte.js")

LARGURA, ALTURA = 464, 237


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
    print("  O MINI PLAYER NUMA JANELA PEQUENA DE VERDADE")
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
    for _ in range(25):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.6)
    else:
        print("  ** instrumento nao respondeu")
        return 1
    print("  instrumento ok")

    antes = c.ev("innerWidth + 'x' + innerHeight")
    print(f"  a janela ANTES: {antes}")
    print()

    # **1. encolhe a janela DE VERDADE**
    print(f"  --- encolhendo a janela para {LARGURA}x{ALTURA} ---")
    alvoId = c.cmd("Browser.getWindowForTarget") \
        .get("result", {}).get("windowId")
    if alvoId is None:
        print("  ** nao consegui o windowId — nao consigo redimensionar")
        print("     (e medir em 1920 seria medir o estado ERRADO)")
        c.ws.close()
        return 1
    c.cmd("Browser.setWindowBounds",
          windowId=alvoId,
          bounds={"width": LARGURA, "height": ALTURA, "windowState": "normal"})
    time.sleep(2.5)

    depois = c.ev("innerWidth + 'x' + innerHeight")
    print(f"  a janela DEPOIS: {depois}")
    if depois == antes:
        print("  ** NAO REDIMENSIONOU — a medicao abaixo NAO vale **")
        c.ws.close()
        return 1
    print("  redimensionou")
    print()

    # **2. liga o mini player**
    c.ev("""(async () => {
      document.body.classList.add('is-mini-player');
      window.dispatchEvent(new Event('resize'));
      const d = window.roquetifyDesktop;
      if (d && typeof d.setMiniPlayer === 'function') { try { await d.setMiniPlayer(true); } catch {} }
      return true;
    })()""", await_p=True)
    time.sleep(3)

    print("  --- O ESTADO DO PRINT DO OPERADOR ---")
    for linha in str(c.ev(expr)).split("\n"):
        print(f"    {linha}")
    print()
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
