"""A CAPA DO MINI PLAYER - a medicao que faltava, com o instrumento PROVADO.

AS TRES LICOES, aplicadas
=============================================================================
    1. **o campo certo**       - `.now-playing img`, e nao `img` qualquer
    2. **o contexto certo**    - o que devolve `typeof roquetifyDesktop = object`
    3. **o instrumento primeiro** - `1+1` tem de vir `2` ANTES de qualquer conclusao

**E a quarta, que eu aprendi agora:** *o contexto novo de um reload **aparece na
lista antes de aceitar avaliacao*** — *entao a espera e por "o `1+1` responde", e
nao por "passaram N segundos".*

O QUE ELA MEDE — e sao QUATRO numeros, nao um
=============================================================================
    a CELULA (`.now-playing`)       <- onde a capa DEVERIA caber
    a CAIXA da imagem               <- onde ela ESTA
    a proporcao (desenhada x real)  <- a distorcao
    **transborda?**                 <- se ela passa da celula

**A PROVA NEGATIVA:** *a versao do CSS na pagina contra a do disco.*
*O `inset` computado diz qual regra venceu — e eu tenho as duas versoes.*
"""

import base64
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
PRINT = os.path.join(APP, "sondas", "mini-player-corrigido.png")


def versao_no_disco():
    import io
    t = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
    m = re.search(r"styles\.css\?v=(\d+)", t)
    return m.group(1) if m else "?"


JS_MEDIR = """JSON.stringify((() => {
  const cel = document.querySelector("#player-dock .now-playing, .player-dock .now-playing");
  const img = document.querySelector("#player-dock img, .player-dock img");
  const dock = document.querySelector("#player-dock, .player-dock");
  const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect();
                     return { x: Math.round(b.x), y: Math.round(b.y),
                              w: Math.round(b.width), h: Math.round(b.height) }; };
  const celula = r(cel), caixa = r(img);
  let capa = null;
  if (img && caixa && celula) {
    const cs = getComputedStyle(img);
    const nw = img.naturalWidth, nh = img.naturalHeight;
    capa = {
      celula, caixa, nw, nh,
      fit: cs.objectFit, pos: cs.position, inset: cs.inset,
      maxW: cs.maxWidth, maxH: cs.maxHeight,
      propDesenhada: caixa.h ? +(caixa.w / caixa.h).toFixed(2) : null,
      propReal: (nw && nh) ? +(nw / nh).toFixed(2) : null,
      transborda: (caixa.h > celula.h + 2) || (caixa.w > celula.w + 2),
      excedeEm: Math.round(caixa.h - celula.h),
    };
  }
  return {
    isMini: document.body.classList.contains("is-mini-player"),
    dataMini: document.body.dataset.mini || null,
    href_css: (document.querySelector('link[href*="styles.css"]') || {}).href || null,
    dockHidden: dock ? dock.hasAttribute("hidden") : null,
    dock: r(dock), capa,
    toggle: r(document.querySelector("#mini-player-toggle")),
    versaoNaTela: (document.querySelector("#desktop-version") || {}).textContent || null,
    ponte: typeof window.roquetifyDesktop,
  };
})())"""


class Cdp:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=30, max_size=80 * 1024 * 1024,
                                    suppress_origin=True)
        self.n, self.resp, self.ctx = 0, {}, {}
        threading.Thread(target=self._ler, daemon=True).start()

    def _ler(self):
        while True:
            try:
                m = json.loads(self.ws.recv())
            except Exception:
                return
            if "id" in m:
                self.resp[m["id"]] = m
            elif m.get("method") == "Runtime.executionContextCreated":
                self.ctx[m["params"]["context"]["id"]] = m["params"]["context"]
            elif m.get("method") == "Runtime.executionContextsCleared":
                self.ctx.clear()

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

    def esperar_instrumento(self, tentativas=25):
        """**A espera e por 'o `1+1` responde'** — nao por tempo."""
        for _ in range(tentativas):
            if self.ev("1+1") == 2:
                return True
            time.sleep(0.6)
        return False


