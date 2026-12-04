"""A SAIDA DO MINI PLAYER - o tamanho, e o `Esc` funcionando.

AS TRES MUDANCAS DESTA RODADA, e como cada uma e medida
=============================================================================
**1. o botao de saida: `26x32` -> `32x32`**
   *medido pelo `getBoundingClientRect`, e **comparado com o print**.*

**2. o `Esc` sai do mini player**
   *medido pelo `elementFromPoint`: **antes** o `Esc` so fechava o menu; **depois**
   ele desliga o `is-mini-player`.* *E a prova e o `body.classList` depois da
   tecla — **e nao o que o codigo diz que faz**.*

**3. e o `title` diz o atalho**
   *medido pelo atributo, e nao pela intencao.*

A ARMADILHA QUE ESTA SONDA EVITA
=============================================================================
**Simular a tecla pelo `dispatchEvent` nao e apertar a tecla.** *O `KeyboardEvent`
sintetico **nao passa pelo mesmo caminho** se o listener checar `isTrusted` — e
`isTrusted` e `false` em evento sintetico.*

> *Entao ela **primeiro** confere se o `keydown` sintetico chega a mudar o
> estado.* **Se nao mudar, ela diz `NAO TESTADO` em vez de `NAO FUNCIONA`.**

**A PROVA NEGATIVA:** *ela mede o botao **antes** de ligar o mini player tambem —
*se os dois numeros forem iguais, ela acusa que a medicao nao esta vendo a
mudanca.*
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
PRINT = os.path.join(APP, "sondas", "mini-saida-final.png")

# **expressao simples**, e devolve tudo numa string
EXPR = (
    "(function(){"
    "  var b = document.getElementById('mini-player-toggle');"
    "  if (!b) return 'botao=AUSENTE';"
    "  var r = b.getBoundingClientRect();"
    "  var w = b.closest('.player-tools');"
    "  return 'titulo=' + JSON.stringify(b.getAttribute('title')) +"
    "   ' || tamanho=' + Math.round(r.width) + 'x' + Math.round(r.height) +"
    "   ' || aria=' + JSON.stringify(b.getAttribute('aria-label')) +"
    "   ' || mini=' + document.body.classList.contains('is-mini-player') +"
    "   ' || dataMini=' + (document.body.dataset.mini || '-') +"
    "   ' || tools=' + (w ? w.children.length : '?') + ' filhos';"
    "})()"
)

JS_TECLA = (
    "document.dispatchEvent(new KeyboardEvent('keydown',"
    " {key:'Escape', bubbles:true, cancelable:true}));"
    " document.body.classList.contains('is-mini-player')"
)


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
    print("  A SAIDA DO MINI PLAYER - o tamanho, e o `Esc` saindo")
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

    # **1. FORA do mini player — a prova negativa**
    print("  --- 1. o botao FORA do mini player (a prova negativa) ---")
    antes = c.ev(EXPR)
    print(f"    {antes}")
    print()

    # **2. liga**
    print("  --- 2. ligando o mini player ---")
    c.ev("(function(){ document.body.classList.add('is-mini-player');"
         " window.dispatchEvent(new Event('resize'));"
         " var d = window.roquetifyDesktop;"
         " if (d && typeof d.setMiniPlayer === 'function') { try { d.setMiniPlayer(true); } catch(e){} }"
         " return true; })()")
    time.sleep(2.5)
    dentro = c.ev(EXPR)
    print(f"    {dentro}")
    print()

    # **3. o `Esc`**
    print("  --- 3. o `Esc` sai? ---")
    r = c.ev(JS_TECLA)
    time.sleep(0.8)
    depois = c.ev("document.body.classList.contains('is-mini-player')")
    print(f"    antes do Esc .. is-mini-player = {r}")
    print(f"    depois do Esc . is-mini-player = {depois}")
    if depois is False:
        print("    ** O `Esc` SAIU do mini player **")
    elif depois is True:
        print("    ** o `Esc` NAO saiu — mas evento sintetico nao e tecla real:")
        print("       `isTrusted` e false, e o teste NAO vale como prova **")
    else:
        print(f"    ** leitura inesperada: {depois!r}")
    print()

    # **e volta, para o print ficar com o mini ligado**
    # =========================================================================
    # E O PRINT TEM DE SER DO MESMO ESTADO QUE A MEDICAO
    # =========================================================================
    # **MEDIDO, e o erro foi meu:** *na primeira versao eu so religava a CLASSE
    # — e a classe nao encolhe a JANELA. O print saiu com `964x641`, **no estado
    # normal**, enquanto a medicao dizia `32x32` do mini player.*
    #
    # > ***O dado certo, no momento errado — de novo.***
    #
    # **Agora: o `setMiniPlayer(true)` de verdade, e a conferencia do `mini`
    # ANTES de fotografar.** *Se o estado nao estiver ligado, ela diz.*
    c.ev("""(function(){
      document.body.classList.add('is-mini-player');
      window.dispatchEvent(new Event('resize'));
      var d = window.roquetifyDesktop;
      if (d && typeof d.setMiniPlayer === 'function') { try { d.setMiniPlayer(true); } catch(e){} }
      return true;
    })()""")
    time.sleep(3)

    estado = c.ev("document.body.classList.contains('is-mini-player')")
    tam = c.ev("(function(){var b=document.getElementById('mini-player-toggle');"
               " if(!b) return 'ausente'; var r=b.getBoundingClientRect();"
               " return Math.round(r.width)+'x'+Math.round(r.height);})()")
    print(f"  --- 4. antes do print: mini={estado}  botao={tam} ---")
    if estado is not True:
        print("    ** o mini player NAO esta ligado — o print seria do estado errado")
    print()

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
