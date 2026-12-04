#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
NADA DE TERCEIRO VIRA HTML — o payload injetado, e o que a tela faz com ele.

===========================================================================
O QUE ESTA SONDA MEDE
===========================================================================
O servidor ECOA o que o usuario digita na busca — medido: pedindo
`<script>alert(1)</script>`, 10 dos 21 itens voltam com HTML no nome.

**Isso e esperado:** o servidor devolve DADOS.

**A defesa tem de estar na renderizacao.** E esta sonda verifica as TRES coisas:

  1. o script executou?          -> `window.__XSS` tem de ficar `None`
  2. um elemento foi injetado?   -> `img[src=x]` e `script` contam 0
  3. **a string virou TEXTO?**   -> o `onerror` aparece LITERAL na tela

**A terceira e a que distingue "bloqueei" de "nao interpretei".** Um app que
bloqueia por lista negra mostra o texto limpo; um que nunca interpreta mostra
o texto CRU.

===========================================================================
A DEFESA DO APP, MEDIDA
===========================================================================
    escapeHtml .......... 0 ocorrencias
    textContent ........ 175 ocorrencias
    innerHTML .......... 4 atribuicoes, TODAS com HTML literal do codigo

**O app nao escapa nada — porque nunca interpreta.**

> *A defesa nao e escapar o dado: e nunca interpreta-lo.*

Uso:
    python sondas/medir-xss.py [url]
"""
import json
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4233"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

PAYLOAD_NOME = "<img src=x onerror=window.__XSS=1>"
PAYLOAD_CRIADOR = "<script>window.__XSS=2</script>"

ITEM = {
    "id": "x:1", "remoteId": "1", "type": "tracks",
    "name": PAYLOAD_NOME, "creator": PAYLOAD_CRIADOR,
    "source": "audius", "streamUrl": "https://e.invalid/a.mp3",
    "durationSeconds": 100, "playbackType": "audio", "playbackScore": 10,
    "artworkUrl": "", "tone": "#fff", "externalUrl": "", "genre": "", "tags": [],
    "popularity": 0, "finalScore": 1, "identityScore": 1, "popularityScore": 0,
    "variantType": "original", "sourceLabel": "Teste",
}

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True)
    ctx = b.new_context(viewport={"width": 1400, "height": 900})
    p = ctx.new_page()

    p.goto(URL + "/#/search/x", wait_until="load")
    p.wait_for_timeout(5000)

    # A busca devolve o payload, e nao o catalogo real.
    p.route("**/api/music-search*", lambda route: route.fulfill(
        status=200, content_type="application/json",
        body=json.dumps({"items": [ITEM]})))

    p.evaluate("() => { location.hash = '#/search/teste'; }")
    p.wait_for_timeout(6000)

    d = p.evaluate("""() => ({
      xss: window.__XSS ?? null,
      imagens: document.querySelectorAll('img[src="x"]').length,
      scripts: [...document.querySelectorAll('script')]
        .filter(s => s.textContent.includes('__XSS')).length,
      textoLiteral: (document.body.innerText || '').includes('onerror'),
    })""")

    ctx.close()
    b.close()

print("=" * 74)
print("NADA DE TERCEIRO VIRA HTML")
print("=" * 74)
print(f"  o script executou? ....... {d['xss']}")
print(f"  imagens injetadas ........ {d['imagens']}")
print(f"  scripts injetados ........ {d['scripts']}")
print(f"  a string virou TEXTO? .... {d['textoLiteral']}")
print()
print("=" * 74)

falhas = []
if d["xss"] is not None:
    falhas.append(f"o payload EXECUTOU (`window.__XSS = {d['xss']}`)")
if d["imagens"]:
    falhas.append(f"{d['imagens']} elemento(s) `<img src=x>` injetado(s) no DOM")
if d["scripts"]:
    falhas.append(f"{d['scripts']} `<script>` injetado(s) no DOM")

if falhas:
    print(">>> PROBLEMA(S):")
    for f in falhas:
        print(f"      - {f}")
    raise SystemExit(1)

print(">>> NADA EXECUTOU, E NADA FOI INJETADO")
if d["textoLiteral"]:
    print(">>> (e a string aparece LITERAL na tela — o app nao interpreta, e nao bloqueia)")
