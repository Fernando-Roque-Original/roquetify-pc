"""
PROVA: buscar "bk" mostra as musicas famosas do BK' brasileiro?

A reclamacao textual do usuario:

  "pesquise por exemplo somente bk la no app e nao apareceu nenhuma musica do
   author BK como no spotify que ao buscar o nome do author aparece as
   musicas mais famosas"

Este script abre o app DE VERDADE no Chrome, digita "bk" na caixa de busca e
le as FAIXAS que a tela mostra.

A CORRECAO DE LEITURA — e isto ja me enganou uma vez neste mesmo arquivo:
a primeira versao varria o documento inteiro e capturava o carrossel
"Mais Tocadas" da pagina inicial. Os 13 primeiros "cards" eram sertanejo
(Zé Neto & Cristiano, Grupo Menos É Mais) IDENTICOS nas duas buscas — ou
seja, nao eram resultado de busca nenhuma. Os resultados reais comecavam na
posicao 14.

Ler o container certo (#results) e filtrar por duracao separa o que a BUSCA
devolveu do que estava na tela por outro motivo.
"""

import json
import re
import sys

from playwright.sync_api import sync_playwright

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
BASE = "http://127.0.0.1:4173"

BUSCAS = [
    {"q": "bk", "esperado": "BK'", "tipo": "nome do artista (o caso reclamado)"},
    {"q": "the weeknd", "esperado": "The Weeknd", "tipo": "artista (controle)"},
    {"q": "legiao urbana", "esperado": "Legiao Urbana", "tipo": "artista (controle)"},
]

# Mesmo leitor do prova-navegador.py: o container da busca e #results, e um
# card de FAIXA traz a duracao. Um card de secao ou de artista nao traz.
#
# SELETOR CORRIGIDO. A versao anterior varria `.card, li, article, .track-card`
# e devolvia ZERO cartoes — porque a app cria `result-card`, `track-row` e
# `hero-result`, e NENHUMA daquelas quatro classes. O seletor estava morto
# desde antes desta rodada; ele so nao aparecia porque o caso de controle
# tambem falhava, e um zero num controle se confunde com um zero legitimo.
#
# Um seletor estreito demais nao acusa a app: acusa o seletor. Ver os nomes
# reais em src/app.js — L705 `result-card`, L748 `track-row`, L939 `hero-result`.
LER_CARDS = """
() => {
  const raiz = document.getElementById("results");
  if (!raiz) return [];
  const todos = [...raiz.querySelectorAll(".result-card, .track-row, .hero-result")];
  const vistos = new Set();
  const saida = [];
  for (const card of todos) {
    if (vistos.has(card)) continue;
    vistos.add(card);
    const texto = (card.innerText ?? "").replace(/\\s+/g, " ").trim();
    if (!texto) continue;
    saida.push({ indice: saida.length + 1, texto: texto.slice(0, 150),
                 temDuracao: /\\d+:\\d{2}/.test(texto) });
    if (saida.length >= 40) break;
  }
  return saida;
}
"""


def canonico(valor):
    sem_acento = valor.lower()
    for de, para in (("á", "a"), ("à", "a"), ("ã", "a"), ("â", "a"), ("é", "e"),
                     ("ê", "e"), ("í", "i"), ("ó", "o"), ("ô", "o"), ("õ", "o"),
                     ("ú", "u"), ("ç", "c"), ("’", "'")):
        sem_acento = sem_acento.replace(de, para)
    return re.sub(r"[^a-z0-9']+", " ", sem_acento).strip()


def eh_do_artista(texto, alvo_canonico):
    """O nome do artista aparece como CREDITO INTEIRO no card?

    Fronteira de palavra, nao `in`: foi o `includes()` sem fronteira que
    confundiu "@bk21" com "BK" e "This Is Queen" com "Queen".
    """
    padrao = re.compile(r"(?:^|[\s,])" + re.escape(alvo_canonico) + r"['\s,]|" + re.escape(alvo_canonico) + r"$")
    return bool(padrao.search(canonico(texto)))


def main():
    relatorio = []
    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=CHROME, headless=True)
        pagina = navegador.new_page(viewport={"width": 1400, "height": 900})
        erros = []
        pagina.on("pageerror", lambda e: erros.append(str(e)[:160]))
        pagina.on(
            "console",
            lambda m: erros.append("console: " + m.text[:160]) if m.type == "error" else None,
        )

        pagina.goto(BASE, wait_until="domcontentloaded")
        pagina.wait_for_timeout(1500)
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
            pagina.wait_for_timeout(7000)

            cards = pagina.evaluate(LER_CARDS)
            faixas = [c for c in cards if c["temDuracao"]]
            alvo = canonico(busca["esperado"])
            do_artista, de_terceiros = [], []
            for c in faixas:
                (do_artista if eh_do_artista(c["texto"], alvo) else de_terceiros).append(c)

            print(f"\n{'=' * 74}")
            print(f"BUSCA '{busca['q']}'  ({busca['tipo']})  — alvo: {busca['esperado']}")
            print("=" * 74)
            for c in faixas[:12]:
                marca = "  " if eh_do_artista(c["texto"], alvo) else "!!"
                print(f"  {marca} {c['indice']:2}. {c['texto'][:90]}")

            primeiro = next(
                (i for i, c in enumerate(faixas, 1) if eh_do_artista(c["texto"], alvo)), -1
            )
            print(f"\n  faixas na tela:       {len(faixas)}")
            print(f"  DO ARTISTA:           {len(do_artista)}")
            print(f"  de terceiros:         {len(de_terceiros)}")
            print(f"  1a faixa do artista:  posicao {primeiro}")
            if faixas:
                print(f"  acerto no top 3:      {'SIM' if 0 < primeiro <= 3 else 'NAO'}")
                print(f"  acerto no top 10:     {'SIM' if 0 < primeiro <= 10 else 'NAO'}")

            relatorio.append(
                {
                    "busca": busca["q"],
                    "faixas": len(faixas),
                    "do_artista": len(do_artista),
                    "de_terceiros": len(de_terceiros),
                    "primeiro_do_artista": primeiro,
                    "mostrados": [c["texto"] for c in faixas[:12]],
                }
            )

        print(f"\n{'=' * 74}")
        print(f"ERROS DE PAGINA: {len(erros)}")
        for e in erros[:6]:
            print(f"   - {e}")
        print("=" * 74)

        pagina.screenshot(path="prova-bk.png", full_page=False)
        with open("prova-bk.json", "w", encoding="utf-8") as f:
            json.dump({"relatorio": relatorio, "erros": erros}, f, ensure_ascii=False, indent=2)
        print("detalhes em prova-bk.json   captura em prova-bk.png")
        navegador.close()

    return 0


if __name__ == "__main__":
    sys.exit(main())
