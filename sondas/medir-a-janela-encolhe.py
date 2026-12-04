"""A JANELA ENCOLHE? - a medicao que fecha o item (2).

O QUE ESTA SONDA RESPONDE
=============================================================================
**O processo AGORA tem o `main.mjs` corrigido** — *e ele desmaximiza antes de
encolher (`if (window.isMaximized()) window.unmaximize()`).*

**Entao:**

    1. o tamanho da janela ANTES de ligar o mini player
    2. aciona o `setMiniPlayer(true)` PELA PONTE
    3. e o tamanho DEPOIS

**A PROVA NEGATIVA:** *as duas medidas, lado a lado.*
*Se forem iguais, ela diz **NAO ENCOLHEU** — e a correcao do item (2) NAO e de
CSS, e sim do `main.mjs`.*

**E ela mede tambem o `.transport` no estado final** — *porque e ele que o
operador nao ve.* *E imprime `DENTRO DA JANELA`, que distingue "escondido" de
"fora da caixa".*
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


def main():
    print("=" * 78)
    print("  A JANELA ENCOLHE? — com o `main.mjs` corrigido")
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
    c.cmd("Page.enable")
    for _ in range(25):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.6)
    else:
        print("  ** instrumento nao respondeu")
        return 1
    print("  instrumento ok")

    if c.ev("document.body.classList.contains('is-mini-player')") is True:
        print("  (ja estava em mini — desligando para o teste valer)")
        c.ev("""(async () => {
          const d = window.roquetifyDesktop;
          if (d && typeof d.setMiniPlayer === 'function') { try { await d.setMiniPlayer(false); } catch {} }
          return true; })()""", await_p=True)
        time.sleep(3)

    antes = c.ev("innerWidth + 'x' + innerHeight")
    print(f"  A JANELA ANTES ....... {antes}")
    print()

    print("  --- ligando o mini player PELA PONTE ---")
    r = c.ev("""(async () => {
      const d = window.roquetifyDesktop;
      if (!d || typeof d.setMiniPlayer !== 'function') return 'SEM PONTE';
      try { const x = await d.setMiniPlayer(true); return 'respondeu: ' + JSON.stringify(x); }
      catch (e) { return 'erro: ' + String(e).slice(0, 120); }
    })()""", await_p=True)
    print(f"    {r}")
    time.sleep(4)

    depois = c.ev("innerWidth + 'x' + innerHeight")
    print(f"  A JANELA DEPOIS ...... {depois}")
    print()
    if antes == depois:
        print("  ** NAO ENCOLHEU ** — o `unmaximize()` + `setSize` nao mudaram a janela.")
        print("     O defeito do item (2) NAO e de CSS: e do `main.mjs`.")
    else:
        print("  ** ENCOLHEU ** — e agora a medicao do transporte e a do estado real.")
    print()

    print("  --- e o transporte, NESTE tamanho ---")
    for linha in str(c.ev(expr)).split("\n"):
        print(f"    {linha}")
    print()
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
