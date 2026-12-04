#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
A ORDENACAO DA FILA FUNCIONA — medido ACIONANDO o controle.

Duas versoes anteriores erraram o instrumento:
  1. perguntou `typeof ordenarFilaPorCriterio === 'function'` — funcoes de
     modulo ES nao vivem em `globalThis`, entao `False` era esperado;
  2. tentou encher a fila clicando na biblioteca e esperando `#queue-toggle`,
     que nao esta visivel no viewport headless padrao.

A prova certa: semear a SESSAO DE REPRODUCAO (`roquetify:playback-session`),
que e o que o app restaura no boot, e entao ACIONAR o select.

Uso:  python sondas/verificar-ordenar-fila.py [url]
"""
import sys

from playwright.sync_api import sync_playwright

URL_BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4185"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

erros = []

# A sessao de reproducao e o que o app le no boot (`SESSION_KEY`).
# Semeia uma fila FORA de ordem, para ordenar ter efeito visivel.
SEMEAR = """
try {
  const fila = [
    { id: 'z', entryId: 'z', name: 'Zebra',  creator: 'Anitta', durationSeconds: 300 },
    { id: 'a', entryId: 'a', name: 'Abelha', creator: 'Zeca',   durationSeconds: 100 },
    { id: 'm', entryId: 'm', name: 'Macaco', creator: 'Bruno',  durationSeconds: 200 },
  ];
  localStorage.setItem('roquetify:playback-session', JSON.stringify({
    currentTrack: fila[0],
    queueTracks: fila,
    position: 0, volume: 0.8, playbackRate: 1,
    shuffleEnabled: false, repeatMode: 0
  }));
  localStorage.setItem('roquetify:playlists', '[]');
  localStorage.setItem('roquetify:favorites', '[]');
} catch (e) {}
"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=CHROME, headless=True)
    page = browser.new_page(viewport={"width": 1400, "height": 900})
    page.on("pageerror", lambda e: erros.append(("pageerror", str(e))))
    page.on(
        "console",
        lambda m: erros.append(("console.error", m.text)) if m.type == "error" else None,
    )
    page.add_init_script(SEMEAR)
    page.goto(URL_BASE, wait_until="load")
    page.wait_for_timeout(2200)

    r = {}
    r["select_existe"] = page.locator("#queue-sort-by").count() == 1
    r["opcoes"] = page.locator("#queue-sort-by option").count()

    # Abre a fila pelo botao do app.
    # O botao vive no rodape do player, que fica FORA da viewport inicial
    # (a pagina tem 1768 px e a janela 900). O Playwright recusa clicar em
    # elemento fora da tela — e um usuario rolaria ate ele. Rolamos tambem.
    try:
        page.locator("#queue-toggle").scroll_into_view_if_needed(timeout=6000)
        page.wait_for_timeout(300)
        page.locator("#queue-toggle").click(timeout=6000)
        page.wait_for_timeout(600)
    except Exception as e:
        r["erro_toggle"] = str(e)[:90]
    r["painel_aberto"] = page.locator("#queue-panel").is_visible()

    def ordem_atual():
        return page.evaluate(
            """() => [...document.querySelectorAll('#queue-list .queue-item strong')]
                     .map(n => n.textContent.trim())"""
        )

    r["ordem_antes"] = ordem_atual()

    if r["select_existe"] and r.get("painel_aberto"):
        page.select_option("#queue-sort-by", "title")
        page.wait_for_timeout(900)
        r["ordem_por_titulo"] = ordem_atual()
        r["toast"] = page.evaluate(
            "() => { const t = document.getElementById('toast');"
            " return t && !t.hidden ? t.textContent.slice(0, 90) : null; }"
        )

        page.select_option("#queue-sort-by", "")
        page.wait_for_timeout(900)
        r["ordem_voltou"] = ordem_atual()

        page.select_option("#queue-sort-by", "author")
        page.wait_for_timeout(900)
        r["ordem_por_artista"] = ordem_atual()

    browser.close()

print("=" * 74)
print("A ORDENACAO DA FILA FUNCIONA — medido acionando o controle")
print("=" * 74)
print(f"  url: {URL_BASE}")
print()
for k, v in r.items():
    print(f"  {k:20} {v}")
print()
print("--- erros de pagina ---")
if not erros:
    print("  nenhum")
for tipo, texto in erros[:8]:
    print(f"  [{tipo}] {texto[:150]}")
print()

falhas = []
if not r.get("select_existe"):
    falhas.append("#queue-sort-by ausente")
if r.get("opcoes") != 4:
    falhas.append(f"{r.get('opcoes')} opcoes (esperado 4)")

antes = r.get("ordem_antes") or []
por_titulo = r.get("ordem_por_titulo") or []
voltou = r.get("ordem_voltou") or []
por_artista = r.get("ordem_por_artista") or []

if not antes:
    falhas.append("a fila nao encheu — o teste nao chegou a ordenar nada")
else:
    if por_titulo != ["Abelha", "Macaco", "Zebra"]:
        falhas.append(f"por titulo deu {por_titulo} (esperado Abelha, Macaco, Zebra)")
    if voltou != antes:
        falhas.append(f"'Ordem atual' devia voltar a {antes}, devolveu {voltou}")
    if por_artista != ["Zebra", "Macaco", "Abelha"]:
        falhas.append(f"por artista deu {por_artista} (esperado Zebra, Macaco, Abelha)")

if erros:
    falhas.append(f"{len(erros)} erro(s) de pagina")

print("=" * 74)
if falhas:
    print(f">>> {len(falhas)} PROBLEMA(S):")
    for f in falhas:
        print(f"      - {f}")
    sys.exit(1)
print(">>> A ORDEM MUDA, VOLTA E ORDENA POR ARTISTA — SEM ERRO")
