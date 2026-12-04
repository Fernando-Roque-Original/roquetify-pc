#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
O APP CARREGA NO RUNTIME REAL?

O cofre registra, varias vezes, defeitos que o `node --check` aprovou e que so
apareceram no navegador:

    `musicService.resolve` nao existe    -> ReferenceError na janela
    `salvarCrossfade` sem import         -> idem
    `offlineStreamUrl` sem import        -> idem, com 693 testes verdes
    preload `.mjs` com sandbox:true      -> 703 testes nao pegaram

O padrao: **teste unitario nao alcanca o runtime.**

Esta sonda abre a pagina num Chrome real, escuta os erros de pagina e confirma
que os modulos novos carregaram de fato.

Uso:  python sondas/verificar-runtime.py [url]
"""
import sys

from playwright.sync_api import sync_playwright

URL_BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4179"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

erros = []
falhas_rede = []
modulos = []

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=CHROME, headless=True)
    page = browser.new_page()

    page.on("pageerror", lambda e: erros.append(("pageerror", str(e))))
    page.on(
        "console",
        lambda m: erros.append(("console.error", m.text)) if m.type == "error" else None,
    )
    page.on(
        "requestfailed",
        lambda r: falhas_rede.append((r.url, (r.failure or ""))),
    )

    def guarda_resposta(resp):
        u = resp.url
        if "/src/" in u and (u.endswith(".mjs") or ".mjs?" in u or ".js?" in u):
            modulos.append((resp.status, u.replace(URL_BASE, "")))

    page.on("response", guarda_resposta)

    page.goto(URL_BASE, wait_until="load")
    page.wait_for_timeout(2500)

    estado = page.evaluate(
        """() => {
            const api = globalThis.Roquetify ?? null;
            return {
              temApi: Boolean(api),
              chaves: api ? Object.keys(api).sort() : [],
              titulo: document.title,
              temPainelEq: Boolean(document.getElementById('eq-panel')),
              bandasEq: document.querySelectorAll('#eq-bandas input[type="range"]').length,
              temDialogoImport: Boolean(document.getElementById('playlist-import-dialog')),
              temBotaoImport: Boolean(document.getElementById('playlist-import-open')),
              fila: document.querySelectorAll('#queue-list .queue-item').length,
            };
        }"""
    )

    browser.close()

print("=" * 74)
print("VERIFICACAO DE RUNTIME — o app carrega de verdade?")
print("=" * 74)
print(f"  url: {URL_BASE}")
print()

print(f"--- modulos carregados ({len(modulos)}) ---")
for status, url in modulos:
    marca = "ok  " if status == 200 else "FALHA"
    print(f"  [{marca}] {status} {url}")
print()

print("--- requisicoes que falharam ---")
if not falhas_rede:
    print("  nenhuma")
for url, motivo in falhas_rede:
    print(f"  {motivo}  {url}")
print()

print("--- erros de pagina ---")
if not erros:
    print("  nenhum")
for tipo, texto in erros[:15]:
    print(f"  [{tipo}] {texto[:160]}")
print()

print("--- estado do app ---")
print(f"  window.Roquetify ....... {'existe' if estado['temApi'] else 'AUSENTE'}")
print(f"  chaves expostas ........ {', '.join(estado['chaves']) or '(nenhuma)'}")
print(f"  painel do equalizador .. {'presente' if estado['temPainelEq'] else 'AUSENTE'}")
print(f"  sliders de banda ....... {estado['bandasEq']}")
print(f"  dialogo de import ...... {'presente' if estado['temDialogoImport'] else 'AUSENTE'}")
print(f"  botao de import ........ {'presente' if estado['temBotaoImport'] else 'AUSENTE'}")
print(f"  titulo do documento .... {estado['titulo']}")
print()

falhas = []
if erros:
    falhas.append(f"{len(erros)} erro(s) de pagina")
nao_ok = [m for m in modulos if m[0] != 200]
if nao_ok:
    falhas.append(f"{len(nao_ok)} modulo(s) nao servidos")
if not estado["temApi"]:
    falhas.append("window.Roquetify ausente — o boot nao completou")
if not estado["temPainelEq"]:
    falhas.append("painel do equalizador ausente no DOM")
if estado["bandasEq"] < 10:
    falhas.append(f"so {estado['bandasEq']} sliders de banda (esperado 10)")
if not estado["temBotaoImport"]:
    falhas.append("botao de import ausente")

print("=" * 74)
if falhas:
    print(f">>> {len(falhas)} PROBLEMA(S):")
    for f in falhas:
        print(f"      - {f}")
    sys.exit(1)
print(">>> O APP CARREGA SEM ERRO NO RUNTIME REAL")
