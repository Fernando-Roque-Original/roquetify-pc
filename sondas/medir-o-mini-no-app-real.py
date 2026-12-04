"""O MINI PLAYER NO APP DE VERDADE - pelo CDP da porta 9333, e OLHANDO.

POR QUE ESTA SONDA E DIFERENTE DAS OUTRAS
=============================================================================
As anteriores rodavam **Chromium headless**, e mediam:

    player-dock ... 0x0  display=none   hidden=True

*porque o dock so aparece quando ha faixa tocando, e **o headless bloqueia o
autoplay**.* **A sonda media um player que nao deveria aparecer.**

Esta fala com **o Electron de verdade**:

    9333 ....... a porta que EU abri (a `9222` estava ocupada pelo Spotify)
    41730 ...... a janela do app
    autoplay ... liberado pelo `autoplay-policy` do main.mjs

O QUE ELA MEDE
=============================================================================
1. **toca uma faixa** pelo caminho do usuario, e confirma que o dock saiu do `hidden`;
2. **a CAPA** - proporcao desenhada contra a real, e o `object-fit` computado;
3. **a SAIDA** (`#mini-player-toggle`) - existe, onde, e de que tamanho;
4. **liga o mini player** e le o `data-mini`;
5. **e tira um PRINT** - porque o ultimo passo e olhar.

**A PROVA NEGATIVA:** *ela le o `hidden` do dock ANTES e DEPOIS de tocar.*
*Se ele nao mudar, ela diz que a medicao da capa NAO VALE - em vez de reportar
um `0x0` como se fosse resultado.*
"""

import base64
import json
import os
import sys
import time
import urllib.request

try:
    from websocket import create_connection  # websocket-client
except ImportError:
    print("  ** falta o `websocket-client`. Instale: pip install websocket-client")
    raise SystemExit(1)

CDP = "http://127.0.0.1:9333"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(APP, "sondas", "mini-player-no-app-real.png")


