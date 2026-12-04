"""A PONTE E O MINI PLAYER - no app de verdade, com as tres licoes aplicadas.

O QUE AS SONDAS ANTERIORES ERRARAM - e cada uma por um motivo diferente
=============================================================================
    1. liam o CAMPO ERRADO        (`tracks` em vez de `items`)
    2. liam no CONTEXTO ERRADO    (o isolado, onde o `window` nao e o da pagina)
    3. liam `None` e eu tratava como resposta

**Esta sonda nao repete nenhuma das tres:**

    * o alvo e a pagina do app (`41730`)
    * o `executionContextId` e o da PAGINA (o que tem `name` vazio)
    * e o `1+1` vem ANTES: se nao voltar `2`, ela PARA

O QUE ELA MEDE, na ordem em que o defeito acontece
=============================================================================
    1. a ponte existe no contexto da pagina?
    2. o `setMiniPlayer` responde?
    3. **a JANELA encolhe?**  (`outerWidth`/`outerHeight` = a janela DE VERDADE)
    4. o `body.is-mini-player` liga, e o `data-mini` casa com a largura?
    5. **a SAIDA aparece?**   (`#mini-player-toggle`, tamanho e posicao)
    6. **e a CAPA**           (proporcao desenhada contra a real)
    7. **e o PRINT**          (porque o ultimo passo e olhar)

**A PROVA NEGATIVA:** *ela mede a janela **antes e depois**.*
*Se as duas forem iguais, ela diz "NAO encolheu" — em vez de supor que funcionou.*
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

CDP = "http://127.0.0.1:9333"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRINT = os.path.join(APP, "sondas", "mini-player-app-real.png")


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
                c = m["params"]["context"]
                self.ctx[c["id"]] = c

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

    def ctx_pagina(self):
        for cid, c in self.ctx.items():
            if not c.get("name"):
                return cid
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

    def print_tela(self):
        r = self.cmd("Page.captureScreenshot", format="png")
        d = (r.get("result") or {}).get("data")
        return base64.b64decode(d) if d else None


JS_JANELA = "JSON.stringify({outer:[outerWidth,outerHeight], inner:[innerWidth,innerHeight]})"

JS_MEDIR = """JSON.stringify((() => {
  const bx = (sel) => {
    const e = document.querySelector(sel);
    if (!e) return null;
    const b = e.getBoundingClientRect(), cs = getComputedStyle(e);
    return { w: Math.round(b.width), h: Math.round(b.height),
             x: Math.round(b.x), y: Math.round(b.y),
             display: cs.display, vis: cs.visibility, op: cs.opacity };
  };
  const img = document.querySelector("#player-dock img, .player-dock img");
  let capa = null;
  if (img) {
    const b = img.getBoundingClientRect(), cs = getComputedStyle(img);
    const nw = img.naturalWidth, nh = img.naturalHeight;
    capa = { cx: Math.round(b.width), cy: Math.round(b.height), nw: nw, nh: nh,
             fit: cs.objectFit, pos: cs.position, inset: cs.inset,
             pc: b.height ? +(b.width / b.height).toFixed(2) : null,
             pi: (nw && nh) ? +(nw / nh).toFixed(2) : null };
    if (capa.pc && capa.pi) {
      capa.d = +(Math.max(capa.pc, capa.pi) / Math.min(capa.pc, capa.pi)).toFixed(2);
    }
  }
  const dock = document.querySelector("#player-dock, .player-dock");
  return {
    isMini: document.body.classList.contains("is-mini-player"),
    dataMini: document.body.dataset.mini || null,
    largura: innerWidth,
    dockHidden: dock ? dock.hasAttribute("hidden") : null,
    dock: bx("#player-dock, .player-dock"),
    shell: bx(".desktop-shell"),
    agora: bx("#player-dock .now-playing, .player-dock .now-playing"),
    toggle: bx("#mini-player-toggle"),
    capa: capa,
    fundo: getComputedStyle(document.body).backgroundColor,
  };
})())"""


def main():
    print("=" * 78)
    print("  A PONTE E O MINI PLAYER - no app de verdade")
    print("=" * 78)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** nenhuma pagina na 9333. O app esta aberto com ROQUETIFY_DEBUG?")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    c.cmd("Page.enable")
    time.sleep(1.2)

    print(f"  contexto da PAGINA: {c.ctx_pagina()}")
    if c.ev("1+1") != 2:
        print("  ** O INSTRUMENTO NAO RESPONDE no contexto da pagina. Nao concluo.")
        return 1
    print("  instrumento ok (1+1 = 2)")
    print()

    # 1. a ponte
    print("  --- 1. a ponte ---")
    print("    typeof roquetifyDesktop ... " + repr(c.ev("typeof window.roquetifyDesktop")))
    print("    metodos ................... " + repr(c.ev(
        "window.roquetifyDesktop ? Object.keys(window.roquetifyDesktop).join(',') : '-'")))
    print("    typeof setMiniPlayer ...... " + repr(c.ev(
        "window.roquetifyDesktop ? typeof window.roquetifyDesktop.setMiniPlayer : 'n/a'")))
    print("    a versao (Promise) ........ " + repr(c.ev(
        "window.roquetifyDesktop ? String(window.roquetifyDesktop.versao) : 'n/a'", await_p=True)))
    print("    a tela mostra ............. " + repr(c.ev(
        "(document.querySelector('#desktop-version')||{}).textContent || null")))
    print()

    # 2. a janela, ANTES
    print("  --- 2. a janela, ANTES ---")
    j0 = c.ev(JS_JANELA)
    print("    " + str(j0))
    m0 = json.loads(c.ev(JS_MEDIR))
    print("    is-mini=" + str(m0["isMini"]) + "  dockHidden=" + str(m0["dockHidden"]) +
          "  toggle=" + ("existe" if m0["toggle"] else "nao existe"))
    print()

    # 3. liga
    print("  --- 3. ligando o mini player, pelo caminho do app ---")
    r = c.ev("""(async () => {
      const d = window.roquetifyDesktop;
      if (!d || typeof d.setMiniPlayer !== 'function') return 'SEM PONTE';
      document.body.classList.add('is-mini-player');
      window.dispatchEvent(new Event('resize'));
      try { const x = await d.setMiniPlayer(true); return 'chamou: ' + JSON.stringify(x); }
      catch (e) { return 'erro: ' + String(e).slice(0, 90); }
    })()""", await_p=True)
    print("    " + str(r))
    time.sleep(3)

    print("  --- 4. a janela, DEPOIS ---")
    j1 = c.ev(JS_JANELA)
    print("    " + str(j1))
    encolheu = j0 != j1
    print("    ** a janela MUDOU? " + str(encolheu))
    print()

    m1 = json.loads(c.ev(JS_MEDIR))
    print("  --- 5. a tela ---")
    print("    is-mini=" + str(m1["isMini"]) + "  data-mini=" + repr(m1["dataMini"]) +
          "  fundo=" + str(m1["fundo"]) + "  dockHidden=" + str(m1["dockHidden"]))
    for nome in ("dock", "shell", "agora", "toggle"):
        e = m1[nome]
        if not e:
            print("    " + nome.ljust(8) + " ** nao existe")
            continue
        aviso = ""
        if nome == "toggle":
            if not (e["w"] and e["h"]):
                aviso = "   <<< INVISIVEL (0x0)"
            elif e["w"] < 28 or e["h"] < 28:
                aviso = "   <<< PEQUENO"
        print("    " + nome.ljust(8) + " x=" + str(e["x"]).rjust(4) + " y=" +
              str(e["y"]).rjust(4) + " " + str(e["w"]).rjust(4) + "x" +
              str(e["h"]).ljust(4) + " " + str(e["display"]).rjust(8) + aviso)
    print()

    capa = m1["capa"]
    print("  --- 6. A CAPA ---")
    if not capa:
        print("    ** sem imagem no dock - a proporcao NAO PODE ser medida")
    else:
        print("    natural " + str(capa["nw"]) + "x" + str(capa["nh"]) +
              " (prop " + str(capa["pi"]) + ")  ->  caixa " + str(capa["cx"]) + "x" +
              str(capa["cy"]) + " (prop " + str(capa["pc"]) + ")")
        print("    object-fit=" + str(capa["fit"]) + "  position=" + str(capa["pos"]) +
              "  inset=" + str(capa["inset"]))
        if capa.get("d"):
            print("    distorcao: " + str(capa["d"]) + "x  " +
                  ("OK" if capa["d"] < 1.25 else "** ESTICADA **"))
    print()

    png = c.print_tela()
    if png:
        open(PRINT, "wb").write(png)
        print("  --- 7. o print ---")
        print("    " + str(len(png)) + " bytes -> sondas\\" + os.path.basename(PRINT))
        print("    ** ABRA E OLHE - e o passo que nenhum numero substitui **")
    print()

    print("=" * 78)
    print("  --- o veredito ---")
    print("    a ponte existe ........ " + str(c.ev("typeof window.roquetifyDesktop") == "object"))
    print("    a janela encolheu ..... " + str(encolheu))
    print("    a saida e visivel ..... " + str(bool(m1["toggle"] and m1["toggle"]["w"] and m1["toggle"]["h"])))
    if capa and capa.get("d"):
        print("    a capa preserva ....... " + str(capa["d"] < 1.25) + "  (distorcao " + str(capa["d"]) + "x)")
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
