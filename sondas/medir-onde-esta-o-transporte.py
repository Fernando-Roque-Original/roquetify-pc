"""ONDE ESTA O TRANSPORTE - no estado normal e no mini player.

AS DUAS MEDICOES, e por que as duas
=============================================================================
**O operador disse:** *"nao tem como pausar musica nem avançar no miniplayer"*.

**E o mesmo app, na janela grande, TEM o play.** *Entao a pergunta e: o que muda
quando a janela encolhe?*

    1. medir com a janela NORMAL      -> o transporte tem de estar la
    2. ligar o mini player e medir    -> e agora?

**A PROVA NEGATIVA:** *ela imprime `DENTRO DA JANELA` para o `.transport` nas
duas medicoes.* *Se na primeira estiver dentro e na segunda fora, o defeito e
**layout** — e a correcao e de CSS. Se na segunda for `0x0`, o defeito e
**renderizacao** — e a correcao e de JS.*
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

    def ok(self, tent=30):
        for _ in range(tent):
            if self.ev("1+1") == 2:
                return True
            time.sleep(0.6)
        return False


def main():
    print("=" * 78)
    print("  ONDE ESTA O TRANSPORTE")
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

    # **1. o estado NORMAL**
    print("  --- 1. A JANELA NORMAL ---")
    for linha in str(c.ev(expr)).split("\n"):
        print(f"    {linha}")
    print()

    # **2. e agora no mini player**
    print("  --- 2. COM O MINI PLAYER LIGADO ---")
    c.ev("""(async () => {
      document.body.classList.add('is-mini-player');
      window.dispatchEvent(new Event('resize'));
      const d = window.roquetifyDesktop;
      if (d && typeof d.setMiniPlayer === 'function') { try { await d.setMiniPlayer(true); } catch {} }
      return true;
    })()""", await_p=True)
    time.sleep(3)
    for linha in str(c.ev(expr)).split("\n"):
        print(f"    {linha}")
    print()

    # **3. e de volta, para nao deixar o app em mini**
    c.ev("""(async () => {
      const d = window.roquetifyDesktop;
      if (d && typeof d.setMiniPlayer === 'function') { try { await d.setMiniPlayer(false); } catch {} }
      document.body.classList.remove('is-mini-player');
      window.dispatchEvent(new Event('resize'));
      return true;
    })()""", await_p=True)
    time.sleep(2)
    print("  (o mini player foi desligado)")
    print()
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
