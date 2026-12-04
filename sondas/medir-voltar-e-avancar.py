#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
O BOTAO VOLTAR NAO PODE TIRAR O USUARIO DO APP.

===========================================================================
O DEFEITO, MEDIDO
===========================================================================
O app tem dois botoes no topo: **voltar** e **avancar** — e eles chamavam
`history.back()` e `history.forward()` direto.

MEDIDO, antes da correcao:

    antes:  hash = "#/home"        history.length = 2
    depois: hash = ""              <- o app SUMIU

**`history.back()` no PRIMEIRO estado da sessao volta para a pagina anterior
do NAVEGADOR** — que pode ser outro site, ou vazio.

> *O botao que devia voltar uma tela voltava o usuario para fora.*

===========================================================================
E AS TRES CONTAGENS ERRADAS, ATE ACERTAR
===========================================================================
**1. Contar so `hashchange`.** O estado inicial nao dispara evento — a conta
comeca errada, e a terceira volta sai do app.

**2. Contar o `hashchange` do proprio botao.** `history.back()` **dispara
`hashchange`** — e o listener incrementa. **O contador nunca chega a zero:**

    navegar 2x   -> telasAtras = 2
    VOLTAR 1     -> +1 (evento) e -1 (botao) = 2
    VOLTAR 2     -> +1 e -1 = 2
    VOLTAR 3     -> **2, e o guard nao dispara**

**3. Guardar a profundidade no `history.state` durante o `hashchange`.**

    apos ir para #/library     profundidade=1
    apos ir para #/history     profundidade=1    <- NAO subiu
    depois de voltar 1         profundidade=2    <- SUBIU ao voltar

**O `hashchange` chega DEPOIS de o navegador mudar de entrada** — e o
`replaceState` grava na entrada nova a profundidade da anterior.

> *Quando o evento chega, o mundo ja mudou. Quem conta por evento conta o
> passado no lugar errado.*

===========================================================================
A SOLUCAO: UM CONTADOR DO APP, COM A ORIGEM MARCADA
===========================================================================
O botao **avisa antes de pedir o `back()`**. Assim o listener sabe se a
mudanca veio do usuario ou do proprio botao.

===========================================================================
O QUE ESTA SONDA MEDE
===========================================================================
  1. voltar uma tela funciona;
  2. **voltar alem da primeira NAO sai do app** — e avisa;
  3. avancar sem frente tambem nao sai.

Uso:
    python sondas/medir-voltar-e-avancar.py [url]
"""
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4233"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True)
    ctx = b.new_context(viewport={"width": 1400, "height": 900})
    p = ctx.new_page()
    p.goto(URL + "/#/home", wait_until="load")
    p.wait_for_timeout(7000)

    print("=" * 74)
    print("VOLTAR E AVANCAR — com o limite da primeira tela")
    print("=" * 74)

    trilha = []

    def estado(rotulo):
        existe = p.evaluate("() => Boolean(document.getElementById('history-back'))")
        if not existe:
            trilha.append((rotulo, "SAIU DO APP", None))
            print(f"  {rotulo:22} >>> SAIU DO APP")
            return None
        d = p.evaluate("""() => {
          const t = document.getElementById('toast');
          return {
            hash: location.hash,
            app: Boolean(document.getElementById('main-content')),
            aviso: (t?.textContent || '').trim().slice(0, 48),
          };
        }""")
        trilha.append((rotulo, d["hash"], d["aviso"]))
        print(f"  {rotulo:22} hash={d['hash'] or '(vazio)':18} app={d['app']}  {d['aviso']}")
        return d

    estado("entrada")

    # navegar DENTRO do app, por links reais
    for href in ["#/library", "#/history"]:
        ok = p.evaluate("""(h) => {
          const a = [...document.querySelectorAll('a')].find(x => x.getAttribute('href') === h);
          if (a) { a.click(); return true; }
          return false;
        }""", href)
        p.wait_for_timeout(2200)
        if ok:
            estado(f"apos ir para {href}")

    print()
    # VOLTAR mais vezes do que ha telas
    for i in range(4):
        if not p.evaluate("() => Boolean(document.getElementById('history-back'))"):
            print(f"  VOLTAR {i+1}               >>> SAIU DO APP")
            trilha.append((f"VOLTAR {i+1}", "SAIU DO APP", None))
            break
        p.evaluate("() => document.getElementById('history-back').click()")
        p.wait_for_timeout(2200)
        estado(f"VOLTAR {i+1}")

    print()
    # AVANCAR mais vezes do que ha frente
    for i in range(3):
        if not p.evaluate("() => Boolean(document.getElementById('history-forward'))"):
            print(f"  AVANCAR {i+1}              >>> SAIU DO APP")
            trilha.append((f"AVANCAR {i+1}", "SAIU DO APP", None))
            break
        p.evaluate("() => document.getElementById('history-forward').click()")
        p.wait_for_timeout(2200)
        estado(f"AVANCAR {i+1}")

    ctx.close()
    b.close()

print()
print("=" * 74)
saiu = [r for r, h, _ in trilha if h == "SAIU DO APP"]
avisou = [a for _, _, a in trilha if a]

if saiu:
    print(">>> PROBLEMA(S):")
    for r in saiu:
        print(f"      - em `{r}` o app SAIU — o botao levou o usuario para fora")
    raise SystemExit(1)

print(">>> O APP NAO SAI: voltar e avancar respeitam o limite da sessao")
if avisou:
    print(f">>> (e avisou {len(avisou)}x em vez de silenciar)")
