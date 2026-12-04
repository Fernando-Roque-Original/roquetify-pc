#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
A ACESSIBILIDADE MEDIDA NO DOM — onde o JS criou os botoes.

===========================================================================
POR QUE UMA SONDA, E NAO UM TESTE
===========================================================================
O `index.html` tem 185 ids, mas **a maioria dos botoes nasce em JavaScript**.
MEDIDO na pagina: **98 botoes**, e o HTML declarado tem uma fracao disso.

**A primeira versao desta medicao foi um TESTE que lia o `app.js` e recortava
janelas de 500 a 700 caracteres em volta de cada `createElement("button")`.**

E acusou **12 botoes e 6 imagens como sem nome** — enquanto a MEDICAO NA PAGINA
dizia **0**.

A causa, medida em dois casos:

    createFavoriteButton (L1173)  -> o `aria-label` e aplicado por QUEM CHAMA
    aplicarCapa (L609)            -> o `image.alt` esta na L610, FORA da janela

> *Um recorte de tamanho fixo corta no meio — e o que fica fora parece ausente.*

**A divisao de trabalho:**

    test/acessibilidade.test.js   ->  o HTML declarado, INTEIRO
    sondas/medir-acessibilidade.py ->  o DOM, onde o JS criou o resto

Confundir os dois produziu 12 falsos positivos.

Uso:
    python sondas/medir-acessibilidade.py [url]
"""
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4231"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

MEDIR = """() => {
  const botoes = [...document.querySelectorAll('button')];
  const semNome = botoes.filter(b =>
    !b.textContent.trim() && !b.getAttribute('aria-label') && !b.getAttribute('title'));

  const imagens = [...document.querySelectorAll('img')];
  const semAlt = imagens.filter(i => !i.hasAttribute('alt'));

  // Interativos que nao sao botao — nao recebem foco nem sao anunciados.
  const falsos = [...document.querySelectorAll('div[onclick], span[onclick], a[href="#"]')];

  return {
    botoes: botoes.length,
    botoesSemNome: semNome.length,
    amostraSemNome: semNome.slice(0, 5).map(b => b.className || '(sem classe)'),
    imagens: imagens.length,
    imagensSemAlt: semAlt.length,
    ariaLive: document.querySelectorAll('[aria-live]').length,
    roleStatus: document.querySelectorAll('[role="status"]').length,
    landmarks: document.querySelectorAll('header,nav,main,aside,footer').length,
    h1: document.querySelectorAll('h1').length,
    lang: document.documentElement.lang,
    falsosInterativos: falsos.length,
  };
}"""

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True)
    # PERFIL LIMPO: e como o usuario novo ve.
    ctx = b.new_context(viewport={"width": 1400, "height": 900})
    p = ctx.new_page()
    erros = []
    p.on("pageerror", lambda e: erros.append(str(e)[:140]))
    p.goto(URL, wait_until="load")
    p.wait_for_timeout(6000)

    d = p.evaluate(MEDIR)
    ctx.close()
    b.close()

print("=" * 74)
print("ACESSIBILIDADE NO DOM — onde os botoes sao criados em JS")
print("=" * 74)
for k, v in d.items():
    print(f"  {k:20} {v}")
print(f"  {'erros de pagina':20} {len(erros)}")
for e in erros[:4]:
    print(f"      {e}")
print()

falhas = []
if d["botoesSemNome"]:
    falhas.append(f"{d['botoesSemNome']} botao(oes) sem nome: {d['amostraSemNome']}")
if d["imagensSemAlt"]:
    falhas.append(f"{d['imagensSemAlt']} imagem(ns) sem `alt`")
if d["falsosInterativos"]:
    falhas.append(f"{d['falsosInterativos']} `div`/`span` com `onclick` — nao alcancaveis por teclado")
if d["lang"] != "pt-BR":
    falhas.append(f"`lang` e {d['lang']!r} — esperado `pt-BR`")
if d["ariaLive"] < 5:
    falhas.append(f"{d['ariaLive']} regiao(oes) `aria-live` — esperado ao menos 5")
if d["landmarks"] < 4:
    falhas.append(f"{d['landmarks']} landmark(s) — esperado ao menos 4")

print("=" * 74)
if falhas:
    print(f">>> {len(falhas)} PROBLEMA(S):")
    for f in falhas:
        print(f"      - {f}")
    sys.exit(1)
print(">>> O DOM NAO TEM PROBLEMA DE ACESSIBILIDADE BASICA")
