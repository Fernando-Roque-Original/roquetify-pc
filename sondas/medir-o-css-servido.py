"""O CSS SERVIDO - e a unica medicao que importa depois de um estrago.

POR QUE ELA
=============================================================================
Eu quebrei o `styles.css` com um apagador que casava regex sem entender `@media`,
e depois o reparei. **O balanco fechou (`profundidade 0`), mas:**

    chaves cruas: abre=634  fecha=635     <<< uma `}` a mais

**Os dois numeros discordam** - *e a diferenca e o comentario: o percurso pula, a
contagem crua nao. **Ou seja: ha um `}` dentro de um comentario, ou o reparo pos um.***

> *E "balanceado" nao e "identico ao que era".* **A pergunta certa nao e se o texto
> fecha - e se o NAVEGADOR entende o mesmo CSS de antes.**

O QUE ESTA SONDA MEDE
=============================================================================
**Ela pergunta ao NAVEGADOR, folha por folha:**

    quantas regras ele LEU?
    quantas ele DESCARTOU?   (o `styleSheets[i].cssRules` pula o invalido)

**E o numero que decide e a CONTAGEM DE REGRAS.** *Antes do estrago, a folha tinha
**498**. Se agora tiver 498 (mais ou menos o que eu adicionei), o arquivo esta sao.*

**E ela lista as `@media`** - *porque foi nelas que eu mexi, e o `css-na-media-certa`
conta 22.* **Se o numero mudou, o estrago esta la.**

USO
=============================================================================
    python sondas/medir-o-css-servido.py [http://127.0.0.1:4173]
"""

import os
import socket
import subprocess
import sys
import time

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# **Os numeros de ANTES do estrago** - medidos nesta sessao, e nao estimados.
# *`styles.css` tinha 498 regras, e o arquivo tinha 22 `@media`.*
ANTES_REGRA = 498
ANTES_MEDIA = 22


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


JS = """() => {
  const folhas = [];
  for (const ss of document.styleSheets) {
    let regras = null, erro = null;
    try { regras = ss.cssRules; } catch (e) { erro = e.name; }
    if (!regras) { folhas.push({ href: (ss.href || '(inline)').split('/').pop(), erro }); continue; }
    let medias = 0;
    const condicoes = [];
    const conta = (lista) => {
      for (const r of lista) {
        const filhas = r.cssRules;
        if (filhas && filhas.length) {
          if (r.conditionText) { medias++; condicoes.push(r.conditionText.slice(0, 40)); }
          conta(filhas);
        }
      }
    };
    conta(regras);
    folhas.push({ href: (ss.href || '(inline)').split('/').pop(),
                  regras: regras.length, medias, condicoes });
  }
  return folhas;
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  O CSS SERVIDO - o que o NAVEGADOR leu")
    print("=" * 78)
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        p.goto(f"{base}/#/home", wait_until="load")
        p.wait_for_timeout(8000)

        folhas = p.evaluate(JS)
        total_regras = 0
        total_media = 0
        for f in folhas:
            if f.get("erro"):
                print(f"    {f['href']:24} ILEGIVEL ({f['erro']})")
                continue
            print(f"    {f['href']:24} {f['regras']:>5} regras   {f.get('medias', 0):>3} @media")
            if "styles.css" in f["href"]:
                total_regras = f["regras"]
                total_media = f.get("medias", 0)
                for c in f.get("condicoes", [])[:26]:
                    print(f"        @media {c}")
        print()

        print("  --- a comparacao com o ANTES do estrago ---")
        print(f"    regras: antes {ANTES_REGRA}  ->  agora {total_regras}   "
              f"(diferenca {total_regras - ANTES_REGRA:+d})")
        print(f"    @media: antes {ANTES_MEDIA}  ->  agora {total_media}   "
              f"(diferenca {total_media - ANTES_MEDIA:+d})")
        print()

        # e uma regra que eu SEI que existe, para provar que o arquivo foi lido
        prova = p.evaluate("""() => {
          const el = document.querySelector('.app-shell') || document.body;
          const cs = getComputedStyle(el);
          // o `box-sizing` global, que esta na PRIMEIRA regra do arquivo
          const teste = document.createElement('div');
          document.body.append(teste);
          const bx = getComputedStyle(teste).boxSizing;
          teste.remove();
          return { boxSizing: bx, fonteDoBody: cs.fontFamily.slice(0, 40) };
        }""")
        print("  --- a prova de que o arquivo foi LIDO ---")
        print(f"    `box-sizing` global (a 1a regra) .. {prova['boxSizing']}")
        print(f"    a fonte do body ................... {prova['fonteDoBody']!r}")
        print()

        print("=" * 78)
        if total_regras == 0:
            print(">>> O NAVEGADOR NAO LEU NENHUMA REGRA. O arquivo esta quebrado.")
            return 1
        if abs(total_regras - ANTES_REGRA) > 40:
            print(f">>> A CONTAGEM MUDOU {total_regras - ANTES_REGRA:+d}.")
            print("    *Pode ser o que eu adicionei - ou pode ser o estrago.*")
            print("    **Confira a tela: o que sumiu, aparece aqui.**")
            return 2
        print(f">>> O NAVEGADOR LEU {total_regras} REGRAS - a contagem bate com o antes.")
        print("    **E isto nao prova que o CSS esta certo: prova que ele foi LIDO.**")
        print("    *O que decide se esta CERTO e a tela - e o proximo passo e olhar.*")
        print("=" * 78)
        return 0


if __name__ == "__main__":
    sys.exit(main())
