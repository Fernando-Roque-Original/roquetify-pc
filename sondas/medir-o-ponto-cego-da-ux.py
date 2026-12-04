#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
A SONDA DE CONTROLE: o que a medicao NAO alcanca, ela nao reporta.

===========================================================================
O DEFEITO QUE ORIGINOU ISTO
===========================================================================
O comentario do CSS, escrito antes desta sonda, registra:

    "`#player-dock` nasce com `display: none` e so aparece quando ha faixa
     tocando. **Com o dock oculto, `getBoundingClientRect` devolve 0x0 — e a
     sonda mediu 6 alvos pequenos e NAO VIU estes dois, porque 0x0 nao entra
     em nenhuma lista de abaixo de 44.**"

**A causa esta na propria sonda de UX:**

    const visivel = (el) => {
      const s = getComputedStyle(el);
      if (s.display === 'none' || ...) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;      // <- 0x0 sai da lista AQUI
    };

> **O filtro de visibilidade e CORRETO — um elemento invisivel nao tem alvo.**
> **Mas ele cria um PONTO CEGO: o que ele descarta nao aparece em relatorio
> nenhum.**

===========================================================================
E A CORRECAO NAO E TIRAR O FILTRO
===========================================================================
Tirar o filtro produziria dezenas de falsos positivos: um menu fechado, um
dialogo escondido, um painel colapsado — **todos tem botoes legitimos que nao
estao na tela.**

**A correcao e CONTAR o que foi descartado, e dizer QUANTOS e QUAIS.**

  - `display: none`       -> esperado, e o menu fechado
  - `rect 0x0` com display != none  -> **o caso do dock: existe, ocupa espaco
    zero, e ninguem ve**

**E o segundo caso e o que merece atencao:** um elemento que o navegador
considera renderizado, mas que mede zero em alguma dimensao.

===========================================================================
O QUE ESTA SONDA FAZ
===========================================================================
Compara DUAS medicoes da mesma pagina:

  1. como a sonda de UX mede: **so os visiveis**;
  2. o total, **incluindo os de rect zerado**, agrupados por motivo.

**E reporta a DIFERENCA** — que e exatamente o ponto cego.

Uso:
    python sondas/medir-o-ponto-cego-da-ux.py [url]
"""
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4233"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

CONTAR = """() => {
  const CLICAVEIS = 'button, a[href], input, select, textarea, [role="button"], [tabindex]';
  const todos = [...document.querySelectorAll(CLICAVEIS)];

  const visiveis = [];
  const escondidos = { displayNone: [], visibility: [], opacityZero: [], rectZerado: [] };

  for (const el of todos) {
    const s = getComputedStyle(el);
    const ident = el.id ? '#' + el.id
                : (typeof el.className === 'string' && el.className
                    ? '.' + el.className.split(' ').filter(Boolean).slice(0, 2).join('.')
                    : el.tagName.toLowerCase());

    if (s.display === 'none') { escondidos.displayNone.push(ident); continue; }
    if (s.visibility === 'hidden') { escondidos.visibility.push(ident); continue; }
    if (Number(s.opacity) === 0) { escondidos.opacityZero.push(ident); continue; }

    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      // **ESTE e o caso do dock:** renderizado, e medindo zero.
      escondidos.rectZerado.push({ ident, w: Math.round(r.width), h: Math.round(r.height) });
      continue;
    }
    visiveis.push(ident);
  }

  return {
    total: todos.length,
    visiveis: visiveis.length,
    displayNone: escondidos.displayNone.length,
    visibility: escondidos.visibility.length,
    opacityZero: escondidos.opacityZero.length,
    rectZerado: escondidos.rectZerado.length,
    amostraRectZerado: escondidos.rectZerado.slice(0, 8),
    amostraDisplayNone: escondidos.displayNone.slice(0, 5),
  };
}"""

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True)
    ctx = b.new_context(viewport={"width": 390, "height": 844},
                        has_touch=True, is_mobile=True)
    p = ctx.new_page()
    p.goto(URL, wait_until="load")
    p.wait_for_timeout(6000)
    d = p.evaluate(CONTAR)
    ctx.close()
    b.close()

print("=" * 74)
print("O PONTO CEGO DA SONDA DE UX — o que ela descarta")
print("=" * 74)
print(f"  interativos no DOM ......... {d['total']}")
print(f"  VISIVEIS (o que a sonda ve)  {d['visiveis']}")
print(f"  descartados ................ {d['total'] - d['visiveis']}")
print()
print(f"    display: none ............ {d['displayNone']}   <- esperado")
print(f"    visibility: hidden ....... {d['visibility']}")
print(f"    opacity: 0 ............... {d['opacityZero']}")
print(f"    ** rect 0x0 .............. {d['rectZerado']}**  <- ESTE e o ponto cego")
print()

if d["amostraRectZerado"]:
    print("  --- os de rect zerado (renderizados, e medindo zero) ---")
    for x in d["amostraRectZerado"]:
        print(f"      {x['ident'][:44]:46} {x['w']}x{x['h']}")
else:
    print("  --- nenhum elemento com rect zerado nesta pagina ---")

if d["amostraDisplayNone"]:
    print()
    print("  --- amostra dos `display: none` (esperado: menus fechados) ---")
    for x in d["amostraDisplayNone"]:
        print(f"      {x[:56]}")

print()
print("=" * 74)
if d["rectZerado"]:
    print(f">>> {d['rectZerado']} elemento(s) RENDERIZADOS e medindo zero.")
    print("    A sonda de UX nao os ve. **Ou eles nao ocupam espaco de proposito,")
    print("    ou sao um alvo de toque que ninguem consegue acertar.**")
    sys.exit(1)
print(">>> Nenhum ponto cego nesta pagina: todo interativo ou e visivel, ou")
print("    esta escondido de proposito (`display: none`).")
