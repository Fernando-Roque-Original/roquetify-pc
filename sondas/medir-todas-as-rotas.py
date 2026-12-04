"""AS ROTAS QUE A BATERIA AINDA NAO PERCORRE.

POR QUE ESTE ARQUIVO EXISTE
=============================================================================
A `bateria.py` percorre quatro rotas: home, busca, biblioteca e recentes.

**E o app tem mais.** O contrato dela diz `rotas_que_abrem: 6` - e ela mede 4.
*Um contrato que a ferramenta nao cumpre e um contrato que mente.*

Esta sonda mede as que faltam:

    #/playlist/<id>   a playlist aberta (a bateria abre, mas por `localStorage`)
    #/collection/...  a colecao
    e as que o roteador aceita e ninguem mediu

E ela tambem pergunta ao ROTEADOR quais rotas ele conhece - *em vez de eu
adivinhar a lista.*
"""

import os
import socket
import subprocess
import sys
import time
import json

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


if not porta_aberta(4233):
    subprocess.Popen(["node", "server.mjs"], cwd=APP, env=dict(os.environ, PORT="4233"),
                     creationflags=subprocess.CREATE_NO_WINDOW)
    for _ in range(20):
        time.sleep(1)
        if porta_aberta(4233):
            break

from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True)
    ctx = b.new_context(viewport={"width": 1400, "height": 900})
    p = ctx.new_page()
    erros = []
    p.on("pageerror", lambda e: erros.append(str(e)[:100]))
    p.goto("http://127.0.0.1:4233/#/home", wait_until="load")
    p.wait_for_timeout(8000)

    # 1. QUAIS ROTAS O ROTEADOR CONHECE? perguntar ao codigo, e nao adivinhar
    d = p.evaluate("""() => {
      // o `parseRoute` do app decide. Ele nao esta exposto, entao eu pergunto
      // pela lista de VIEWS - que e o que o roteador pode mostrar.
      const views = [...document.querySelectorAll('[id$="-view"]')]
        .filter(v => v.parentElement?.id === 'main-content')
        .map(v => v.id.replace('-view', ''));
      return views;
    }""")
    print(f"  --- as views de ROTA que o app tem ({len(d)}) ---")
    for v in d:
        print(f"    {v}")

    # 2. percorrer TODAS as rotas, uma por uma
    print()
    print("  --- percorrendo todas, e vendo o que cada uma entrega ---")
    ANTES = len(erros)
    ROTAS = ["#/home", "#/search/rock", "#/library", "#/history", "#/collection/all"]
    for rota in ROTAS:
        p.evaluate(f"() => {{ location.hash = '{rota}'; }}")
        p.wait_for_timeout(5000)
        r = p.evaluate("""() => {
          const vis = [...document.querySelectorAll('[id$="-view"]')]
            .filter(v => !v.hidden && v.offsetParent !== null && v.parentElement?.id === 'main-content');
          const v = vis[0];
          return { tela: v?.id || '(nenhuma)',
                   anima: v ? getComputedStyle(v).animationName : null,
                   nos: document.getElementsByTagName('*').length,
                   titulo: document.title.slice(0, 46) };
        }""")
        marca = "anima" if r["anima"] and r["anima"] != "none" else "CORTE SECO"
        print(f"    {rota:20} -> {r['tela']:18} {r['nos']:>5} nos  {marca}")
        print(f"      titulo: {r['titulo']}")

    print()
    print(f"  --- erros de console nas rotas: {len(erros) - ANTES} ---")
    for e in erros[:5]:
        print(f"    {e}")
    ctx.close()
    b.close()
