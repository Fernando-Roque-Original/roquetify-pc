"""O `7px` ENTRE DOIS BOTOES - o `gap` esta la, e a distancia nao e ele.

O QUE EU APRENDI AGORA, E QUE MUDA A MEDICAO ANTERIOR
=============================================================================
Eu comparei o `styles.css` do disco com o servido, e o diff acusou TODAS as 2.597
linhas diferentes. **E o motivo era `\\r\\n` contra `\\n`:**

    local ....  124.830 chars  2598 linhas      (o Python converteu \\r\\n -> \\n)
    servido ..  127.427 chars  2598 linhas      (os bytes crus do disco)
    diferenca   +2.597 chars    +0 linhas       <- UM caractere por linha

> *As duas versoes sao IDENTICAS em conteudo.* **E a minha busca por
> `"gap: 8px;\\n  opacity: 0;"` nunca podia casar num arquivo com `\\r\\n`.**

**O "False" era meu, e nao do servidor.** *O navegador, que le `gap: 8px`, estava
certo o tempo todo.*

E ENTAO: POR QUE A SONDA MEDE 7px?
=============================================================================
**O `gap` nao e a distancia entre as caixas.** *Ele e o espaco que o container
INSERE entre os itens.*

    distancia entre as bordas = gap + (padding/margin/borda de cada lado)

**E um `margin` negativo, ou um `padding` que nao conta, faz a distancia ser MENOR
que o `gap`.**

**O que esta sonda mede:** para cada par de botoes colados,

    a distancia real entre as caixas
    o `gap` declarado do container
    o `padding`, `margin` e `border` de cada um dos dois

**E a conta que fecha - ou que nao fecha.**
"""

import os
import socket
import subprocess
import sys

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


JS = r"""() => {
  const ehDaRota = (v) => v.parentElement?.id === 'main-content';
  const visiveis = [...document.querySelectorAll('[id$="-view"]')]
    .filter(v => !v.hidden && v.offsetParent !== null);
  const view = visiveis.find(ehDaRota) ?? document.body;

  const pares = [];
  for (const grupo of view.querySelectorAll('*')) {
    const cs = getComputedStyle(grupo);
    if (cs.display !== 'flex' && cs.display !== 'grid') continue;
    const filhos = [...grupo.children].filter(x =>
      x.matches('button, a[href], [role="button"]') && x.getBoundingClientRect().width > 0);
    if (filhos.length < 2) continue;
    const rs = filhos.map(x => ({ el: x, r: x.getBoundingClientRect() }))
                     .sort((a, b) => a.r.left - b.r.left);
    for (let i = 1; i < rs.length; i++) {
      const d = Math.round(rs[i].r.left - rs[i - 1].r.right);
      if (d < 0 || d >= 40) continue;
      const a = getComputedStyle(rs[i - 1].el), b = getComputedStyle(rs[i].el);
      const caixa = (c) => ({
        pad: c.paddingLeft + '/' + c.paddingRight,
        mar: c.marginLeft + '/' + c.marginRight,
        bor: c.borderLeftWidth + '/' + c.borderRightWidth,
      });
      pares.push({
        grupo: (grupo.className || '').toString().slice(0, 26) || grupo.tagName.toLowerCase(),
        display: cs.display,
        gap: cs.gap,
        columnGap: cs.columnGap,
        distancia: d,
        esquerdo: { rot: (rs[i-1].el.textContent || rs[i-1].el.id || '?').trim().slice(0, 16), ...caixa(a) },
        direito:  { rot: (rs[i].el.textContent || rs[i].el.id || '?').trim().slice(0, 16), ...caixa(b) },
      });
    }
  }
  return pares.slice(0, 12);
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  O `7px` ENTRE DOIS BOTOES - a distancia, o `gap`, e a conta")
    print("=" * 78)
    print()
    print("  *O `gap` nao e a distancia: ele e o espaco que o container insere.*")
    print("  *`padding`, `margin` e `border` dos dois lados entram na conta.*")
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        p.goto(f"{base}/#/home", wait_until="load")
        p.wait_for_timeout(8000)

        for rota in ["#/home", "#/search/rock", "#/library"]:
            p.evaluate(f"() => {{ location.hash = '{rota}'; }}")
            p.wait_for_timeout(4000)
            pares = p.evaluate(JS)
            print(f"  ===== {rota} - {len(pares)} par(es) com menos de 40px =====")
            for x in pares:
                print(f"    {x['distancia']}px  entre {x['esquerdo']['rot']!r} e {x['direito']['rot']!r}")
                print(f"        grupo <{x['grupo']}>  display={x['display']}  "
                      f"gap={x['gap']}  columnGap={x['columnGap']}")
                print(f"        esquerdo: padding={x['esquerdo']['pad']}  margin={x['esquerdo']['mar']}  "
                      f"border={x['esquerdo']['bor']}")
                print(f"        direito : padding={x['direito']['pad']}  margin={x['direito']['mar']}  "
                      f"border={x['direito']['bor']}")
            print()
        ctx.close()
        b.close()
    print("=" * 78)
    print("  *se a `margin` de um lado for negativa, a distancia fica MENOR que o `gap`.*")
    print("=" * 78)


if __name__ == "__main__":
    main()
