"""A sonda dos alvos de toque DA VITRINE - a tela que a sonda geral nao olha.

POR QUE ELA EXISTE
=============================================================================
A `medir-alvos-em-toda-a-tela.py` mede as telas de LISTA: ela abre a home, a
busca, a biblioteca e a playlist, e conta os alvos de cada uma.

**A vitrine nao esta em nenhuma delas** - ela abre POR CIMA, por um botao no
dock, e nao mexe no roteador (decisao do operador).

MEDIDO em 20/10/2026, com a vitrine aberta:

    360x800 · 390x844 · 430x932 · 768x1024 · 1400x900

        vitrine-close   'Fechar a vitrine (Esc)'   32x32    <<< o unico abaixo de 44

**E ele e o unico jeito de sair da vitrine pelo TOQUE.** *O `Esc` nao existe num
celular sem teclado: aquele botao de 32 px era a saida inteira.*

> *A sonda geral nao pegava porque o defeito vivia onde ela nao olhava.*

E depois da correcao (`.vitrine-close, #vitrine-close`):

        **0 alvos abaixo de 44 px, nas cinco telas.**

USO
=============================================================================
    python sondas/medir-alvos-da-vitrine.py http://127.0.0.1:4233

O servidor precisa estar no ar, e a vitrine precisa ABRIR - a sonda toca uma
faixa para ter o que mostrar.
"""

import sys
import subprocess
import time
import socket
import os

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
RESOLUCOES = [(360, 800), (390, 844), (430, 932), (768, 1024), (1400, 900)]


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 74)
    print("  OS ALVOS DE TOQUE **COM A VITRINE ABERTA**")
    print("=" * 74)
    print()
    print("  A sonda geral mede as telas de lista. Esta mede a que abre por cima.")
    print(f"  O minimo e 44x44 (Material). Servidor: {base}")
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        total_pequenos = 0
        for w, h in RESOLUCOES:
            ctx = b.new_context(viewport={"width": w, "height": h})
            p = ctx.new_page()
            p.goto(f"{base}/#/search/blinding%20lights", wait_until="load")
            p.wait_for_timeout(7000)
            # Tocar uma faixa: sem audio tocando a vitrine abre, mas sem fila.
            p.evaluate("() => { const b=[...document.querySelectorAll('.track-index')].filter(x=>x.offsetParent!==null); if(b[0]) b[0].click(); }")
            p.wait_for_timeout(8000)
            p.evaluate("() => document.getElementById('vitrine-toggle')?.click()")
            p.wait_for_timeout(2000)

            d = p.evaluate("""() => {
              const v = document.getElementById('vitrine');
              if (!v || v.hidden) return { erro: 'a vitrine nao abriu' };
              const alvos = [...v.querySelectorAll('button, a[href], input, select, [role="button"]')]
                .filter(x => x.offsetParent !== null || x.getClientRects().length);
              const pequenos = [];
              let interativos = 0;
              for (const el of alvos) {
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) continue;
                // a fila rola horizontalmente: o que esta fora da tela nao conta
                if (r.left > innerWidth || r.top > innerHeight || r.right < 0) continue;
                interativos++;
                if (r.width < 44 || r.height < 44) {
                  pequenos.push({ id: el.id || el.className.toString().slice(0, 20),
                                  aria: (el.getAttribute('aria-label') || '').slice(0, 26),
                                  w: Math.round(r.width), h: Math.round(r.height) });
                }
              }
              // e algum elemento transborda a tela sem rolagem propria?
              const estouro = [...v.querySelectorAll('*')].some(x => {
                const r = x.getBoundingClientRect();
                return r.width > innerWidth + 2 && getComputedStyle(x).overflowX === 'visible';
              });
              return { interativos, pequenos, estouro };
            }""")

            if d.get('erro'):
                print(f"  {w}x{h}: {d['erro']}")
                ctx.close()
                continue

            total_pequenos += len(d['pequenos'])
            marca = "ok" if not d['pequenos'] else "ABAIXO DE 44"
            print(f"  {w}x{h}: {d['interativos']} interativo(s)  {len(d['pequenos'])} pequeno(s)  {marca}  estouro={d['estouro']}")
            for x in d['pequenos'][:5]:
                print(f"      {(x['id'] or '(sem id)'):22} {x['aria']!r:30} {x['w']}x{x['h']}")
            ctx.close()
        b.close()

    print()
    print("=" * 74)
    if total_pequenos == 0:
        print(">>> TODOS OS ALVOS DA VITRINE TEM 44x44 OU MAIS")
    else:
        print(f">>> {total_pequenos} alvo(s) abaixo de 44x44 NA VITRINE")
    print("=" * 74)


if __name__ == "__main__":
    main()