class Alvo:
    """Uma conexao CDP simples: uma pagina, um WebSocket, comandos com id."""

    def __init__(self, ws_url):
        self.ws = create_connection(ws_url, timeout=30, max_size=200 * 1024 * 1024)
        self.n = 0

    def cmd(self, metodo, **params):
        self.n += 1
        self.ws.send(json.dumps({"id": self.n, "method": metodo, "params": params}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get("id") == self.n:
                if "error" in msg:
                    raise RuntimeError(msg["error"].get("message", "erro CDP"))
                return msg.get("result", {})

    def js(self, expressao, await_promise=False):
        r = self.cmd("Runtime.evaluate", expression=expressao, returnByValue=True,
                     awaitPromise=await_promise, userGesture=True)
        if r.get("exceptionDetails"):
            return {"__erro": str(r["exceptionDetails"].get("text"))[:120]}
        return r.get("result", {}).get("value")

    def print_tela(self):
        r = self.cmd("Page.captureScreenshot", format="png")
        return base64.b64decode(r["data"])


def acha_a_pagina():
    with urllib.request.urlopen(f"{CDP}/json/list", timeout=8) as r:
        alvos = json.loads(r.read())
    for a in alvos:
        if a.get("type") == "page" and "41730" in (a.get("url") or ""):
            return a
    return None


JS_ESTADO_INICIAL = """() => {
  const dock = document.querySelector("#player-dock, .player-dock");
  const a = document.querySelector("audio");
  return {
    dockHidden: dock ? dock.hasAttribute("hidden") : null,
    dockDisplay: dock ? getComputedStyle(dock).display : null,
    tocando: a ? !a.paused : null,
    faixa: document.querySelector("#player-title")?.textContent?.trim() || null,
    hash: location.hash,
    isMini: document.body.classList.contains("is-mini-player"),
  };
}"""

JS_TOCAR = """async () => {
  const a = document.querySelector("audio");
  if (a && !a.paused) return { jaTocava: true };
  location.hash = "#/search";
  await new Promise((r) => setTimeout(r, 3000));
  const campo = document.querySelector('#search-input, input[type="search"], input[placeholder*="trecho"]');
  if (campo) {
    campo.focus();
    campo.value = "the weeknd blinding lights";
    campo.dispatchEvent(new Event("input", { bubbles: true }));
    campo.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await new Promise((r) => setTimeout(r, 8000));
  }
  const b = [...document.querySelectorAll("button")].find((x) => /^ouvir/i.test((x.textContent||"").trim()));
  if (b) { b.click(); await new Promise((r) => setTimeout(r, 8000)); }
  const a2 = document.querySelector("audio");
  return { achouBotao: !!b, tocando: a2 ? !a2.paused : false,
           src: a2 ? (a2.currentSrc || "").slice(0, 50) : null };
}"""

JS_MEDIR = """() => {
  const g = (sel) => {
    const e = document.querySelector(sel);
    if (!e) return null;
    const b = e.getBoundingClientRect(), cs = getComputedStyle(e);
    return { w: Math.round(b.width), h: Math.round(b.height),
             x: Math.round(b.x), y: Math.round(b.y),
             display: cs.display, position: cs.position };
  };
  const dock = document.querySelector("#player-dock, .player-dock");
  const img = document.querySelector("#player-dock img, .player-dock img");
  let capa = null;
  if (img) {
    const b = img.getBoundingClientRect(), cs = getComputedStyle(img);
    const nw = img.naturalWidth, nh = img.naturalHeight;
    capa = {
      caixaW: Math.round(b.width), caixaH: Math.round(b.height),
      naturalW: nw, naturalH: nh,
      propCaixa: b.height ? +(b.width / b.height).toFixed(3) : null,
      propImagem: nw && nh ? +(nw / nh).toFixed(3) : null,
      objectFit: cs.objectFit, position: cs.position, inset: cs.inset,
      src: (img.getAttribute("src") || "").slice(0, 44),
    };
    if (capa.propCaixa && capa.propImagem) {
      capa.distorcao = +(Math.max(capa.propCaixa, capa.propImagem) /
                           Math.min(capa.propCaixa, capa.propImagem)).toFixed(2);
    }
  }
  const s = document.querySelector("#mini-player-toggle");
  let saida = { existe: false };
  if (s) {
    const b = s.getBoundingClientRect(), cs = getComputedStyle(s);
    saida = { existe: true, w: Math.round(b.width), h: Math.round(b.height),
              x: Math.round(b.x), y: Math.round(b.y),
              visivel: b.width > 0 && b.height > 0 && cs.display !== "none" &&
                       cs.visibility !== "hidden" && +cs.opacity > 0,
              title: s.getAttribute("title") || s.getAttribute("aria-label") || "(sem)" };
  }
  return {
    janela: { w: innerWidth, h: innerHeight },
    dockHidden: dock ? dock.hasAttribute("hidden") : null,
    dockDisplay: dock ? getComputedStyle(dock).display : null,
    dataMini: document.body.dataset.mini || null,
    isMini: document.body.classList.contains("is-mini-player"),
    dock: g("#player-dock, .player-dock"),
    agora: g("#player-dock .now-playing, .player-dock .now-playing"),
    copy: g("#player-dock .player-copy, .player-dock .player-copy"),
    capa, saida,
    faixa: document.querySelector("#player-title")?.textContent?.trim() || null,
    fundo: getComputedStyle(document.body).backgroundColor,
  };
}"""


def main():
    alvo = acha_a_pagina()
    if not alvo:
        print(f"  ** nenhuma pagina do app na {CDP}. O app esta aberto com ROQUETIFY_DEBUG?")
        return 1

    print("=" * 78)
    print("  O MINI PLAYER NO APP DE VERDADE - porta 9333")
    print("=" * 78)
    print()
    print(f"  alvo: {alvo['title'][:50]}")
    print(f"  url : {alvo['url']}")
    print()

    t = Alvo(alvo["webSocketDebuggerUrl"])
    t.cmd("Page.enable")
    t.cmd("Runtime.enable")

    # -----------------------------------------------------------------------
    # 1. ANTES de tocar
    # -----------------------------------------------------------------------
    antes = t.js(JS_ESTADO_INICIAL)
    print("  --- 1. ANTES de tocar ---")
    print(f"    dockHidden={antes.get('dockHidden')}  display={antes.get('dockDisplay')}")
    print(f"    tocando={antes.get('tocando')}  faixa={antes.get('faixa')!r}")
    print()

    # -----------------------------------------------------------------------
    # 2. toca
    # -----------------------------------------------------------------------
    print("  --- 2. tocando uma faixa ---")
    r = t.js(JS_TOCAR, await_promise=True)
    print(f"    {r}")
    time.sleep(2)

    depois = t.js(JS_ESTADO_INICIAL)
    print(f"    dockHidden={depois.get('dockHidden')}  display={depois.get('dockDisplay')}")
    print(f"    tocando={depois.get('tocando')}  faixa={depois.get('faixa')!r}")
    print()

    # **a prova negativa:** se o dock continua `hidden`, a capa NAO existe
    if depois.get("dockHidden"):
        print("    ** O DOCK CONTINUA HIDDEN.")
        print("    ** A medicao da capa NAO VALE - nao ha capa para medir.")
        print("    *E a sonda diz isto em vez de reportar 0x0 como resultado.*")
        print()

    # -----------------------------------------------------------------------
    # 3. a capa e a saida
    # -----------------------------------------------------------------------
    d = t.js(JS_MEDIR)
    print(f"  --- 3. a janela e o dock ---")
    print(f"    janela {d['janela']['w']}x{d['janela']['h']}  fundo={d['fundo']}")
    print(f"    data-mini={d['dataMini']!r}  is-mini={d['isMini']}")
    for nome in ("dock", "agora", "copy"):
        e = d[nome]
        print(f"    {nome:6} " + (f"{e['x']},{e['y']} {e['w']}x{e['h']} {e['display']}"
                                  if e else "** nao existe"))
    print()

    print("  --- 4. A CAPA ---")
    c = d["capa"]
    if not c:
        print("    ** nao ha imagem no dock - a proporcao NAO PODE ser medida")
    else:
        print(f"    natural ....... {c['naturalW']}x{c['naturalH']}  (proporcao {c['propImagem']})")
        print(f"    na caixa ...... {c['caixaW']}x{c['caixaH']}  (proporcao {c['propCaixa']})")
        print(f"    object-fit .... {c['objectFit']}   position={c['position']}  inset={c['inset']}")
        if c.get("distorcao"):
            v = "OK" if c["distorcao"] < 1.25 else "** ESTICADA **"
            print(f"    distorcao ..... {c['distorcao']}x  {v}")
    print()

    print("  --- 5. A SAIDA (#mini-player-toggle) ---")
    s = d["saida"]
    if not s.get("existe"):
        print("    ** NAO EXISTE")
    else:
        print(f"    visivel={s['visivel']}  {s['w']}x{s['h']} em ({s['x']}, {s['y']})")
        print(f"    title/aria: {s['title']}")
    print()

    # -----------------------------------------------------------------------
    # 6. liga o mini player
    # -----------------------------------------------------------------------
    print("  --- 6. ligando o mini player ---")
    t.js("""() => { document.body.classList.add("is-mini-player");
                     window.dispatchEvent(new Event("resize")); return true; }""")
    time.sleep(1.5)
    m = t.js(JS_MEDIR)
    print(f"    is-mini={m['isMini']}  data-mini={m['dataMini']!r}  "
          f"janela {m['janela']['w']}x{m['janela']['h']}")
    print(f"    dock={m['dock']}")
    print(f"    fundo={m['fundo']}")
    c2 = m["capa"]
    if c2:
        print(f"    capa: {c2['caixaW']}x{c2['caixaH']}  fit={c2['objectFit']}  "
              f"inset={c2['inset']}")
        if c2.get("distorcao"):
            print(f"    distorcao no mini: {c2['distorcao']}x  "
                  f"{'OK' if c2['distorcao'] < 1.25 else '** ESTICADA **'}")
    s2 = m["saida"]
    print(f"    saida: {s2}")
    print()

    # -----------------------------------------------------------------------
    # 7. o PRINT - porque o ultimo passo e OLHAR
    # -----------------------------------------------------------------------
    try:
        png = t.print_tela()
        io = open(SAIDA, "wb")
        io.write(png)
        io.close()
        print(f"  --- 7. o print ---")
        print(f"    {len(png)} bytes -> sondas\\{os.path.basename(SAIDA)}")
        print("    ** abra e OLHE: e o passo que nenhum numero substitui **")
    except Exception as e:
        print(f"    ** o print falhou: {str(e)[:70]}")
    print()
    print("=" * 78)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
