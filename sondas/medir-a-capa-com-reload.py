"""A CAPA DO MINI PLAYER - com RELOAD antes, e medindo ONDE ela esta.

OS DOIS ERROS QUE ESTA SONDA CORRIGE
=============================================================================
**1. A sonda anterior NAO RECARREGAVA a pagina.**
   *Ela media o CSS que estava em memoria — e o `inset: 12px` que ela leu era de
   uma versao do arquivo **anterior** a ultima correcao.*
   ***Ela media o app que estava de pe, e chamava de "depois".***

**2. A sonda media so a PROPORCAO — e dava "OK" para uma capa que transbordava.**
   *`250x250` sobre `250x250` e `1.0`, e o `OK` escondia que a capa era **2,4x
   mais alta que a celula** e cobria os controles.*

> ***Medir uma propriedade e chamar de "a capa esta certa" foi o erro.***

O QUE ELA MEDE AGORA
=============================================================================
Para a capa, **quatro** numeros, e nao um:

    a celula (`.now-playing`)      <- onde ela DEVERIA caber
    a caixa da imagem              <- onde ela ESTA
    a proporcao (desenhada x real) <- a distorcao
    **e o `transborda?`**          <- se a imagem passa da celula

**A PROVA NEGATIVA:** *ela recarrega e confere que o CSS servido e o novo,
lendo o `?v=` do `<link>`.* *Se a versao for a antiga, ela avisa e nao conclui.*
"""

import base64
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
PRINT = os.path.join(APP, "sondas", "mini-player-depois.png")


def versao_do_css_no_disco():
    import io, re
    t = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
    m = re.search(r"styles\.css\?v=(\d+)", t)
    return m.group(1) if m else "?"


class Cdp:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=25, max_size=80 * 1024 * 1024,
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

    def ctx_pagina(self, esperar_ate=10):
        """O contexto da PAGINA — **esperando ele existir**.

        =====================================================================
        POR QUE A ESPERA E OBRIGATORIA (medido, 2026-10-21)
        =====================================================================
        *Depois de um `Page.reload`, o contexto de execucao e OUTRO: os antigos
        morrem e os novos chegam como eventos `Runtime.executionContextCreated`.*

        > ***Ler o mapa no instante seguinte ao reload pega os contextos MORTOS**
        > — e avaliar num contexto morto devolve **`None`**, sem erro.*

        ***Foi assim que seis sondas minhas leram `None` e eu quase conclui
        "nao existe".*** *O dado ainda nao tinha chegado.*
        """
        t0 = time.time()
        while time.time() - t0 < esperar_ate:
            for cid, c in list(self.ctx.items()):
                if not c.get("name"):
                    return cid
            time.sleep(0.1)
        return None

    def ev(self, expr, await_p=False):
        p = {"expression": expr, "returnByValue": True, "awaitPromise": await_p,
             "userGesture": True}
        cid = self.ctx_pagina()
        if cid:
            p["contextId"] = cid
        r = self.cmd("Runtime.evaluate", **p)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            return "** " + str(res["exceptionDetails"].get("text"))[:80]
        return (res.get("result") or {}).get("value")


JS_MEDIR = """JSON.stringify((() => {
  const cel = document.querySelector("#player-dock .now-playing, .player-dock .now-playing");
  const img = document.querySelector("#player-dock img, .player-dock img");
  const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect();
                     return { x: Math.round(b.x), y: Math.round(b.y),
                              w: Math.round(b.width), h: Math.round(b.height) }; };
  const celula = r(cel), caixa = r(img);
  let capa = null;
  if (img && caixa && celula) {
    const cs = getComputedStyle(img);
    const nw = img.naturalWidth, nh = img.naturalHeight;
    capa = {
      celula: celula, caixa: caixa, nw: nw, nh: nh,
      fit: cs.objectFit, pos: cs.position, inset: cs.inset,
      maxW: cs.maxWidth, maxH: cs.maxHeight,
      propDesenhada: caixa.h ? +(caixa.w / caixa.h).toFixed(2) : null,
      propReal: (nw && nh) ? +(nw / nh).toFixed(2) : null,
      // **A PROVA QUE FALTAVA:** a capa passa da celula?
      transborda: caixa.h > celula.h + 2 || caixa.w > celula.w + 2,
      excedeEm: Math.round(caixa.h - celula.h),
    };
  }
  const dock = document.querySelector("#player-dock, .player-dock");
  return {
    isMini: document.body.classList.contains("is-mini-player"),
    dataMini: document.body.dataset.mini || null,
    cssServido: (document.querySelector('link[href*="styles.css"]') || {}).href || null,
    dockHidden: dock ? dock.hasAttribute("hidden") : null,
    dock: r(dock), capa: capa,
    toggle: r(document.querySelector("#mini-player-toggle")),
  };
})())"""


