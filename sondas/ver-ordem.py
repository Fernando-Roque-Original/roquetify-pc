"""Olha a lista COMPLETA de faixas e a ordem real das fontes."""
import json
import sys
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:4173"
CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"


def main():
    with sync_playwright() as p:
        navegador = p.chromium.launch(
            executable_path=CHROME,
            headless=False,
            args=["--autoplay-policy=no-user-gesture-required"],
        )
        pagina = navegador.new_page()
        pagina.goto(BASE, wait_until="networkidle")
        pagina.wait_for_timeout(3000)

        print("=== vai direto para a categoria de FAIXAS ===")
        pagina.evaluate("() => { location.hash = '#/search/the%20weeknd%20blinding%20lights/tracks'; }")
        pagina.wait_for_timeout(16000)

        dados = pagina.evaluate(
            """() => {
                const linhas = [...document.querySelectorAll('.track-list > *, .track-row, li')];
                const fontes = linhas.map(l => {
                    const selo = l.querySelector('[class*=source], .source-badge');
                    const nome = l.querySelector('[class*=title], h3, h4, strong');
                    return {
                        fonte: (selo?.textContent ?? '').trim().slice(0, 34),
                        nome: (nome?.textContent ?? '').trim().slice(0, 40),
                    };
                }).filter(x => x.fonte || x.nome);
                return { total: fontes.length, amostra: fontes.slice(0, 18) };
            }"""
        )
        print(f"   linhas de faixa encontradas: {dados['total']}")
        for i, f in enumerate(dados["amostra"]):
            print(f"     {i+1:2}. [{f['fonte']:34}] {f['nome']}")

        print("\n=== o visiblePlayableTracks esta ordenado? ===")
        ordem = pagina.evaluate(
            """() => {
                // A lista que o player usa para avançar automaticamente.
                const t = window.Roquetify;
                return { temApi: !!t };
            }"""
        )
        print(f"   {json.dumps(ordem)}")

        print("\n=== busca o aviso de teto em toda a pagina ===")
        achou = pagina.evaluate(
            """() => {
                const t = document.body.innerText;
                return {
                    temTocaAprox: /toca ~\\d+s/i.test(t),
                    temAmostra: /amostra \\d+s/i.test(t),
                    trechos: (t.match(/[^\\n]*(toca ~|amostra )\\d+s[^\\n]*/gi) ?? []).slice(0, 5),
                };
            }"""
        )
        print(f"   {json.dumps(achou, ensure_ascii=False, indent=2)}")

        navegador.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
