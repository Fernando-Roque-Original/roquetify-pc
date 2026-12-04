"""
ONDE A TELA LE O QUE MOSTRA?

A prova em navegador mostra artistas e albuns no topo, mas a API devolve
faixas primeiro. Uma das duas medicoes esta lendo a coisa errada.

A hipotese a testar: o seletor do meu probe esta pegando a area de SECOES
(que lista "Artistas", "Albuns" em blocos) e nao a LISTA PRINCIPAL de
resultados. Se for isso, o bug nao esta onde eu pensei, e a minha "prova"
estava medindo outra coisa — o que e exatamente o tipo de erro que eu
preciso pegar em mim mesmo antes de culpar o app.

Este script dumpa a ESTRUTURA REAL da pagina depois de uma busca: quais
containers existem, qual o id/classe de cada um, quantos filhos cada um tem
e o texto dos primeiros. Sem adivinhar seletor.
"""
import json

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:4173"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

DUMP = """
() => {
  const out = [];
  // Todo container com id, que tenha filhos, dentro do main
  const candidatos = [...document.querySelectorAll("main *, body > div, [id]")];
  const vistos = new Set();
  for (const el of candidatos) {
    if (!el.id) continue;
    if (vistos.has(el.id)) continue;
    vistos.add(el.id);
    const filhos = el.children.length;
    const cards = el.querySelectorAll(".card, li, article, .track-card").length;
    if (!filhos) continue;
    const texto = (el.innerText ?? "").replace(/\\s+/g, " ").trim();
    out.push({
      id: el.id,
      classe: (el.className ?? "").toString().slice(0, 60),
      filhos,
      cards,
      textoLen: texto.length,
      amostra: texto.slice(0, 220),
      visivel: !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length),
      hidden: el.hidden === true
    });
  }
  return out;
}
"""


def main():
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=CHROME, headless=True)
        pg = nav.new_page(viewport={"width": 1400, "height": 900})
        pg.goto(BASE, wait_until="domcontentloaded")
        pg.wait_for_timeout(1500)
        for sel in ["#welcome-close", "#onboarding-close", "[data-close]", "#settings-close"]:
            try:
                b = pg.locator(sel).first
                if b.count() and b.is_visible():
                    b.click(timeout=1500)
                    pg.wait_for_timeout(300)
            except Exception:
                pass

        campo = pg.locator("#search-input").first
        campo.click()
        campo.fill("anitta envolver")
        campo.press("Enter")
        pg.wait_for_timeout(7000)

        print("=" * 78)
        print("  ESTRUTURA REAL DA PAGINA DEPOIS DA BUSCA")
        print("=" * 78)

        containers = pg.evaluate(DUMP)
        # Ordenar pelos que tem mais cards — esses sao as listas de verdade.
        containers.sort(key=lambda c: -c["cards"])
        for c in containers[:18]:
            print()
            print(f'  #{c["id"]}  .{c["classe"]}')
            print(f'     filhos={c["filhos"]}  cards={c["cards"]}  texto={c["textoLen"]}  visivel={c["visivel"]}  hidden={c["hidden"]}')
            if c["amostra"]:
                print(f'     "{c["amostra"][:180]}"')

        # Responder direto a pergunta: o que ha no container de resultados?
        print()
        print("=" * 78)
        print("  A PERGUNTA DIRETA: quem manda na tela?")
        print("=" * 78)
        resposta = pg.evaluate("""
        () => {
          const ids = ["results", "results-content", "search-results", "results-list", "all-results"];
          const achados = {};
          for (const id of ids) {
            const el = document.getElementById(id);
            if (!el) { achados[id] = null; continue; }
            const cards = [...el.querySelectorAll(".card, li, article, .track-card")];
            achados[id] = {
              cards: cards.length,
              primeiros: cards.slice(0, 8).map(c => (c.innerText ?? "").replace(/\\s+/g, " ").trim().slice(0, 80))
            };
          }
          return achados;
        }
        """)
        for id_, dados in resposta.items():
            if dados is None:
                print(f'  #{id_}: NAO EXISTE')
            else:
                print(f'  #{id_}: {dados["cards"]} cards')
                for i, t in enumerate(dados["primeiros"], 1):
                    print(f'      {i}. {t}')

        nav.close()


if __name__ == "__main__":
    main()
