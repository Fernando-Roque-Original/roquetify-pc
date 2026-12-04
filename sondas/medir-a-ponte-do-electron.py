"""A PONTE DO ELECTRON EXISTE? - a pergunta que o print do operador levanta.

O QUE O PRINT MOSTROU (captura do operador, 21/10)
=============================================================================
    a janela .......... 1411 x 873     <<< NAO encolheu
    o app ............. sumiu (a classe `is-mini-player` esta no body)
    a capa ............ 250x250, no topo, com ~500px de vazio preto embaixo
    a saida ........... NAO APARECE EM LUGAR NENHUM

> ***"nem vira mini e nem da pra voltar"***

A HIPOTESE QUE ESTA SONDA TESTA
=============================================================================
O `app.js` faz:

    try { await window.roquetifyDesktop?.setMiniPlayer?.(miniPlayerEnabled); }

**Com `?.` nos DOIS.** *Se a ponte nao existe — ou se o metodo nao esta la — ele
**nao faz nada e nao avisa.***

*E o cofre registra que essa ponte **ja esteve morta**: `preload.mjs` →
`preload.cjs`, e o `window.roquetifyDesktop` **nunca existia**.*

**A PROVA NEGATIVA:** *se a ponte existir e funcionar, esta sonda diz isso — e
entao a causa do "nao vira mini" e OUTRA, e eu nao invento uma.*
"""

import json
import os
import sys
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

CDP = "http://127.0.0.1:9333"

JS_A_PONTE = """() => {
  const d = window.roquetifyDesktop;
  const existe = !!d;
  const metodos = existe ? Object.keys(d) : [];
  return {
    existe,
    tipo: typeof d,
    metodos,
    temSetMiniPlayer: existe && typeof d.setMiniPlayer === "function",
    tipoSetMiniPlayer: existe ? typeof d.setMiniPlayer : "ausente",
    // **e o que MAIS esta exposto** - a lista inteira, para comparar com o preload
    chavesDeWindow: Object.keys(window).filter((k) => /roquetify|electron|desktop/i.test(k)),
  };
}"""

JS_TENTAR = """async () => {
  const d = window.roquetifyDesktop;
  if (!d || typeof d.setMiniPlayer !== "function") {
    return { chamou: false, erro: "a ponte nao existe ou o metodo nao esta la" };
  }
  try {
    const r = await d.setMiniPlayer(true);
    return { chamou: true, resultado: JSON.stringify(r ?? null).slice(0, 80) };
  } catch (e) {
    return { chamou: true, erro: String(e).slice(0, 120) };
  }
}"""

JS_ESTADO = """() => {
  const t = document.querySelector("#mini-player-toggle");
  const dock = document.querySelector("#player-dock, .player-dock");
  return {
    janela: { w: innerWidth, h: innerHeight },
    isMini: document.body.classList.contains("is-mini-player"),
    dataMini: document.body.dataset.mini || null,
    dockHidden: dock ? dock.hasAttribute("hidden") : null,
    toggle: t ? (() => {
      const b = t.getBoundingClientRect(), cs = getComputedStyle(t);
      return { w: Math.round(b.width), h: Math.round(b.height),
               x: Math.round(b.x), y: Math.round(b.y),
               display: cs.display, visibility: cs.visibility, opacity: cs.opacity,
               pai: t.parentElement ? t.parentElement.className : null,
               dentroDoDock: dock ? dock.contains(t) : null };
    })() : "NAO EXISTE",
    // **onde o toggle DEVERIA estar** - o pai dele e o dock, que esta oculto?
    ferramentas: (() => {
      const p = document.querySelector(".player-tools");
      if (!p) return "sem .player-tools";
      const b = p.getBoundingClientRect();
      return { w: Math.round(b.width), h: Math.round(b.height),
               display: getComputedStyle(p).display,
               filhos: [...p.children].map((c) => c.id || c.className).slice(0, 12) };
    })(),
  };
}"""


def cmd(ws, n, metodo, **params):
    ws.send(json.dumps({"id": n, "method": metodo, "params": params}))
    while True:
        m = json.loads(ws.recv())
        if m.get("id") == n:
            return m.get("result", {})


