#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
O SKIP-LINK — ele move o FOCO, e nao so a rolagem?

===========================================================================
O DEFEITO QUE ESTA SONDA ENCONTROU
===========================================================================
O *"Pular para o conteudo"* aponta para `#results`. O navegador focaliza o
alvo — e **o foco se perde 16 ms depois**:

    t=8111  focusin  -> results
    t=8127  focusout -> de results, para null
    ativo: BODY

**A causa:** `window.addEventListener("hashchange", runRoute)` — `#results`
dispara `hashchange`, `parseRoute()` nao reconhece `results` como rota, cai no
padrao, **a tela e re-renderizada**, e o foco vai junto.

> *O link de acessibilidade era interpretado como navegacao de rota.*

===========================================================================
E A PROVA DE QUE ERA DO APP, E NAO DO NAVEGADOR
===========================================================================
Numa **pagina minima**, sem o app, o mesmo padrao FUNCIONA:

    log: [in A] -> [out A] -> [in alvo]      ativo: "alvo"

**O navegador faz o certo.**

===========================================================================
O QUE ESTA SONDA MEDE
===========================================================================
  1. o alvo existe e e focalizavel?
  2. o link move o foco para o alvo?
  3. **o foco PERMANECE**, ou algo o tira?

**A terceira e a que importa** — e a que a medicao de rolagem nao ve.

Uso:
    python sondas/medir-skip-link.py [url]
"""
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4233"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True)
    ctx = b.new_context(viewport={"width": 1400, "height": 900})
    p = ctx.new_page()
    p.goto(URL + "/#/search/blinding%20lights", wait_until="load")
    p.wait_for_timeout(8000)

    # -----------------------------------------------------------------------
    # 1. O alvo
    # -----------------------------------------------------------------------
    d = p.evaluate("""() => {
      const a = document.querySelector('.skip-link');
      if (!a) return { erro: 'sem skip-link' };
      const id = (a.getAttribute('href') || '').replace('#', '');
      const alvo = document.getElementById(id);
      return {
        link: a.textContent.trim(),
        href: a.getAttribute('href'),
        alvoExiste: Boolean(alvo),
        alvoTemTabindex: alvo ? alvo.getAttribute('tabindex') : null,
      };
    }""")

    print("=" * 74)
    print("O SKIP-LINK")
    print("=" * 74)
    if d.get("erro"):
        print(f"  {d['erro']}")
        raise SystemExit(1)

    print(f"  link ................. \"{d['link']}\"  ->  {d['href']}")
    print(f"  alvo existe .......... {d['alvoExiste']}")
    print(f"  alvo tabindex ........ {d['alvoTemTabindex']}")

    # -----------------------------------------------------------------------
    # 2. O rastro do foco
    # -----------------------------------------------------------------------
    p.evaluate("""() => {
      window.__rastro = [];
      document.addEventListener('focusin', (e) =>
        window.__rastro.push(['in', e.target?.id || e.target?.tagName]), true);
      document.addEventListener('focusout', (e) =>
        window.__rastro.push(['out', e.target?.id || e.target?.tagName]), true);
    }""")

    p.evaluate("() => document.querySelector('.skip-link').focus()")
    p.wait_for_timeout(400)
    p.keyboard.press("Enter")
    p.wait_for_timeout(1500)

    r = p.evaluate("""() => ({
      rastro: window.__rastro,
      ativo: document.activeElement?.id || document.activeElement?.tagName,
      hash: location.hash,
    })""")

    ctx.close()
    b.close()

print(f"  hash depois .......... {r['hash']}")
print(f"  foco ativo ........... {r['ativo']}")
print()
print("  --- rastro do foco ---")
for tipo, alvo in r["rastro"]:
    print(f"    {tipo:4} {alvo}")

print()
print("=" * 74)

alvo = d["href"].replace("#", "")
falhas = []
if not d["alvoExiste"]:
    falhas.append(f"o alvo `{d['href']}` nao existe")
if r["ativo"] != alvo:
    falhas.append(f"o foco ficou em `{r['ativo']}`, e nao em `{alvo}` — o skip-link rola mas nao leva o foco")
# ===========================================================================
# SAIR DO *LINK* E O ESPERADO; SAIR DO *ALVO* E O DEFEITO
# ===========================================================================
# A primeira versao acusava **qualquer** `focusout`. E o rastro correto e:
#
#     in   A           o link recebe o foco
#     out  A           o foco SAI do link   <- esperado
#     in   results     e ENTRA no alvo
#
# **Sair do link e o que deve acontecer.** O defeito e o foco sair do ALVO
# depois de ter entrado nele.
#
# > *Um criterio que proibe o comportamento esperado junto com o defeito acusa
# > o caso certo.*
alvo_do_link = d["href"].replace("#", "")
entrouNoAlvo = any(t == "in" and a == alvo_do_link for t, a in r["rastro"])
saiuDoAlvo = False
entrou = False
for tipo, a in r["rastro"]:
    if tipo == "in" and a == alvo_do_link:
        entrou = True
    elif entrou and tipo == "out" and a == alvo_do_link:
        saiuDoAlvo = True

if saiuDoAlvo:
    falhas.append(f"o foco ENTROU em `{alvo_do_link}` e depois SAIU — algo re-renderizou a tela")
if not entrouNoAlvo:
    falhas.append(f"o foco nunca chegou em `{alvo_do_link}`")

if falhas:
    print(">>> PROBLEMA(S):")
    for f in falhas:
        print(f"      - {f}")
    raise SystemExit(1)

print(f">>> O SKIP-LINK LEVA O FOCO PARA `#{alvo}`, E ELE PERMANECE")
