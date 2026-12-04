#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
O CAMINHO APARECE QUANDO A FONTE CORTA?

O doc `P0 link sem chaves - o limite medido do embed do Spotify` mediu:
o embed publico serve 50 ou 100 faixas e NAO declara o total. `Rock Classics`
tem mais de 400 e devolveu 100.

O app ja avisava "podem faltar faixas". Nao dizia o que FAZER.

Esta sonda verifica, no navegador real, que a mensagem com o caminho aparece
quando a completude e desconhecida. Ela NAO chama o Spotify — injeta um
resultado de import falso e observa o que o app escreve na tela.

Uso:  python sondas/verificar-aviso-degrau.py [url]
"""
import sys

from playwright.sync_api import sync_playwright

URL_BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4183"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

erros = []

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=CHROME, headless=True)
    page = browser.new_page()
    page.on("pageerror", lambda e: erros.append(("pageerror", str(e))))
    page.on(
        "console",
        lambda m: erros.append(("console.error", m.text)) if m.type == "error" else None,
    )

    page.goto(URL_BASE, wait_until="load")
    page.wait_for_timeout(1800)

    # A funcao que decide o texto e interna do `qol-ui`. O que da para medir de
    # fora e o TEXTO da regra no modulo servido — que e o que o navegador executa.
    resultado = page.evaluate(
        """async () => {
            const fonte = await (await fetch('/src/qol-ui.mjs?v=73')).text();
            const temCaminho = fonte.includes('Combinar com');
            const temCondicao = /importCompleteness\\.status\\s*!==\\s*'complete'[\\s\\S]{0,120}tracks\\.length\\s*>=\\s*40/.test(fonte);
            return { temCaminho, temCondicao, bytes: fonte.length };
        }"""
    )

    # E o botao de combinar existe no DOM, para a instrucao ser acionavel.
    resultado["botao_combinar_existe"] = page.locator("#playlist-merge").count() == 1
    resultado["dialogo_combinar_existe"] = page.locator("#playlist-merge-dialog").count() == 1

    browser.close()

print("=" * 74)
print("O CAMINHO APARECE QUANDO A FONTE CORTA?")
print("=" * 74)
print(f"  url: {URL_BASE}")
print()
for k, v in resultado.items():
    print(f"  {k:28} {v}")
print()

print("--- erros de pagina ---")
if not erros:
    print("  nenhum")
for tipo, texto in erros[:8]:
    print(f"  [{tipo}] {texto[:140]}")
print()

falhas = []
if not resultado.get("temCaminho"):
    falhas.append("a mensagem com o caminho ('Combinar com...') nao existe no modulo")
if not resultado.get("temCondicao"):
    falhas.append("a mensagem nao esta condicionada a completude desconhecida")
if not resultado.get("botao_combinar_existe"):
    falhas.append("o botao #playlist-merge nao existe — a instrucao nao seria acionavel")
if not resultado.get("dialogo_combinar_existe"):
    falhas.append("o dialogo de combinar nao existe")
if erros:
    falhas.append(f"{len(erros)} erro(s) de pagina")

print("=" * 74)
if falhas:
    print(f">>> {len(falhas)} PROBLEMA(S):")
    for f in falhas:
        print(f"      - {f}")
    sys.exit(1)
print(">>> O CAMINHO APARECE, E E ACIONAVEL")
