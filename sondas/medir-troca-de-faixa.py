#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
A TROCA DE FAIXA — medida pelo campo que DISTINGUE.

===========================================================================
O ERRO QUE ORIGINOU ESTA SONDA
===========================================================================
Cliquei em tres linhas da busca e vi o titulo sempre **"Blinding Lights"**.
**Concluí que o titulo nao atualizava.**

**Errado, e medido:** as tres linhas **se chamam "Blinding Lights"** — sao
resultados diferentes da mesma busca, com duracoes diferentes (229, 202, 147 s).

> *Tres linhas com o mesmo nome nao sao a mesma linha — e eu tratei nomes iguais
> como prova de que nada mudou.*

**A familia de erro e nova:** nao era o texto errado, nem a janela errada — era
**a coluna errada.** Medi a mudanca por um campo que **nao distingue as
amostras.**

===========================================================================
O QUE ESTA SONDA MEDE
===========================================================================
Para cada clique:

  - o **id** da faixa (o campo que distingue);
  - a **duracao**, que vem do resolvedor e e um segundo sinal independente;
  - o titulo, **so para relatar** — e nunca para decidir.

**E ela AVISA quando os titulos das amostras sao iguais** — porque nesse caso o
titulo nao prova nada, e reportar "nao mudou" seria um falso positivo.

Uso:
    python sondas/medir-troca-de-faixa.py [url] [quantas]
"""
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4233"
QUANTAS = int(sys.argv[2]) if len(sys.argv) > 2 else 3
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

LER = """() => {
  const el = document.getElementById('audio-player');
  const s = JSON.parse(localStorage.getItem('roquetify:playback-session') || '{}');
  return {
    id: s.currentTrack?.id ?? null,
    nome: s.currentTrack?.name ?? null,
    naTela: (document.getElementById('player-title')?.textContent || '').trim(),
    tocando: el ? !el.paused : null,
    pos: el ? Math.round(el.currentTime) : null,
    dur: el ? Math.round(el.duration) : null,
    readyState: el?.readyState ?? null,
    erroDeAudio: el?.error?.code ?? null,
  };
}"""

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True)
    ctx = b.new_context(viewport={"width": 1400, "height": 900})
    p = ctx.new_page()
    erros = []
    p.on("pageerror", lambda e: erros.append(str(e)[:140]))

    p.goto(URL + "/#/search/blinding%20lights", wait_until="load")
    p.wait_for_timeout(9000)

    amostras = []
    for i in range(QUANTAS):
        clicou = p.evaluate("""(idx) => {
          const botoes = [...document.querySelectorAll('.track-index')].filter(b => b.offsetParent !== null);
          if (!botoes[idx]) return null;
          const linha = botoes[idx].closest('.track-row');
          const nome = (linha?.querySelector('.track-name, strong')?.textContent || '').trim();
          const id = linha?.dataset?.itemId || null;
          botoes[idx].click();
          return { nome, id };
        }""", i)

        if clicou is None:
            print(f"  {i+1}. nao ha a {i+1}a faixa na lista")
            break

        p.wait_for_timeout(14000)
        e = p.evaluate(LER)
        amostras.append({**e, "clicouEm": clicou})

    ctx.close()
    b.close()

print("=" * 74)
print(f"A TROCA DE FAIXA — {len(amostras)} clique(s)")
print("=" * 74)

for i, a in enumerate(amostras, 1):
    print(f"\n  {i}. cliquei em '{a['clicouEm']['nome'][:30]}'")
    print(f"     id da sessao ....... {a['id']}")
    print(f"     nome na tela ....... {a['naTela'][:30]}")
    print(f"     tocando ............ {a['tocando']}   pos={a['pos']}s  dur={a['dur']}s  rs={a['readyState']}")
    print(f"     erro de audio ...... {a['erroDeAudio']}")

if not amostras:
    print("\n  nenhuma amostra — a sonda nao mediu nada")
    sys.exit(1)

# ---------------------------------------------------------------------------
# Os titulos DISTINGUEM as amostras? Se nao, o titulo nao prova nada.
# ---------------------------------------------------------------------------
titulos = [a["naTela"] for a in amostras]
titulosIguais = len(set(titulos)) == 1 and len(titulos) > 1

if titulosIguais:
    print()
    print("  !!! ATENCAO: os titulos das amostras sao IGUAIS")
    print(f"      ({titulos[0][:40]!r})")
    print("      **Nesse caso o titulo NAO distingue as faixas** — numa busca, varias")
    print("      linhas tem o mesmo nome. Reportar 'nao mudou' aqui seria falso positivo.")
    print("      O que decide e o **id**.")

# ---------------------------------------------------------------------------
# O veredito: o id muda?
# ---------------------------------------------------------------------------
ids = [a["id"] for a in amostras]
idsDistintos = len(set(i for i in ids if i)) == len([i for i in ids if i])

print()
print("=" * 74)
falhas = []
if any(a["erroDeAudio"] is not None for a in amostras):
    falhas.append("houve erro de audio em alguma faixa")
if any(a["readyState"] is not None and a["readyState"] < 2 for a in amostras):
    falhas.append("alguma faixa nao chegou a ter dados (readyState < 2)")
if erros:
    falhas.append(f"{len(erros)} erro(s) de pagina")
if not idsDistintos:
    falhas.append(f"o id NAO mudou entre as faixas: {ids}")

if falhas:
    print(">>> PROBLEMA(S):")
    for f in falhas:
        print(f"      - {f}")
    sys.exit(1)

print(f">>> A TROCA FUNCIONA — {len(set(ids))} id(s) distinto(s) em {len(amostras)} clique(s)")
if titulosIguais:
    print(">>> (e o titulo era igual nas amostras: quem provou foi o id)")
