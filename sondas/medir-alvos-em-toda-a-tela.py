#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
OS ALVOS DE TOQUE EM TODA A INTERFACE — e nao so no dock.

===========================================================================
A CONTRADICAO QUE ORIGINOU ESTA SONDA
===========================================================================
O cofre registra, em `O que o app ja faz certo no toque`:

    | **Alvos de toque >= 44 px** | **0 pequenos em 5 resolucoes** |

**E a medicao de hoje, na tela inicial a 390 px, achou 25.**

**Nao e contradicao — sao dois lugares diferentes:**

    `diagnosticar-alvo-dock.py`  mede o `.player-dock`  -> corrigido, 44 px
    esta sonda                   mede a TELA INTEIRA   -> **nunca medido**

> *Uma correcao aplicada ao elemento que a medicao olhou. Os outros nunca
> entraram no campo de visao.*

===========================================================================
O QUE ESTA SONDA MEDE
===========================================================================
Em cada resolucao de celular e tablet:

  - todo elemento interativo VISIVEL;
  - com alvo menor que 44x44 (o minimo do Material);
  - agrupado por CLASSE, para o defeito aparecer uma vez e nao 25.

**E ela diz ONDE**: tela, classe, tamanho. Um numero sem endereco nao se corrige.

Uso:
    python sondas/medir-alvos-em-toda-a-tela.py [url]
"""
import sys
from collections import Counter

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4233"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

# As resolucoes que importam: celular pequeno, comum, grande, e tablet.
RESOLUCOES = [(360, 800), (390, 844), (430, 932), (768, 1024)]

MEDIR = """() => {
  // O `skip-link` fica de FORA de proposito: ele so aparece com foco de
  // TECLADO, e quem usa teclado nao precisa de alvo de dedo. Medi-lo seria
  // corrigir o elemento errado — e a primeira versao desta sonda o acusou.
  const alvos = [...document.querySelectorAll(
    'button, a[href], input[type=range], input[type=checkbox], [role="button"], summary'
  )].filter(e => !e.classList.contains('skip-link')).filter(e => {
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    // Visivel de verdade: tem area, e nao esta escondido.
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
  });

  // ===========================================================================
  // O ALVO DE UM CHECKBOX E O ROTULO, E NAO A CAIXA
  // ===========================================================================
  // MEDIDO: `library-backup-ack` mede 18x18 **e esta dentro de um `<label>` de
  // 268x56**. `playlist-import-public` tambem.
  //
  // **Quem toca e o ROTULO** — a caixa de 18 px e o desenho, e nao o alvo.
  // Medir o input ali e medir o alvo errado, e acusa um defeito que nao existe.
  //
  // A regra do HTML e clara: um controle dentro de `<label>` recebe o clique do
  // rotulo inteiro. **A medida que vale e a do label.**
  const alvoReal = (e) => {
    if (e.tagName === 'INPUT' && (e.type === 'checkbox' || e.type === 'radio')) {
      const label = e.closest('label');
      if (label) return label;
    }
    return e;
  };

  const pequenos = [];
  for (const e of alvos) {
    const r = alvoReal(e).getBoundingClientRect();
    // A AREA de toque conta a partir do centro: 44x44 e o minimo do Material.
    if (r.width < 44 || r.height < 44) {
      pequenos.push({
        id: e.id || '',
        cls: (e.className && typeof e.className === 'string' ? e.className : '')
              .split(' ').filter(Boolean).slice(0, 2).join('.'),
        texto: (e.textContent || '').trim().slice(0, 20),
        w: Math.round(r.width),
        h: Math.round(r.height),
      });
    }
  }
  return {
    total: alvos.length,
    pequenos,
    estouro: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
  };
}"""

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True)

    print("=" * 74)
    print("ALVOS DE TOQUE EM TODA A TELA")
    print("=" * 74)

    problemas = []
    for largura, altura in RESOLUCOES:
        ctx = b.new_context(viewport={"width": largura, "height": altura},
                            has_touch=True, is_mobile=True)
        p = ctx.new_page()
        p.goto(URL, wait_until="load")
        p.wait_for_timeout(5000)
        d = p.evaluate(MEDIR)
        ctx.close()

        print(f"\n  --- {largura}x{altura} ---")
        print(f"    interativos : {d['total']}")
        print(f"    pequenos    : {len(d['pequenos'])}")
        print(f"    estouro     : {d['estouro']}")

        if d["pequenos"]:
            # Agrupar por classe: o defeito aparece UMA vez, e nao 25.
            porClasse = Counter(
                (p_["cls"] or p_["id"] or p_["texto"] or "(sem nome)")
                for p_ in d["pequenos"])
            print("    agrupados por classe:")
            for nome, quantos in porClasse.most_common(8):
                exemplo = next(x for x in d["pequenos"]
                               if (x["cls"] or x["id"] or x["texto"] or "(sem nome)") == nome)
                print(f"      {nome[:34]:36} {quantos:>2}x  ({exemplo['w']}x{exemplo['h']})")
            problemas.append((largura, len(d["pequenos"])))

    b.close()

print()
print("=" * 74)
if problemas:
    print(">>> ALVO(S) PEQUENO(S) EM TODA A TELA:")
    for largura, n in problemas:
        print(f"      {largura}px: {n} alvo(s) abaixo de 44x44")
    print()
    print("  NOTA 1: o `.player-dock` foi corrigido para 44 px, e tem sonda propria")
    print("          (`diagnosticar-alvo-dock.py`). **O que esta aqui e o resto da tela.**")
    print("  NOTA 2: o `.skip-link` e EXCLUIDO — ele e alvo de TECLADO, e nao de dedo.")
    sys.exit(1)
print(">>> TODOS OS ALVOS TEM 44x44 OU MAIS")
