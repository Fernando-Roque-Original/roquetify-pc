"""O FOCO FORCADO - a correcao que vale para TODA sonda que mede animacao.

O DEFEITO DO INSTRUMENTO, e ele me enganou TRES vezes no mesmo dia
=============================================================================
**MEDIDO em 22/10/2026, e a sequencia inteira:**

    === ANTES de forcar o foco ===
        document.hidden = **true**    visibilityState = hidden    hasFocus = **false**

        o #player-dock:  opacity = **0**
                         animation-name = dock-enter
                         playState = **running**
                         currentTime = **0**      <<< congelado
                         getAnimations = 1

        animationstart em 2s: **0**    animationend em 2s: **0**

    === DEPOIS de Emulation.setFocusEmulationEnabled + Page.bringToFront ===
        document.hidden = **false**   visibilityState = visible   hasFocus = **true**
        o #player-dock:  opacity = **1**   animation-name = **none**   getAnimations = **0**

> ***O navegador NAO roda animacoes numa pagina `hidden` - *e o Chrome via CDP
> deixa a pagina `hidden` quando a janela esta sem foco.***
>
> ***Entao TODA medicao de animacao dava `currentTime: 0`** - *e eu li isso como
> "a animacao esta quebrada" TRES vezes.*

AS TRES LEITURAS ERRADAS QUE ISTO CAUSOU
=============================================================================
    1. "o dock esta invisivel por um defeito de animacao"
       -> **era artefato.** *com a pagina visivel, `opacity = 1`*

    2. "a animacao reinicia em loop"
       -> **nao reinicia.** *zero `animationstart` porque ela NUNCA comeca*

    3. "o `fill-mode: none` deixa o `opacity: 0`"
       -> **nao deixa.** *com a pagina visivel, `animation-name = none` e `opacity = 1`*

> ***E a licao nº 4 do goal, tres vezes seguidas:***
> *"Medir o estado ERRADO e ler o numero como se fosse do certo."*

COMO USAR
=============================================================================
    from foco import Cdp         # ou copiar as 3 linhas

    c = Cdp(ws_url)
    c.forcar_foco()               # <<< ANTES de medir qualquer animacao
    assert c.ev("document.hidden") is False, "a pagina ainda esta hidden"

**As tres linhas, se voce nao quiser a classe:**

    cmd("Emulation.setFocusEmulationEnabled", enabled=True)
    cmd("Page.bringToFront")
    # e conferir: document.hidden tem de ser False
"""

import json
import threading
import time


class Cdp:
    """Uma conexao CDP com o foco forcado - o minimo para medir animacao."""

    def __init__(self, url, timeout=30):
        try:
            from websocket import create_connection
        except ImportError:
            raise SystemExit("  ** falta o `websocket-client`")
        self.ws = create_connection(url, timeout=timeout,
                                    max_size=80 * 1024 * 1024, suppress_origin=True)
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
        try:
            self.ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        except Exception:
            return {}
        t0 = time.time()
        while time.time() - t0 < 25:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.04)
        return {}

    def ev(self, expr):
        r = self.cmd("Runtime.evaluate", expression=expr, returnByValue=True,
                     userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            ex = res["exceptionDetails"]
            return "** " + str(ex.get("text") or "")[:200]
        return (res.get("result") or {}).get("value")

    # =======================================================================
    # **O METODO, e ele muda tudo o que mede animacao**
    # =======================================================================
    def forcar_foco(self, tentativas=8):
        """Faz a pagina ficar VISIVEL, e confirma antes de devolver.

        ***Sem isto, toda animacao mede `currentTime: 0` - *e parece quebrada.***

        Devolve `True` quando `document.hidden` e `False`.
        """
        self.cmd("Runtime.enable")
        self.cmd("Page.enable")
        for _ in range(20):
            if self.ev("1+1") == 2:
                break
            time.sleep(0.4)

        self.cmd("Emulation.setFocusEmulationEnabled", enabled=True)
        self.cmd("Page.bringToFront")

        for _ in range(tentativas):
            time.sleep(0.4)
            estado = self.ev(
                "(function(){return document.hidden + '|' + document.hasFocus();})()")
            if estado == "false|true":
                return True
        return False

    def recarregar(self, espera=4):
        """Recarrega e espera o app voltar - *a licao nº 6 do goal.*"""
        self.cmd("Page.reload", ignoreCache=True)
        for _ in range(40):
            time.sleep(1)
            if self.ev("1+1") == 2:
                break
        time.sleep(espera)

    def versao_do_css(self):
        """O `?v=` que a PAGINA carregou - *e nao o do disco.*"""
        return self.ev("""(function(){
          var o = [];
          for (var i = 0; i < document.styleSheets.length; i++) {
            o.push((document.styleSheets[i].href || 'inline').split('/').pop());
          }
          return o.join('  |  ');
        })()""")

    def capturar(self, caminho, clip=None):
        """Um print de verdade, em base64 decodificado."""
        import base64
        p = {"format": "png", "captureBeyondViewport": False}
        if clip:
            p["clip"] = clip
        r = self.cmd("Page.captureScreenshot", **p)
        d = (r.get("result") or {}).get("data")
        if not d:
            return None
        with open(caminho, "wb") as f:
            f.write(base64.b64decode(d))
        return caminho


if __name__ == "__main__":
    import urllib.request
    alvos = json.loads(urllib.request.urlopen("http://127.0.0.1:9333/json/list",
                                              timeout=8).read())
    alvo = next((a for a in alvos
                 if a.get("type") == "page" and "sw.js" not in a.get("url", "")), None)
    if not alvo:
        raise SystemExit("  ** sem pagina na 9333")

    c = Cdp(alvo["webSocketDebuggerUrl"])
    print("  forcando o foco...")
    ok = c.forcar_foco()
    print(f"  visivel: {ok}")
    print(f"  o CSS que a pagina carregou: {c.versao_do_css()}")
    print(f"  document.hidden = {c.ev('document.hidden')}")
    print(f"  hasFocus = {c.ev('document.hasFocus()')}")
    c.ws.close()
