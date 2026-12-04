"""O SELETOR DE CORES - o `<input type="color">` nativo, medido.

O QUE O OPERADOR MANDOU (print)
=============================================================================
O seletor NATIVO do Chromium - **um retangulo chapado com a cor**, e o `RGB`
mostrado ao lado. *Ele nao e nosso, e e feio por isso.*

> *"Nao e nosso, e e feio por isso."* **A queixa nao e a funcionalidade: e a
> procedencia.**

O QUE ESTA SONDA MEDE
=============================================================================
1. **acha todos os `<input type="color">`** - e diz em que tela cada um esta;
2. **mede a aparencia de cada um**: *tamanho, borda, e se o controle e o nativo;*
3. **e le o valor atual** - *para a troca preservar a cor que a pessoa ja escolheu.*

**E ela mede o que o navegador DESENHA:** *o `appearance` do input, que e o que o
Chromium usa para decidir se desenha a caixa nativa.*

**A PROVA NEGATIVA:** *ela tem de achar o input ANTES de eu substituir.* *Se depois
da troca ela nao achar nenhum `<input type="color">`, o defeito foi resolvido.*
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
  const achados = [];
  for (const el of document.querySelectorAll('input[type="color"]')) {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    // **em que tela ele esta?** - sobe ate achar um id de view
    let tela = '(fora de view)';
    let n = el;
    while (n && n !== document.body) {
      if (n.id && (n.id.endsWith('-view') || n.tagName === 'DIALOG')) { tela = n.id; break; }
      n = n.parentElement;
    }
    achados.push({
      id: el.id || '(sem id)',
      valor: el.value,
      paiClasse: (el.parentElement?.className || '').toString().slice(0, 30),
      tela,
      visivel: r.width > 0 && r.height > 0,
      w: Math.round(r.width), h: Math.round(r.height),
      appearance: cs.appearance,
      border: cs.border,
      radius: cs.borderRadius,
      padding: cs.padding,
      background: cs.backgroundColor,
      // **o que o Chromium desenha**: o `display` do interno
      temSwatch: !!el.shadowRoot || el.offsetWidth > 0,
    });
  }
  return {
    total: achados.length,
    achados,
    // e a LISTA de onde a cor aparece no app, para eu saber o alcance
    estados: [...document.querySelectorAll('[id*="color"], [class*="color"], [class*="cor"]')]
      .slice(0, 14).map(e => ({ tag: e.tagName.toLowerCase(),
                                id: e.id || '', cls: (e.className || '').toString().slice(0, 26) })),
  };
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  O SELETOR DE CORES - o `<input type=\"color\">` nativo, medido")
    print("=" * 78)
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        p.goto(f"{base}/#/home", wait_until="load")
        p.wait_for_timeout(8000)

        # **1. na home, direto**
        d = p.evaluate(JS)
        print(f"  --- na home: {d['total']} `<input type=\"color\">` ---")
        for x in d["achados"]:
            print(f"    #{x['id']}  valor={x['valor']}  visivel={x['visivel']}  "
                  f"{x['w']}x{x['h']}  tela={x['tela']}")
            print(f"        appearance={x['appearance']}  radius={x['radius']}  padding={x['padding']}")
            print(f"        border={x['border'][:60]}")
            print(f"        background={x['background']}")
        print()

        # **2. nos dialogos e na tela de temas**
        for gatilho, nome in [("source-settings", "o dialogo de preferencias"),
                              ("theme-open", "a tela de temas")]:
            ok = p.evaluate("""(id) => {
              const b = document.getElementById(id) || document.querySelector(`[data-opens="${id}"]`);
              if (b) { b.click(); return true; } return false;
            }""", gatilho)
            p.wait_for_timeout(3000)
            d = p.evaluate(JS)
            print(f"  --- em {nome} (abriu: {ok}): {d['total']} input(s) de cor ---")
            for x in d["achados"]:
                print(f"    #{x['id']}  valor={x['valor']}  {x['w']}x{x['h']}  tela={x['tela']}")
                print(f"        appearance={x['appearance']}  radius={x['radius']}")
            if d["estados"]:
                print(f"    e os elementos com 'cor'/'color' no id ou classe:")
                for e in d["estados"][:8]:
                    print(f"        <{e['tag']} id=\"{e['id']}\" class=\"{e['cls']}\">")
            p.keyboard.press("Escape")
            p.wait_for_timeout(800)
            print()

        print("=" * 78)
        print("  *a PROVA NEGATIVA: depois da troca, esta sonda tem de achar ZERO")
        print("   `<input type=\"color\">` - e o seletor novo tem de aparecer no lugar.*")
        print("=" * 78)
        ctx.close()
        b.close()


if __name__ == "__main__":
    main()