def main():
    print("=" * 78)
    print("  A CAPA DO MINI PLAYER - medicao com instrumento provado")
    print("=" * 78)
    print()

    v_disco = versao_no_disco()
    print(f"  styles.css no disco: v={v_disco}")
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    c.cmd("Page.enable")
    if not c.esperar_instrumento():
        print("  ** o instrumento nao respondeu. Nao concluo.")
        return 1
    print("  instrumento ok (1+1 = 2)")
    print()

    print("  --- recarregando para pegar o CSS novo ---")
    c.cmd("Page.reload", ignoreCache=True)
    c.ctx.clear()
    if not c.esperar_instrumento(35):
        print("  ** apos o reload, o instrumento nao voltou em ~20s. Nao concluo.")
        return 1
    print("  instrumento ok apos o reload")
    print()

    m = json.loads(c.ev(JS_MEDIR))
    v_pag = (re.search(r"styles\.css\?v=(\d+)", m.get("href_css") or "") or [None, "?"])[1]
    print(f"  CSS na pagina: v={v_pag}  |  no disco: v={v_disco}   " +
          ("IGUAL" if v_pag == v_disco else "** DIFERENTE **"))
    print(f"  a ponte: {m['ponte']}   a tela mostra: {m.get('versaoNaTela')!r}")
    print()

    # **liga o mini player**
    c.ev("""(async () => {
      document.body.classList.add('is-mini-player');
      window.dispatchEvent(new Event('resize'));
      const d = window.roquetifyDesktop;
      if (d && typeof d.setMiniPlayer === 'function') { try { await d.setMiniPlayer(true); } catch {} }
      return true;
    })()""", await_p=True)
    time.sleep(2.5)

    m = json.loads(c.ev(JS_MEDIR))
    print(f"  is-mini={m['isMini']}  data-mini={m['dataMini']!r}  dockHidden={m['dockHidden']}")
    print(f"  dock ... {m['dock']}")
    print()

    capa = m["capa"]
    print("  --- A CAPA: os QUATRO numeros ---")
    if not capa:
        print("    ** sem imagem no dock")
    else:
        cel, cx = capa["celula"], capa["caixa"]
        print(f"    1. a CELULA ......... {cel['x']},{cel['y']}  {cel['w']}x{cel['h']}")
        print(f"    2. a CAIXA .......... {cx['x']},{cx['y']}  {cx['w']}x{cx['h']}")
        print(f"    3. a proporcao ...... desenhada {capa['propDesenhada']}  x  real {capa['propReal']}")
        print(f"    4. transborda? ...... {capa['transborda']}  ({capa['excedeEm']:+d}px de altura)")
        print()
        print(f"    object-fit={capa['fit']}  position={capa['pos']}  inset={capa['inset']}")
        print(f"    max-width={capa['maxW']}  max-height={capa['maxH']}")
        print(f"    natural={capa['nw']}x{capa['nh']}")
    print()
    print(f"  a saida (toggle): {m['toggle']}")
    print()

    r = c.cmd("Page.captureScreenshot", format="png")
    d = (r.get("result") or {}).get("data")
    if d:
        open(PRINT, "wb").write(base64.b64decode(d))
        print(f"  print -> sondas\\{os.path.basename(PRINT)}")
    print()

    print("=" * 78)
    if capa:
        cabe = not capa["transborda"]
        prop = capa["propDesenhada"] == capa["propReal"]
        print(f"    a capa CABE na celula ..... {cabe}")
        print(f"    a capa PRESERVA a prop .... {prop}")
        if cabe and prop:
            print(">>> CORRIGIDO: a capa cabe E preserva a proporcao.")
        elif not cabe:
            print(">>> A CAPA AINDA TRANSBORDA a celula.")
        else:
            print(">>> A capa cabe, e a proporcao nao bate exatamente.")
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
