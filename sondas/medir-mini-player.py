"""O MINI PLAYER - com uma faixa TOCANDO (a correcao da sonda).

POR QUE ESTA VERSAO EXISTE
=============================================================================
A primeira versao mediu o mini player **sem tocar nada** - e deu tudo `0x0`:

    .player-dock    ANTES: 0x0 ZERADO    DEPOIS: 0x0 ZERADO

**E o `0x0` nao era o defeito: era a AUSENCIA DE MUSICA.** *O dock tem o atributo
`hidden` enquanto nao ha faixa, e a regra `.player-dock:not([hidden])` prova isso.*

> *A sonda rodou, nao deu erro, e **nao mediu o que eu queria** porque o cenario nao
> existia.* **Mesma familia de erro da sessao passada.**

E pior: **o print do operador tinha musica tocando** ("Acima De Mim So Deus", 1:31/2:30)
**e a tela estava preta mesmo assim.** *Entao o defeito real acontece COM o dock visivel,
e a minha primeira medicao nem chegava perto dele.*

O QUE ESTA VERSAO FAZ
=============================================================================
1. toca uma faixa de verdade (espera o dock aparecer);
2. **so entao** liga o `is-mini-player`;
3. mede a tela e as regras.

**E ela espera o dock ficar visivel - com um limite**, para nao esperar para sempre se o
audio nao resolver.
"""

import os
import socket
import subprocess
import sys
import time

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

TAMANHOS = [
    (420, 130, "o mini player do print"),
    (520, 170, "um pouco mais largo"),
    (760, 200, "na fronteira do @media 760"),
]


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


JS_ESTADO = """() => {
  const vis = (el) => {
    if (!el) return '(ausente)';
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return 'ZERADO';
    return Math.round(r.width) + 'x' + Math.round(r.height) +
           ' @' + Math.round(r.left) + ',' + Math.round(r.top);
  };
  const q = (s) => document.querySelector(s);
  const dock = q('.player-dock');
  return {
    'is-mini-player': document.body.classList.contains('is-mini-player'),
    'o dock tem hidden': dock ? dock.hasAttribute('hidden') : null,
    '.desktop-shell': vis(q('.desktop-shell')),
    'main': vis(document.getElementById('main-content')),
    '.player-dock': vis(dock),
    '.now-playing': vis(q('.now-playing')),
    '.now-playing img': vis(q('.now-playing img')),
    '.player-copy strong': vis(q('.player-copy strong')),
    '.transport': vis(q('.transport')),
    '.transport-buttons': vis(q('.transport-buttons')),
    '.timeline': vis(q('.timeline')),
    '.player-tools': vis(q('.player-tools')),
    '#player-title': q('#player-title') ? q('#player-title').textContent.slice(0, 30) : null,
    '#player-artist': q('#player-artist') ? q('#player-artist').textContent.slice(0, 30) : null,
  };
}"""

JS_REGRAS = """() => {
  const achadas = [];
  for (const ss of document.styleSheets) {
    let regras; try { regras = ss.cssRules; } catch { continue; }
    const anda = (lista) => {
      for (const r of lista) {
        const filhas = r.cssRules;
        if (filhas && filhas.length) { anda(filhas); continue; }
        if (!r.selectorText || !r.selectorText.includes('is-mini-player')) continue;
        let casa = false;
        try { casa = !!document.querySelector(r.selectorText.split(',')[0].trim())
                     || document.body.matches(r.selectorText.split(',')[0].trim()); } catch (e) {}
        achadas.push({ sel: r.selectorText.slice(0, 66), casa });
      }
    };
    anda(regras);
  }
  return achadas;
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  O MINI PLAYER - COM UMA FAIXA TOCANDO")
    print("=" * 78)
    print()
    print("  *A primeira versao mediu sem musica, e o `0x0` era a ausencia do dock.*")
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        p.goto(f"{base}/#/search/blinding%20lights", wait_until="load")
        p.wait_for_timeout(9000)

        # --- tocar uma faixa, e ESPERAR o dock ficar visivel
        p.evaluate("""() => { const b=[...document.querySelectorAll('.track-index')].filter(x=>x.offsetParent!==null); if(b[0]) b[0].click(); }""")
        visivel = False
        for _ in range(20):
            p.wait_for_timeout(1000)
            visivel = p.evaluate("""() => {
              const d = document.querySelector('.player-dock');
              if (!d || d.hasAttribute('hidden')) return false;
              const r = d.getBoundingClientRect();
              return r.height > 0;
            }""")
            if visivel:
                break

        d = p.evaluate(JS_ESTADO)
        print("  --- depois de tocar ---")
        print(f"    o dock apareceu: {visivel}")
        print(f"    o dock tem hidden: {d['o dock tem hidden']}")
        print(f"    a faixa: {d['#player-title']!r} - {d['#player-artist']!r}")
        print()
        if not visivel:
            print("  ** o dock nao apareceu: o audio nao resolveu nesta maquina.")
            print("     A medicao do mini player NAO vale sem o dock visivel.")
            ctx.close(); b.close()
            return

        for w, h, rotulo in TAMANHOS:
            p.set_viewport_size({"width": w, "height": h})
            p.wait_for_timeout(600)
            antes = p.evaluate(JS_ESTADO)
            p.evaluate("() => document.body.classList.add('is-mini-player')")
            p.wait_for_timeout(900)
            depois = p.evaluate(JS_ESTADO)

            print(f"  --- {rotulo}: {w}x{h} ---")
            print(f"    {'elemento':22} {'sem mini':>14}   {'COM MINI':>14}")
            for k in ['.desktop-shell', 'main', '.player-dock', '.now-playing',
                      '.now-playing img', '.player-copy strong', '.transport',
                      '.transport-buttons', '.timeline', '.player-tools']:
                print(f"    {k:22} {str(antes.get(k)):>14}   {str(depois.get(k)):>14}")
            print()
            p.evaluate("() => document.body.classList.remove('is-mini-player')")
            p.wait_for_timeout(400)

        p.set_viewport_size({"width": 420, "height": 130})
        p.wait_for_timeout(400)
        p.evaluate("() => document.body.classList.add('is-mini-player')")
        p.wait_for_timeout(800)
        regras = p.evaluate(JS_REGRAS)
        casam = sum(1 for r in regras if r['casa'])
        print(f"  --- as regras de `is-mini-player`: {casam} de {len(regras)} CASAM ---")
        for r in regras:
            print(f"    {'CASA ' if r['casa'] else 'NAO  '} {r['sel']}")
        ctx.close()
        b.close()
    print("=" * 78)


if __name__ == "__main__":
    main()