def main():
    with urllib.request.urlopen(f"{CDP}/json/list", timeout=8) as r:
        alvos = json.loads(r.read())
    alvo = next((a for a in alvos if a.get("type") == "page" and "41730" in (a.get("url") or "")), None)
    if not alvo:
        print("  ** nenhuma pagina do app na 9333")
        return 1

    print("=" * 78)
    print("  A PONTE DO ELECTRON EXISTE?")
    print("=" * 78)
    print()

    try:
        ws = create_connection(alvo["webSocketDebuggerUrl"], timeout=25,
                               max_size=100 * 1024 * 1024,
                               suppress_origin=True)
    except Exception as e:
        print(f"  ** handshake falhou: {str(e)[:120]}")
        print()
        print("  *o CDP recusa Origem desconhecida. Duas saidas:*")
        print("    1. `--remote-allow-origins=http://127.0.0.1:9333` no main.mjs")
        print("    2. `suppress_origin=True` aqui - e o que eu tentei")
        return 1

    cmd(ws, 1, "Runtime.enable")

    def js(expr, n, await_p=False):
        r = cmd(ws, n, "Runtime.evaluate", expression=expr, returnByValue=True,
                awaitPromise=await_p, userGesture=True)
        if r.get("exceptionDetails"):
            return {"__erro": str(r["exceptionDetails"].get("text"))[:110]}
        return r.get("result", {}).get("value")

    # -----------------------------------------------------------------------
    # 1. A PONTE
    # -----------------------------------------------------------------------
    p = js(JS_A_PONTE, 2)
    print("  --- 1. `window.roquetifyDesktop` ---")
    print(f"    existe .................. {p.get('existe')}")
    print(f"    tipo .................... {p.get('tipo')}")
    print(f"    tem `setMiniPlayer` ..... {p.get('temSetMiniPlayer')}")
    print(f"    tipo do setMiniPlayer ... {p.get('tipoSetMiniPlayer')}")
    if p.get("metodos"):
        print(f"    metodos expostos ........ {', '.join(p['metodos'])}")
    print(f"    chaves no window ........ {p.get('chavesDeWindow')}")
    print()

    if not p.get("temSetMiniPlayer"):
        print("    >>> **A PONTE NAO ESTA LA.**")
        print("    *O `await window.roquetifyDesktop?.setMiniPlayer?.(...)` do app.js:4646")
        print("    NAO FAZ NADA — e nao avisa. E por isso que a janela nao encolhe")
        print("    e nao ha como voltar: quem deveria fazer as duas coisas e o main.mjs.*")
        print()

    # -----------------------------------------------------------------------
    # 2. O ESTADO, e onde o toggle esta
    # -----------------------------------------------------------------------
    e = js(JS_ESTADO, 3)
    print("  --- 2. o estado da tela ---")
    print(f"    janela {e['janela']['w']}x{e['janela']['h']}   is-mini={e['isMini']}   "
          f"data-mini={e['dataMini']!r}")
    print(f"    dock hidden={e['dockHidden']}")
    t = e["toggle"]
    if t == "NAO EXISTE":
        print("    `#mini-player-toggle` ... ** NAO EXISTE no DOM")
    else:
        print(f"    `#mini-player-toggle` ... {t['w']}x{t['h']} em ({t['x']}, {t['y']})  "
              f"display={t['display']} visibility={t['visibility']} opacity={t['opacity']}")
        print(f"      pai ............. {t['pai']}")
        print(f"      dentro do dock .. {t['dentroDoDock']}")
    f = e["ferramentas"]
    if isinstance(f, dict):
        print(f"    `.player-tools` ......... {f['w']}x{f['h']} display={f['display']}")
        print(f"      filhos .......... {f['filhos']}")
    else:
        print(f"    `.player-tools` ......... {f}")
    print()

    # -----------------------------------------------------------------------
    # 3. TENTA CHAMAR - a prova direta
    # -----------------------------------------------------------------------
    print("  --- 3. chamando `setMiniPlayer(true)` na mao ---")
    r = js(JS_TENTAR, 4, await_p=True)
    print(f"    {r}")
    print()

    print("=" * 78)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
