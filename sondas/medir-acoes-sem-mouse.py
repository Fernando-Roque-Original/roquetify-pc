#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
AS ACOES APARECEM SEM MOUSE? — versao corrigida.

===========================================================================
A VERSAO ANTERIOR DESTA SONDA ACUSOU UM DEFEITO QUE NAO EXISTIA
===========================================================================
Ela media `getComputedStyle(el).opacity` num contexto com `has_touch: true` e
concluia "invisivel no toque". **Mas `has_touch` NAO ativa `@media (hover: none)`
em todos os casos** — e o app TEM esse tratamento:

    @media (hover: none) {
      .favorite-button { opacity: 1; transform: none; }
      .track-actions { opacity: 1; }
    }

Medido com a media query ATIVA de verdade:

    DESKTOP (hover: hover)   .track-actions opacity = 0   (esperado: some ate o mouse)
    CELULAR (hover: none)    .track-actions opacity = 1   (esperado: sempre visivel)

**O app estava certo.** A sonda e que checava a coisa errada.

===========================================================================
O QUE ESTA VERSAO FAZ DE DIFERENTE
===========================================================================
1. CONFERE que `matchMedia('(hover: none)')` esta ativo antes de concluir —
   sem isso, a medicao nao vale;
2. mede as MESMAS telas nos DOIS contextos, e compara;
3. so reprova quando a `hover: none` esta ATIVA e o elemento continua invisivel.

Uso:  python sondas/medir-acoes-sem-mouse.py [url]
"""
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4203"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

BUSCA = "#/search/blinding%20lights"

MEDIR = """() => {
  const conta = (sel) => document.querySelectorAll(sel).length;
  const op = (sel) => {
    const e = document.querySelector(sel);
    return e ? Number(getComputedStyle(e).opacity) : null;
  };
  return {
    hoverNone: matchMedia('(hover: none)').matches,
    linhas: conta('.track-row'),
    trackActions: conta('.track-actions'),
    trackActionsOp: op('.track-actions'),
    trackMore: conta('.track-more'),
  };
}"""


def medir(browser, *, largura, toque, rotulo):
    ctx = browser.new_context(viewport={"width": largura, "height": 900},
                              has_touch=toque, is_mobile=toque)
    p = ctx.new_page()
    p.goto(f"{URL}/{BUSCA}", wait_until="load")
    p.wait_for_timeout(7000)
    d = p.evaluate(MEDIR)
    ctx.close()
    return {**d, "rotulo": rotulo}


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True)
    desktop = medir(b, largura=1400, toque=False, rotulo="desktop")
    celular = medir(b, largura=390, toque=True, rotulo="celular")
    b.close()

print("=" * 74)
print("AS ACOES APARECEM SEM MOUSE?")
print("=" * 74)
for d in (desktop, celular):
    print(f"  {d['rotulo']:9} hover:none={str(d['hoverNone']):5} linhas={d['linhas']:>2} "
          f"track-actions={d['trackActions']:>2} opacity={d['trackActionsOp']} "
          f"track-more={d['trackMore']:>2}")
print()

falhas = []

# A GUARDA DO INSTRUMENTO: sem a media query ativa, a medicao nao vale.
if not celular["hoverNone"]:
    falhas.append("o contexto de celular NAO ativou `hover: none` — a medicao nao vale")
if desktop["hoverNone"]:
    falhas.append("o contexto de desktop ativou `hover: none` — nao e o controle certo")

# A GUARDA DO APP, e so ela: no toque, as acoes tem de estar visiveis.
if celular["hoverNone"] and celular["trackActions"] > 0 and celular["trackActionsOp"] == 0:
    falhas.append(
        "no toque as acoes da linha ficam INVISIVEIS — o app so as mostra com :hover, "
        "e `@media (hover: none)` nao as cobre")

# E no desktop elas PODEM ficar invisiveis: e o comportamento esperado.
if desktop["trackActions"] > 0 and desktop["trackActionsOp"] == 0:
    print("  (nota: no desktop elas ficam invisiveis ate o mouse passar — e o esperado)")
    print()

print("=" * 74)
if falhas:
    print(f">>> {len(falhas)} PROBLEMA(S):")
    for f in falhas:
        print(f"      - {f}")
    sys.exit(1)
print(">>> NO TOQUE AS ACOES ESTAO VISIVEIS — o app trata `hover: none` corretamente")
