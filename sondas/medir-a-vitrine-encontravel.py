"""A VITRINE FICOU ENCONTRAVEL? - o `title`, o `V`, e o que muda na tela.

O DEFEITO, medido
=============================================================================
**`index.html:317` — o botao tinha SO isto:**

    aria-label="Abrir a vitrine"

> ***O `aria-label` serve ao LEITOR DE TELA. Para quem enxerga, havia um
> retangulo com um triangulo de play dentro — ao lado de cinco outros icones
> pequenos e sem rotulo.***

**E o operador disse:** *"ainda nao achei as vitrinis de musica"* — *tendo
mandado print dela.*

O QUE ESTA SONDA MEDE
=============================================================================
    1. o `title` do botao — *existe, e diz o atalho?*
    2. o `aria-label` — *ficou intacto para quem usa leitor de tela?*
    3. **e o `V` abre a vitrine?** — *medido pelo `#vitrine` visivel, e nao
       pelo codigo*

**A PROVA NEGATIVA:** *ela mede a vitrine **antes** de apertar o `V`.*
*Se ja estiver aberta, ela **fecha e mede de novo** — senao o "abriu" nao
provaria nada.*
"""

import base64
import hashlib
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
PRINT = os.path.join(APP, "sondas", "vitrine-encontravel.png")

LER_BOTAO = (
    "(function(){"
    "  var b = document.getElementById('vitrine-toggle');"
    "  if (!b) return 'botao=AUSENTE';"
    "  var r = b.getBoundingClientRect();"
    "  return 'title=' + JSON.stringify(b.getAttribute('title')) +"
    "   ' || aria-label=' + JSON.stringify(b.getAttribute('aria-label')) +"
    "   ' || tamanho=' + Math.round(r.width) + 'x' + Math.round(r.height);"
    "})()"
)

# **a vitrine esta ABERTA?** — pelo que a tela mostra, e nao por uma variavel
ESTA_ABERTA = (
    "(function(){"
    "  var v = document.getElementById('vitrine');"
    "  if (!v) return 'vitrine=AUSENTE';"
    "  var cs = getComputedStyle(v);"
    "  var r = v.getBoundingClientRect();"
    "  var aberto = !v.hidden && cs.display !== 'none' && r.width > 0 && r.height > 0;"
    "  return aberto;"
    "})()"
)

JS_V = ("document.dispatchEvent(new KeyboardEvent('keydown',"
        " {key:'v', bubbles:true, cancelable:true})); 'enviado'")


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
        while time.time() - t0 < 12:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.03)
        return {}

    def ev(self, expr, await_p=False):
        r = self.cmd("Runtime.evaluate", expression=expr, returnByValue=True,
                     awaitPromise=await_p, userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            return "** " + str(res["exceptionDetails"].get("text"))[:70]
        return (res.get("result") or {}).get("value")

    def ok(self, tent=30):
        for _ in range(tent):
            if self.ev("1+1") == 2:
                return True
            time.sleep(0.6)
        return False


def main():
    print("=" * 78)
    print("  A VITRINE FICOU ENCONTRAVEL?")
    print("=" * 78)
    print()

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
    print("  instrumento ok")
    print()

    print("  --- 1. o botao ---")
    print(f"    {c.ev(LER_BOTAO)}")
    print()

    print("  --- 2. a vitrine ANTES (a prova negativa) ---")
    antes = c.ev(ESTA_ABERTA)
    print(f"    aberta = {antes}")
    if antes is True:
        print("    (ja estava aberta — fechando, para o teste valer)")
        c.ev(JS_V)
        time.sleep(1.2)
        antes = c.ev(ESTA_ABERTA)
        print(f"    agora  = {antes}")
    print()

    print("  --- 3. o `V` ---")
    c.ev(JS_V)
    time.sleep(1.5)
    depois = c.ev(ESTA_ABERTA)
    print(f"    depois do `V`: aberta = {depois}")
    if antes is False and depois is True:
        print("    ** O `V` ABRIU A VITRINE **")
    elif antes is True and depois is False:
        print("    ** o `V` FECHOU — o atalho alterna, e funcionou **")
    else:
        print(f"    ** nao mudou ({antes} -> {depois}) — com evento sintetico,")
        print("       `isTrusted` e false, e isso NAO prova que a tecla real falha **")
    print()

    # **deixa aberta para o print**
    if depois is not True:
        c.ev("document.getElementById('vitrine-toggle').click()")
        time.sleep(1.5)
    r = c.cmd("Page.captureScreenshot", format="png")
    d = (r.get("result") or {}).get("data")
    if d:
        png = base64.b64decode(d)
        open(PRINT, "wb").write(png)
        print(f"  print .. {len(png)} bytes  sha256={hashlib.sha256(png).hexdigest()[:16]}...")
        print(f"  arquivo  sondas\\{os.path.basename(PRINT)}")
    print()
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
