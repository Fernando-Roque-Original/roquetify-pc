"""O MINI PLAYER PELO CAMINHO DO APP - e a correcao testada no tamanho certo.

O ERRO DA MEDICAO ANTERIOR, e ele e fino
=============================================================================
**A janela encolheu (`1904x993` -> `464x237`) — e a classe `is-mini-player` NAO
foi posta.**

    mini=false  data-mini=-                 <<< a classe ausente
    GRADE: cols=[241px 176px]               <<< DUAS colunas: o desenho de desktop

> ***Porque sao DOIS passos, e eu pulei o segundo:***
>
>     1. `setMiniPlayer(true)` pela PONTE ....... encolhe a JANELA  (o `main.mjs`)
>     2. `toggleMiniPlayer()` no RENDERER ....... poe a CLASSE      (o `app.js`)
>
> **Eu chamei so o primeiro.** *A janela ficou pequena e o app continuou com o
> desenho de desktop espremido — *que e exatamente o print do operador.*

ESTA SONDA
=============================================================================
**Aciona pelo CAMINHO DO APP** — o `#mini-player-toggle`, que chama o
`toggleMiniPlayer()` e faz os dois passos.

**A PROVA NEGATIVA:** *ela imprime `mini=` (a classe) e o tamanho da janela
**juntos**.* *Se a janela encolher e a classe nao vier, ela diz **MEIO CAMINHO**
— que foi o que aconteceu na medicao anterior.*

**E ela tira o print** — *porque e ele que mostra o que o operador veria.*
"""

import base64
import hashlib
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
PRINT = os.path.join(APP, "sondas", "mini-player-real.png")


class Cdp:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=25, max_size=80 * 1024 * 1024,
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
    print("  O MINI PLAYER PELO CAMINHO DO APP")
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
    print()

    # =========================================================================
    # **O CAMINHO DO APP** — o botao, e nao a ponte
    # =========================================================================
    # *O `#mini-player-toggle` chama o `toggleMiniPlayer()`, que faz os DOIS
    # passos: encolhe a janela E poe a classe.*
    print("  --- acionando o `#mini-player-toggle` (o caminho do app) ---")
    r = c.ev("""(function(){
      var b = document.getElementById('mini-player-toggle');
      if (!b) return 'botao ausente';
      b.click();
      return 'clicado';
    })()""")
    print(f"    {r}")
    time.sleep(5)

    janela = c.ev("innerWidth + 'x' + innerHeight")
    classe = c.ev("document.body.classList.contains('is-mini-player')")
    dataMini = c.ev("document.body.dataset.mini || '-'")
    print(f"    a janela ....... {janela}")
    print(f"    a classe ....... {classe}")
    print(f"    o data-mini .... {dataMini}")
    print()
    if classe is not True:
        print("  ** MEIO CAMINHO — a janela mudou e a classe nao. Nao concluo. **")
    else:
        print("  ** os DOIS passos — a classe esta posta **")
    print()

    print("  --- e o transporte, NESTE estado ---")
    for linha in str(c.ev(expr)).split("\n"):
        print(f"    {linha}")
    print()

    r = c.cmd("Page.captureScreenshot", format="png")
    d = (r.get("result") or {}).get("data")
    if d:
        png = base64.b64decode(d)
        io.open(PRINT, "wb").write(png)
        print(f"  print .. {len(png)} bytes  sha256={hashlib.sha256(png).hexdigest()[:16]}...")
        print(f"  arquivo  sondas\\{os.path.basename(PRINT)}")
    print()
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
