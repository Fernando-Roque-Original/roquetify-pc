"""
PROVA EM NAVEGADOR REAL — o criterio que o mapa exige.

Nao vale medir a API e concluir que a interface esta certa. O que o usuario
ve e o DOM, e o caminho ate o DOM passa por app.js, pelo fetch do front, pela
montagem da lista e pelo CSS. Qualquer um desses pode reordenar o que o
servidor mandou.

Este script abre o Chrome de verdade, digita na caixa de busca e LE A TELA.
Portado para Python porque o Playwright deste ambiente esta instalado para
Python, nao para Node (medido: `Cannot find package 'playwright'`).

Rodar com:
    $env:PYTHONIOENCODING="utf-8"; $env:PYTHONUTF8="1"
    python prova-navegador.py
"""
import json
import re
import sys

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:4173"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

BUSCAS = [
    {"q": "the weeknd blinding lights", "oficial": "The Weeknd"},
    {"q": "adele hello", "oficial": "Adele"},
    {"q": "legiao urbana tempo perdido", "oficial": "Legião Urbana"},
    {"q": "anitta envolver", "oficial": "Anitta"},
]

# As palavras que denunciam uma variante na tela.
VARIANTE = re.compile(
    r"\b(cover|remix|karaoke|instrumental|8-bit|mashup|bootleg|remake|ao vivo)\b",
    re.IGNORECASE,
)

LER_CARDS = """
() => {
  // #results contem o hero + a navegacao de categorias como filhos DIRECTOS,
  // e a LISTA DE FAIXAS fica mais fundo. Medi com diagnosticar-dom.py: os
  // cards de faixa tem numero de ordem ("1 Envolver Anitta ... 3:13").
  //
  // Entao leio os descendentes que PARECEM faixa, em vez dos filhos
  // diretos: um card de faixa traz a duracao no fim e os botoes de acao.
  // O container certo e #results; o que eu varro dentro dele sao os cards.
  const raiz = document.getElementById("results");
  if (!raiz) return [];
  const todos = [...raiz.querySelectorAll(".card, li, article, .track-card")];
  const vistos = new Set();
  const saida = [];
  for (const card of todos) {
    // Evita contar o mesmo card duas vezes quando ele casa com dois seletores.
    if (vistos.has(card)) continue;
    vistos.add(card);
    const texto = (card.innerText ?? "").replace(/\\s+/g, " ").trim();
    if (!texto) continue;
    // Um card de secao e curto e nao tem duracao ("Abir Artistas — @Adutta").
    const temDuracao = /\\d+:\\d{2}/.test(texto);
    saida.push({ indice: saida.length + 1, texto: texto.slice(0, 150), temDuracao });
    if (saida.length >= 30) break;
  }
  return saida;
}
"""

LER_TOPRESULT = """
() => {
  const el = document.querySelector(".hero-result, #top-result, .top-result");
  return el ? (el.innerText ?? "").replace(/\\s+/g, " ").trim().slice(0, 150) : "";
}
"""


def main():
    erros = []
    relatorio = []
    oficial_no_top3 = 0
    variantes_no_top10 = 0
    total_no_top10 = 0

    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=CHROME, headless=True)
        pagina = navegador.new_page(viewport={"width": 1400, "height": 900})

        pagina.on("pageerror", lambda e: erros.append(str(e)[:160]))
        pagina.on(
            "console",
            lambda m: erros.append("console: " + m.text[:160]) if m.type == "error" else None,
        )

        pagina.goto(BASE, wait_until="domcontentloaded")
        pagina.wait_for_timeout(1500)

        # Fecha qualquer sobreposicao inicial que bloqueie a busca.
        for seletor in ["#welcome-close", "#onboarding-close", "[data-close]", "#settings-close"]:
            try:
                b = pagina.locator(seletor).first
                if b.count() and b.is_visible():
                    b.click(timeout=1500)
                    pagina.wait_for_timeout(300)
            except Exception:
                pass

        for busca in BUSCAS:
            campo = pagina.locator("#search-input").first
            campo.click()
            campo.fill("")
            pagina.wait_for_timeout(150)
            campo.fill(busca["q"])
            campo.press("Enter")
            pagina.wait_for_timeout(6500)

            cards = pagina.evaluate(LER_CARDS)
            top_result = pagina.evaluate(LER_TOPRESULT)

            # A prova mede as FAIXAS da lista, e o hero como posicao 0.
            faixas = [c for c in cards if c["temDuracao"]]
            top10 = faixas[:10]
            com_variante = [c for c in top10 if VARIANTE.search(c["texto"])]
            alvo = busca["oficial"].lower()
            posicao = -1
            for c in faixas:
                if alvo in c["texto"].lower() and not VARIANTE.search(c["texto"]):
                    posicao = c["indice"]
                    break
            # O hero entra como posicao 1 quando e a propria gravacao oficial.
            hero_oficial = (
                bool(top_result)
                and alvo in top_result.lower()
                and not VARIANTE.search(top_result)
            )
            if hero_oficial:
                posicao = 1
            if 0 < posicao <= 3:
                oficial_no_top3 += 1
            variantes_no_top10 += len(com_variante)
            total_no_top10 += len(top10)

            relatorio.append(
                {
                    "busca": busca["q"],
                    "cards_na_tela": len(faixas),
                    "hero_e_oficial": hero_oficial,
                    "top_result": top_result[:90],
                    "posicao_oficial": posicao,
                    "variantes_no_top10": len(com_variante),
                    "amostra": [f"{c['indice']}. {c['texto'][:95]}" for c in faixas[:6]],
                }
            )

        navegador.close()

    print("=" * 72)
    print("  PROVA EM NAVEGADOR REAL — Roquetify")
    print("=" * 72)
    for r in relatorio:
        print()
        print(f'### "{r["busca"]}"')
        print(f'   cards na tela: {r["cards_na_tela"]}   variantes no top10: {r["variantes_no_top10"]}')
        pos = r["posicao_oficial"] if r["posicao_oficial"] > 0 else "NAO ENCONTRADO"
        print(f"   posicao do artista oficial (sem variante): {pos}")
        if r["top_result"]:
            print(f'   topResult: {r["top_result"]}')
        print("   o que a tela mostra:")
        for linha in r["amostra"]:
            print(f"     {linha}")

    print()
    print("=" * 72)
    print(f"OFICIAL NO TOP 3: {oficial_no_top3}/{len(BUSCAS)} buscas")
    print(f"VARIANTES NO TOP 10: {variantes_no_top10}/{total_no_top10}")
    print(f"ERROS DE PAGINA: {len(erros)}")
    for e in erros[:6]:
        print(f"   ! {e}")
    print("=" * 72)

    with open("prova-navegador.json", "w", encoding="utf-8") as f:
        json.dump(
            {
                "relatorio": relatorio,
                "oficial_no_top3": oficial_no_top3,
                "variantes_no_top10": variantes_no_top10,
                "total_no_top10": total_no_top10,
                "erros": erros,
            },
            f,
            ensure_ascii=False,
            indent=2,
        )
    print("detalhes em prova-navegador.json")


if __name__ == "__main__":
    main()
