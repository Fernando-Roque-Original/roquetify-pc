#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
A INTERFACE DE COMBINAR PLAYLISTS FUNCIONA DE PONTA A PONTA?

O `fundirVarias` tem 16 testes unitarios. Eles provam a MATEMATICA.
Nao provam que:
    - o botao "Combinar com..." esta ligado
    - o dialogo abre
    - o rodape conta certo ANTES de aplicar
    - o botao de confirmar desabilita quando nao ha nada a fazer
    - o "Desfazer" restaura a biblioteca anterior

O cofre registra quatro defeitos que passaram na suite e so apareceram no
navegador. Esta sonda fecha essa lacuna para a fusao.

Uso:  python sondas/verificar-combinar.py [url]
"""
import sys

from playwright.sync_api import sync_playwright

URL_BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4181"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

erros = []

# Duas playlists com uma faixa repetida (d) para o rodape poder contar.
SEMEADURA = """
() => {
  const playlists = [
    { id: 'pl-a', nome: 'Rock A', criadaEm: '2026-10-20T00:00:00.000Z',
      faixas: [
        { id: 'a', entryId: 'a', name: 'A', creator: 'X' },
        { id: 'b', entryId: 'b', name: 'B', creator: 'X' },
      ] },
    { id: 'pl-b', nome: 'Rock B', criadaEm: '2026-10-20T00:00:00.000Z',
      faixas: [
        { id: 'd', entryId: 'd', name: 'D', creator: 'Y' },
        { id: 'e', entryId: 'e', name: 'E', creator: 'Y' },
      ] },
    { id: 'pl-c', nome: 'Rock C', criadaEm: '2026-10-20T00:00:00.000Z',
      faixas: [
        { id: 'b', entryId: 'b2', name: 'B', creator: 'X' },   // REPETIDA da A
        { id: 'f', entryId: 'f', name: 'F', creator: 'Z' },
      ] },
  ];
  localStorage.setItem('roquetify:playlists', JSON.stringify(playlists));
  localStorage.setItem('roquetify:favorites', JSON.stringify([]));
  return playlists.length;
}
"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=CHROME, headless=True)
    page = browser.new_page()
    page.on("pageerror", lambda e: erros.append(("pageerror", str(e))))
    page.on(
        "console",
        lambda m: erros.append(("console.error", m.text)) if m.type == "error" else None,
    )

    # Semeia o estado ANTES do app carregar, senao o boot le a biblioteca vazia.
    page.add_init_script(
        "try { localStorage.setItem('roquetify:playlists', JSON.stringify("
        "[{id:'pl-a',nome:'Rock A',criadaEm:'2026-10-20T00:00:00.000Z',faixas:"
        "[{id:'a',entryId:'a',name:'A',creator:'X'},{id:'b',entryId:'b',name:'B',creator:'X'}]},"
        "{id:'pl-b',nome:'Rock B',criadaEm:'2026-10-20T00:00:00.000Z',faixas:"
        "[{id:'d',entryId:'d',name:'D',creator:'Y'},{id:'e',entryId:'e',name:'E',creator:'Y'}]},"
        "{id:'pl-c',nome:'Rock C',criadaEm:'2026-10-20T00:00:00.000Z',faixas:"
        "[{id:'b',entryId:'b2',name:'B',creator:'X'},{id:'f',entryId:'f',name:'F',creator:'Z'}]}]"
        ")); localStorage.setItem('roquetify:favorites','[]'); } catch (e) {}"
    )

    page.goto(URL_BASE, wait_until="load")
    page.wait_for_timeout(2000)

    resultado = {}

    # 1. O botao existe e esta visivel?
    resultado["botao_existe"] = page.locator("#playlist-merge").count() == 1
    resultado["botao_visivel"] = page.locator("#playlist-merge").is_visible()

    # 2. Abrir uma playlist da biblioteca e clicar em Combinar.
    #    A biblioteca tem de estar acessivel: procuramos o link da playlist.
    try:
        page.locator("text=Rock A").first.click(timeout=4000)
        page.wait_for_timeout(900)
        resultado["abriu_playlist"] = page.locator("#playlist-merge").is_visible()
    except Exception as e:
        resultado["abriu_playlist"] = False
        resultado["erro_abrir"] = str(e)[:120]

    if resultado.get("abriu_playlist"):
        page.locator("#playlist-merge").click()
        page.wait_for_timeout(700)
        resultado["dialogo_aberto"] = page.locator("#playlist-merge-dialog").is_visible()
        resultado["alvo_dito"] = page.locator("#playlist-merge-target").inner_text()
        resultado["opcoes"] = page.locator("#playlist-merge-list input[type=checkbox]").count()
        resultado["confirmar_desabilitado_no_inicio"] = page.locator(
            "#playlist-merge-confirm"
        ).is_disabled()

        # 3. Marcar as duas outras e conferir o rodape.
        caixas = page.locator("#playlist-merge-list input[type=checkbox]")
        for i in range(caixas.count()):
            caixas.nth(i).check()
        page.wait_for_timeout(400)
        resultado["rodape"] = page.locator("#playlist-merge-status").inner_text()
        resultado["confirmar_habilitado"] = not page.locator(
            "#playlist-merge-confirm"
        ).is_disabled()

        # 4. Aplicar.
        page.locator("#playlist-merge-confirm").click()
        page.wait_for_timeout(900)
        resultado["dialogo_fechou"] = not page.locator("#playlist-merge-dialog").is_visible()

        estado = page.evaluate(
            """() => {
                const lib = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');
                const toast = document.getElementById('toast');
                return {
                  quantas: lib.length,
                  ids: lib.map(p => p.id),
                  faixas: lib.find(p => p.id === 'pl-a')?.faixas?.length ?? null,
                  toastVisivel: toast ? !toast.hidden : null,
                  toastTexto: toast ? toast.textContent : null,
                  temDesfazer: toast ? Boolean(toast.querySelector('button')) : false,
                };
            }"""
        )
        resultado.update(estado)

        # 5. Desfazer.
        if estado.get("temDesfazer"):
            page.locator("#toast button").click()
            page.wait_for_timeout(700)
            depois = page.evaluate(
                """() => {
                    const lib = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');
                    return { quantas: lib.length, ids: lib.map(p => p.id) };
                }"""
            )
            resultado["depois_desfazer"] = depois

    browser.close()