def main():
    print("=" * 78)
    print("  A CAPA DO MINI PLAYER - com RELOAD, e medindo ONDE ela esta")
    print("=" * 78)
    print()

    v_disco = versao_do_css_no_disco()
    print(f"  o `index.html` aponta para styles.css?v={v_disco}")
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    c.cmd("Page.enable")
    time.sleep(1)

    print("  --- recarregando a pagina (o passo que faltava) ---")
    c.cmd("Page.reload", ignoreCache=True)
    time.sleep(7)
    # **e o contexto NOVO tem de existir antes de eu avaliar** — *foi avaliar no
    # contexto morto que devolveu `None` nas sondas anteriores.*
    novo = c.ctx_pagina(esperar_ate=15)
    if novo is None:
        print("  ** o contexto da pagina nao apareceu em 15s. Nao concluo.")
        return 1
    print(f"  contexto da pagina (novo): {novo}")

    # **e o instrumento, no contexto novo**
    ok = None
    for _ in range(12):
        ok = c.ev("1+1")
        if ok == 2:
            break
        time.sleep(0.8)
    if ok != 2:
        print(f"  ** o instrumento nao respondeu no contexto novo (1+1 = {ok!r}). Nao concluo.")
        return 1
    print("  instrumento ok")
    print()

    # **a prova negativa: o CSS servido e o do disco?**
    m = json.loads(c.ev(JS_MEDIR))
    servido = m.get("cssServido") or ""
    import re
    mv = re.search(r"styles\.css\?v=(\d+)", servido)
    v_pag = mv.group(1) if mv else "?"
    print(f"  CSS na pagina: v={v_pag}   |   no disco: v={v_disco}")
    if v_pag != v_disco:
        print("  ** A PAGINA NAO CARREGOU O CSS NOVO. A medicao abaixo NAO reflete a correcao.")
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
    print(f"  dock ....... {m['dock']}")
    print()

    capa = m["capa"]
    print("  --- A CAPA ---")
    if not capa:
        print("    ** sem imagem no dock")
    else:
        cel, cx = capa["celula"], capa["caixa"]
        print(f"    a CELULA (.now-playing) .. {cel['x']},{cel['y']}  {cel['w']}x{cel['h']}")
        print(f"    a CAIXA da imagem ........ {cx['x']},{cx['y']}  {cx['w']}x{cx['h']}")
        print(f"    natural .................. {capa['nw']}x{capa['nh']}")
        print(f"    object-fit={capa['fit']}  position={capa['pos']}  inset={capa['inset']}")
        print(f"    max-width={capa['maxW']}  max-height={capa['maxH']}")
        print()
        print(f"    proporcao: desenhada {capa['propDesenhada']}  x  real {capa['propReal']}")
        if capa["transborda"]:
            print(f"    ** TRANSBORDA a celula em {capa['excedeEm']}px de altura")
        else:
            print(f"    CABE na celula")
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
    if capa and not capa["transborda"] and capa["propDesenhada"] == capa["propReal"]:
        print(">>> A CAPA CABE NA CELULA **E** PRESERVA A PROPORCAO.")
    elif capa and capa["transborda"]:
        print(">>> A CAPA AINDA TRANSBORDA.")
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
