"""
QUAL recurso devolve 503 na pagina?

A prova de navegador registrou "Failed to load resource: the server responded
with a status of 503" — uma vez, nas duas execucoes. A mensagem NAO diz qual
URL falhou, e as minhas sondas por HTTP direto nao acharam 503 nenhum.

Preciso da URL exata antes de supor a causa. Um 503 numa carga de pagina pode
ser um provedor externo que o app chama no carregamento (nao a rota de busca)
— e a diferenca importa, porque um provedor externo fora do ar nao e defeito
do Roquetify.
"""

import sys

from playwright.sync_api import sync_playwright

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
BASE = "http://127.0.0.1:4173"


def main():
    falhas = []

    with sync_playwright() as p:
        navegador = p.chromium.launch(executable_path=CHROME, headless=True)
        pagina = navegador.new_page(viewport={"width": 1400, "height": 900})

        # Cada RESPOSTA com status >= 400, com a URL. Isto responde "qual
        # recurso" em vez de deixar a mensagem generica do console.
        def ao_responder(resposta):
            if resposta.status >= 400:
                falhas.append((resposta.status, resposta.url))

        pagina.on("response", ao_responder)
        pagina.goto(BASE, wait_until="domcontentloaded")
        pagina.wait_for_timeout(3000)

        print("=== respostas com status >= 400 no carregamento ===")
        for status, url in falhas:
            print(f"  {status}  {url}")
        if not falhas:
            print("  (nenhuma)")

        # E na busca, onde o defeito relatado aparece.
        falhas.clear()
        campo = pagina.locator("#search-input").first
        campo.click()
        campo.fill("bk")
        campo.press("Enter")
        pagina.wait_for_timeout(7000)

        print("\n=== respostas com status >= 400 na busca 'bk' ===")
        for status, url in falhas:
            print(f"  {status}  {url}")
        if not falhas:
            print("  (nenhuma)")

        navegador.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
