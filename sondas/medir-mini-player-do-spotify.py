"""O MINI PLAYER DO SPOTIFY - medido pelo CDP, sem depender do filtro do REA.

POR QUE ASSIM
=============================================================================
O `list_electron_targets` do REA e especializado em **paginas `file://`** - *e o
Spotify serve a dele por `https://xpui.app.spotify.com/index.html`.* **Ele devolveu
`targets: []`, com tres alvos excluidos.**

**Mas o CDP e uma porta HTTP, e o `/json` devolve TODOS os alvos:**

    [page]  about:blank                          title: Spotify MiniPlayer   <<<
    [page]  https://xpui.app.spotify.com/index.html

**E o mini player tem um alvo so dele.** *Esta sonda fala com esse alvo por
WebSocket, e mede o que eu preciso:*

    as dimensoes da JANELA (viewport)
    a estrutura do DOM
    os estilos computados dos elementos que importam
    os tamanhos dos alvos de toque

> *Nao e invasivo: e **ler** o que o app ja expoe na porta que o operador autorizou.*
"""

import json
import sys
import urllib.request

PORTA = 9222


def alvos():
    with urllib.request.urlopen(f"http://127.0.0.1:{PORTA}/json", timeout=10) as r:
        return json.load(r)


# ===========================================================================
# O JS QUE RODA NA PAGINA DO MINI PLAYER
# ===========================================================================
# Ele mede **a janela**, **a arvore**, e **os elementos com imagem ou controle** -
# *sem eu escolher os seletores antes de ver o que ha.*
JS = r"""() => {
  const vis = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (r.width === 0 || r.height === 0) return null;
    return { w: Math.round(r.width), h: Math.round(r.height),
             l: Math.round(r.left), t: Math.round(r.top),
             bg: cs.backgroundColor, radius: cs.borderRadius };
  };

  // 1. a JANELA
  const janela = { w: window.innerWidth, h: window.innerHeight,
                   outerW: window.outerWidth, outerH: window.outerHeight,
                   dpr: window.devicePixelRatio };

  // 2. a ARVORE, ate 4 niveis - *para eu ver a estrutura sem adivinhar*
  const arvore = [];
  const anda = (el, nivel) => {
    if (nivel > 4) return;
    for (const f of el.children) {
      const r = f.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      const cs = getComputedStyle(f);
      arvore.push('  '.repeat(nivel) + '<' + f.tagName.toLowerCase()
        + (f.id ? '#' + f.id : '')
        + ((f.className || '').toString().trim() ? '.' + (f.className || '').toString().trim().split(/\s+/)[0] : '')
        + '>  ' + Math.round(r.width) + 'x' + Math.round(r.height)
        + ' @' + Math.round(r.left) + ',' + Math.round(r.top)
        + (cs.backgroundImage && cs.backgroundImage !== 'none' ? '  [tem imagem de fundo]' : ''));
      anda(f, nivel + 1);
    }
  };
  anda(document.body, 0);

  // 3. as IMAGENS e os BOTOES - *o que importa num mini player*
  const imagens = [...document.querySelectorAll('img, [style*="background-image"]')]
    .map(el => ({ tag: el.tagName.toLowerCase(),
                  cls: (el.className || '').toString().slice(0, 30),
                  alt: (el.alt || '').slice(0, 24),
                  caixa: vis(el) }))
    .filter(x => x.caixa).slice(0, 8);

  const botoes = [...document.querySelectorAll('button, [role="button"], a[href]')]
    .map(el => ({ rotulo: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30),
                  caixa: vis(el) }))
    .filter(x => x.caixa).slice(0, 20);

  return { janela, arvore: arvore.slice(0, 40), imagens, botoes };
}"""


def main():
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("  falta o playwright")
        return 1

    print("=" * 78)
    print("  O MINI PLAYER DO SPOTIFY - medido pelo CDP")
    print("=" * 78)
    print()

    lista = alvos()
    mini = next((t for t in lista if "MiniPlayer" in (t.get("title") or "")), None)
    if not mini:
        print("  NAO achei o alvo `Spotify MiniPlayer`.")
        print("  *os alvos sao: " + ", ".join((t.get("title") or t.get("type") or "?")[:24] for t in lista) + "*")
        return 1

    print(f"  alvo ....... {mini['title']!r}")
    print(f"  url ........ {mini['url']}")
    print(f"  type ....... {mini['type']}")
    print()

    with sync_playwright() as pw:
        b = pw.chromium.connect_over_cdp(f"http://127.0.0.1:{PORTA}")
        ctx = b.contexts[0]
        # **acha a pagina pelo titulo** - o CDP expoe todas
        pagina = None
        for p in ctx.pages:
            try:
                if "MiniPlayer" in (p.title() or ""):
                    pagina = p
                    break
            except Exception:
                pass
        if pagina is None:
            print(f"  o CDP abriu {len(ctx.pages)} pagina(s), e nenhuma e o MiniPlayer:")
            for p in ctx.pages:
                try: print(f"    {p.title()[:50]!r}  {p.url[:50]}")
                except Exception: pass
            return 1

        d = pagina.evaluate(JS)

        j = d["janela"]
        print("  --- 1. A JANELA ---")
        print(f"    viewport ...... {j['w']} x {j['h']}")
        print(f"    janela externa  {j['outerW']} x {j['outerH']}")
        print(f"    devicePixelRatio {j['dpr']}")
        print()

        print("  --- 2. A ARVORE (4 niveis) ---")
        for l in d["arvore"]:
            print(f"    {l[:104]}")
        print()

        print(f"  --- 3. AS IMAGENS ({len(d['imagens'])}) ---")
        for x in d["imagens"]:
            c = x["caixa"]
            print(f"    <{x['tag']} class=\"{x['cls']}\" alt=\"{x['alt']}\">  "
                  f"{c['w']}x{c['h']} @{c['l']},{c['t']}  radius={c['radius']}")
        print()

        print(f"  --- 4. OS BOTOES ({len(d['botoes'])}) ---")
        for x in d["botoes"]:
            c = x["caixa"]
            print(f"    {x['rotulo']!r:32} {c['w']}x{c['h']} @{c['l']},{c['t']}")
        print()

        # e a PROPORCAO que eu quero: quanto do mini player e capa
        if d["imagens"]:
            maior = max(d["imagens"], key=lambda x: x["caixa"]["w"] * x["caixa"]["h"])
            area_img = maior["caixa"]["w"] * maior["caixa"]["h"]
            area_jan = j["w"] * j["h"]
            print("  --- 5. A PROPORCAO ---")
            print(f"    a maior imagem ....... {maior['caixa']['w']}x{maior['caixa']['h']}  "
                  f"({round(100*area_img/area_jan)}% da janela)")
            print(f"    a janela ............. {j['w']}x{j['h']}")
            print(f"    a proporcao da janela  {round(j['w']/j['h'], 2)}:1")
        b.close()
    print("=" * 78)
    return 0


if __name__ == "__main__":
    sys.exit(main())