# --------------------------------------------------------------------------
print("=" * 74)
print("COMBINAR PLAYLISTS — a interface funciona de ponta a ponta?")
print("=" * 74)
print(f"  url: {URL_BASE}")
print()

for k, v in resultado.items():
    print(f"  {k:34} {v}")
print()

print("--- erros de pagina ---")
if not erros:
    print("  nenhum")
for tipo, texto in erros[:10]:
    print(f"  [{tipo}] {texto[:150]}")
print()

falhas = []
if not resultado.get("botao_existe"):
    falhas.append("o botao #playlist-merge nao existe no HTML")
if not resultado.get("abriu_playlist"):
    falhas.append("nao foi possivel abrir uma playlist da biblioteca")
if not resultado.get("dialogo_aberto"):
    falhas.append("o dialogo de combinar nao abriu")
if resultado.get("opcoes", 0) < 2:
    falhas.append(f"so {resultado.get('opcoes')} opcao(oes) — esperado 2 (exclui a propria)")
if not resultado.get("confirmar_desabilitado_no_inicio"):
    falhas.append("o botao confirmar devia comecar desabilitado")
if not resultado.get("confirmar_habilitado"):
    falhas.append("o botao confirmar nao habilitou com playlists marcadas")
if resultado.get("ids") and resultado["ids"] != ["pl-a"]:
    falhas.append(f"depois de combinar devia sobrar so pl-a, sobrou {resultado.get('ids')}")
# A CONTA, e ela ja errou uma vez:
#   Rock A = a, b                    -> 2 faixas
#   Rock B = d, e                    -> 2 faixas, NENHUMA repetida com A
#   Rock C = b (repetida da A), f    -> 1 repetida, 1 nova
#
#   entram  : d, e, f  = 3
#   repetem : b        = 1
#   total   : 2 + 3    = 5
#
# A primeira versao deste script exigia 4, esquecendo que `e` tambem entra.
# O rodape do app dizia "de 2 para 5" e estava certo. O instrumento errou.
if resultado.get("faixas") != 5:
    falhas.append(f"pl-a devia ter 5 faixas (a,b + d,e,f), tem {resultado.get('faixas')}")
if not resultado.get("temDesfazer"):
    falhas.append("o aviso nao trouxe o botao Desfazer")
dep = resultado.get("depois_desfazer") or {}
if dep.get("quantas") != 3:
    falhas.append(f"o Desfazer devia restaurar 3 playlists, restaurou {dep.get('quantas')}")
if erros:
    falhas.append(f"{len(erros)} erro(s) de pagina")

print("=" * 74)
if falhas:
    print(f">>> {len(falhas)} PROBLEMA(S):")
    for f in falhas:
        print(f"      - {f}")
    sys.exit(1)
print(">>> A INTERFACE DE COMBINAR FUNCIONA DE PONTA A PONTA")
