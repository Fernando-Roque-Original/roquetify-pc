"""QUEM ESCONDE O `.player-dock` - a pergunta feita ao NAVEGADOR, em 4 larguras.

O QUE EU JA SEI (medido)
=============================================================================
    caminho do dock ........ section#player-dock.player-dock
    pai .................... None            <- filho direto do <body>
    DENTRO do shell? ....... False

    SEM is-mini-player (480x276):   dock display=NONE   0x0
    COM is-mini-player (480x276):   dock display=NONE   0x0

> ***O dock esta escondido SEM o mini player.*** *A janela pequena basta.*
> **E a regra nao esta entre as que o CSS de `is-mini-player` declara — a tabela
> anterior a procurou e nao a achou.**

A PERGUNTA, ENTÃO, TEM OUTRA FORMA
=============================================================================
*Se nao e o `is-mini-player`, quem e?* **Tres suspeitos:**

    A) um `@media (max-width: ...)` que esconde o dock em janela pequena
    B) o JS - `hidden` / `style.display` aplicado por codigo
    C) o `[hidden]` ou uma classe que o app poe no elemento

**E esta sonda pergunta ao navegador nas QUATRO larguras que importam:**

    1400 (grande) · 900 · 480 (a do Windows) · 320 (o minimo)

*Em cada uma: o `display`, o `position`, o atributo `hidden`, o `style` inline,
e se um `@media` esta ativo.*

**A PROVA NEGATIVA:** *se o dock estiver `none` tambem em 1400px, o problema nao
e largura nenhuma — e outra coisa, e a sonda diz isso.*
"""

import os
import sys

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

JS = """() => {
  const d = document.querySelector(".player-dock");
  if (!d) return { existe: false };
  const cs = getComputedStyle(d);
  const b = d.getBoundingClientRect();

  // **o que o @media esta fazendo** - os que casam agora
  const medias = [];
  for (const folha of document.styleSheets) {
    let rs; try { rs = folha.cssRules; } catch { continue; }
    if (!rs) continue;
    for (const r of rs) {
      if (!r.media || !r.conditionText) continue;
      if (!window.matchMedia(r.conditionText).matches) continue;
      const txt = r.cssText || "";
      if (!/player-dock/.test(txt)) continue;
      medias.push({
        condicao: r.conditionText,
        esconde: /display\\s*:\\s*none/.test(txt),
        trecho: txt.slice(0, 150),
      });
    }
  }

  // **o JS mexeu?** - o style inline e o atributo hidden
  return {
    existe: true,
    display: cs.display,
    position: cs.position,
    visibilidade: cs.visibility,
    w: Math.round(b.width), h: Math.round(b.height),
    hiddenAtributo: d.hasAttribute("hidden"),
    hiddenProp: d.hidden,
    estiloInline: d.getAttribute("style") || "(nenhum)",
    classes: d.className,
    pai: d.parentElement ? d.parentElement.tagName + "." + (d.parentElement.className || "") : null,
    mediasQueCasam: medias,
    // **e a lista de regras que REALMENTE dao display ao dock**
    //  - via `getMatchedCSSRules` nao existe; entao: o valor final e a resposta
  };
}"""

JS_LIGAR = """(ligar) => {
  document.body.classList.toggle("is-mini-player", ligar);
  window.dispatchEvent(new Event("resize"));
  return document.body.classList.contains("is-mini-player");
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  QUEM ESCONDE O `.player-dock` - quatro larguras, com e sem a classe")
    print("=" * 78)
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        p.goto(f"{base}/#/library", wait_until="load")
        p.wait_for_timeout(8000)

        for ligar in (False, True):
            rot = "COM is-mini-player" if ligar else "SEM is-mini-player"
            print(f"  ===== {rot} =====")
            print()
            print(f"    {'largura':>8}  {'display':>10} {'pos':>8} {'tamanho':>10} "
                  f"{'hidden?':>8} {'style inline':>14}")
            for w in (1400, 900, 480, 320):
                p.set_viewport_size({"width": w, "height": max(276, int(w * 0.6))})
                p.evaluate(JS_LIGAR, ligar)
                p.wait_for_timeout(700)
                d = p.evaluate(JS)
                if not d["existe"]:
                    print(f"    {w:>8}  ** o dock NAO EXISTE")
                    continue
                print(f"    {w:>8}  {d['display']:>10} {d['position']:>8} "
                      f"{d['w']:>4}x{d['h']:<4} {str(d['hiddenProp']):>8} {d['estiloInline'][:14]:>14}")

                if d["mediasQueCasam"]:
                    for m in d["mediasQueCasam"]:
                        marca = " ** ESCONDE" if m["esconde"] else ""
                        print(f"              @media {m['condicao']}{marca}")
                        print(f"                {m['trecho'][:104]}")
            print()

        print("=" * 78)
        print("  *a largura em que o dock desaparece, e o que muda nela, e a resposta.*")
        print("  *se ele desaparece TAMBEM sem a classe, o `is-mini-player` nao e a causa.*")
        print("=" * 78)
        ctx.close()
        b.close()


if __name__ == "__main__":
    main()
