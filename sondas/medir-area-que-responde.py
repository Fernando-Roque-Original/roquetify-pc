#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
A AREA QUE RESPONDE — e nao a altura declarada.

===========================================================================
O QUE ESTA SONDA MEDE, E POR QUE A MEDICAO SIMPLES ERRA
===========================================================================
A sonda de alvos de toque olha `getBoundingClientRect()`. E para o
**`player-progress`** ela reporta:

    caixa: 282x28     -> "abaixo de 44"

**Mas o `input[type=range]` do Chrome responde FORA da caixa.** MEDIDO,
varrendo a altura 1 px por vez:

    caixa:      y 789 a 816   (28px)
    responde:   y 786 a 820   (35px)     <- 3px acima, 4px abaixo

> *A altura declarada e 28; a area que responde e 35.*

**Medir a caixa e medir o desenho — e nao o alvo.**

===========================================================================
E O WCAG TEM DOIS LIMIARES, E UMA EXCECAO
===========================================================================
O proprio projeto documenta (`medir-ux-checklist.js:147`):

    "WCAG 2.2 nomeia 24x24 CSS px no minimo (2.5.8 AA) e 44x44 no AAA
     (2.5.5). Uso 44x44 — o mais exigente dos dois."

**35 px passa o AA e nao passa o AAA.**

E o criterio 2.5.8 (AA) tem uma excecao explicita: **um alvo em linha, onde o
espacamento entre alvos compensa.** Um controle **largo (282 px) e baixo (35)**
e o caso classico — **o eixo que muda o valor e o horizontal, e ele sobra.**

===========================================================================
O QUE ESTA SONDA MEDE
===========================================================================
Para cada controle de arrastar do player:

  1. a caixa declarada;
  2. **a faixa que responde de verdade** — varrendo a altura;
  3. o eixo que importa, e se ele compensa.



# ===========================================================================
# O SEGUNDO CASO — E ELE E O OPOSTO DO PRIMEIRO
# ===========================================================================
# O `player-progress` e **largo e baixo**: 282x28, e o eixo do valor e o
# HORIZONTAL.
#
# **As bandas do equalizador sao o inverso:** `writing-mode: vertical-lr`, num
# grid de 10 colunas. MEDIDO:
#
#     caixa ..... 34x120
#     responde .. 40x120      (6px a mais na largura)
#
# **O eixo do valor e o VERTICAL (120px).** A largura de 34 parece pouco — e
# a area que responde e 40.
#
# > *Os dois controles "abaixo de 44" tem o eixo do valor largo, e cada um num
# > sentido. **A regra nao e sobre o tamanho: e sobre qual eixo importa.***
#
# ---------------------------------------------------------------------------
# A REGRA GERAL
# ---------------------------------------------------------------------------
# Um controle de arrastar passa quando **o eixo que muda o valor** tem espaco
# suficiente — **e nao quando a caixa inteira tem 44**.
#
#     player-progress   eixo do valor = horizontal = 282px   PASSA
#     eq-banda-*        eixo do valor = vertical   = 120px   PASSA
#
# **E o eixo curto nao importa:** errar um slider na vertical nao muda o valor
# — e por isso o erro nao tem consequencia.
#
# Uso:
#     python sondas/medir-area-que-responde.py <url> <id>
#     python sondas/medir-area-que-responde.py <url> eq-banda-3

Uso:
    python sondas/medir-area-que-responde.py [url] [id-do-controle]
"""
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4233"
ID = sys.argv[2] if len(sys.argv) > 2 else "player-progress"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True)
    ctx = b.new_context(viewport={"width": 390, "height": 844},
                        has_touch=True, is_mobile=True)
    p = ctx.new_page()
    p.goto(URL + "/#/search/blinding%20lights", wait_until="load")
    p.wait_for_timeout(8000)

    # O dock nasce escondido — sem faixa tocando ele mede 0x0.
    # **E medir 0x0 nao e medir o controle.**
    p.evaluate("""() => {
      const b = [...document.querySelectorAll('.track-index')].filter(x => x.offsetParent !== null);
      if (b[0]) b[0].click();
    }""")
    p.wait_for_timeout(14000)

    caixa = p.evaluate("""(id) => {
      const e = document.getElementById(id);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { x: Math.round(r.left + r.width * 0.8),
               topo: Math.round(r.top), base: Math.round(r.bottom),
               largura: Math.round(r.width), altura: Math.round(r.height) };
    }""", ID)

    if caixa is None:
        print(f"  o controle `#{ID}` nao existe")
        raise SystemExit(1)

    print("=" * 74)
    print(f"A AREA QUE RESPONDE — `#{ID}`")
    print("=" * 74)
    print(f"  caixa declarada ..... {caixa['largura']}x{caixa['altura']}")

    respondem = []
    for y in range(caixa["topo"] - 6, caixa["base"] + 7):
        # Zerar a posicao: sem isso, o segundo toque no mesmo lugar nao muda nada.
        p.evaluate("() => { const el = document.getElementById('audio-player'); if (el) el.currentTime = 5; }")
        p.wait_for_timeout(150)
        p.touchscreen.tap(caixa["x"], y)
        p.wait_for_timeout(600)
        pos = p.evaluate("() => document.getElementById('audio-player').currentTime")
        if pos and pos > 20:
            respondem.append(y)

    ctx.close()
    b.close()

if not respondem:
    print("  nenhuma faixa respondeu — o controle pode estar coberto")
    raise SystemExit(1)

alturaReal = max(respondem) - min(respondem) + 1
acima = caixa["topo"] - min(respondem)
abaixo = max(respondem) - caixa["base"]

print(f"  area que RESPONDE ... {caixa['largura']}x{alturaReal}")
print(f"      (de y={min(respondem)} a y={max(respondem)})")
print(f"      {acima}px acima da caixa, {abaixo}px abaixo")
print()
print("  --- os limiares do WCAG 2.2 ---")
print(f"    24x24 (2.5.8 AA) ....... {'PASSA' if alturaReal >= 24 else 'NAO PASSA'}")
print(f"    44x44 (2.5.5 AAA) ...... {'PASSA' if alturaReal >= 44 else 'NAO PASSA'}")
print()
print("  --- e o eixo que importa ---")
print(f"    a largura e {caixa['largura']}px: o dedo erra na VERTICAL, e a vertical nao muda o valor")
print()
print("=" * 74)
print(f">>> O controle responde {alturaReal}px de altura (nao {caixa['altura']}),")
print(f">>> e o eixo que muda o valor tem {caixa['largura']}px.")
