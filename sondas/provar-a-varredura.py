"""PROVA A VARREDURA: ela acha um orfao de verdade?

POR QUE ESTE ARQUIVO EXISTE
=============================================================================
Uma varredura que so sabe dizer "zero" pode estar cega.

*Foi o mesmo teste que eu fiz na sonda do processo, quando ela respondeu contra
uma porta morta: uma sonda que so diz "sim" nao e uma sonda, e um carimbo.*

COMO ELA PROVA
=============================================================================
Ela injeta uma folha de estilo com dois seletores que ela SABE que nao existem,
e dois que ela SABE que existem - e confere que a varredura separa os dois.

    `.nao-existe-de-jeito-nenhum`   -> tem de APARECER
    `.outro-que-nao-existe`         -> tem de APARECER
    `#vitrine-toggle` (existe)      -> NAO pode aparecer
    `.track-row` (existe na busca)  -> NAO pode aparecer

**Se ela achar os dois primeiros e nenhum dos dois ultimos, ela enxerga.**

E ELA TAMBEM CONFERE AS FOLHAS
=============================================================================
**So um numero negativo nao basta:** *se a varredura nao estivesse lendo folha
nenhuma, ela tambem diria `0`.* **Entao a prova confere que a folha injetada
ENTROU na contagem de folhas e de regras.**

    antes:  2 folhas
    depois: 3 folhas, e a terceira tem 2 regras      <- ela LE

> *Zero orfaos numa varredura que leu 3 folhas e um resultado. Zero orfaos numa
> varredura que leu 0 folhas e uma sonda quebrada - e a diferenca esta no numero
> que quase ninguem confere.*
"""

import os
import io
import socket
import subprocess
import sys
import time

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# O mesmo JS da varredura, lido do arquivo de verdade - e nao copiado.
# **A leitura e por POSICAO:** o JS termina na PRIMEIRA aspa tripla depois do
# inicio, e nao numa sequencia com `\n` antes - *que foi o que eu supus na
# primeira versao deste arquivo, e nao existe.*
fonte = io.open(os.path.join(APP, "sondas", "varrer-seletores-orfaos.py"), encoding="utf-8").read()
inicio = fonte.index('JS_ORFAOS = """') + len('JS_ORFAOS = """')
fim = fonte.index('"""', inicio)
JS_ORFAOS = fonte[inicio:fim]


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
    p.goto("http://127.0.0.1:4233/#/search/blinding%20lights", wait_until="load")
    p.wait_for_timeout(9000)

    antes = p.evaluate("() => document.styleSheets.length")

    # A INJECAO - por `insertRule`, que nao depende de escapar texto dentro de
    # uma string JavaScript.
    p.evaluate("""() => {
      const st = document.createElement('style');
      st.id = 'folha-da-prova';
      document.head.append(st);
      const folha = st.sheet;
      for (const r of ['.nao-existe-de-jeito-nenhum { color: rgb(1, 2, 3); }',
                       '.outro-que-nao-existe { color: rgb(4, 5, 6); }',
                       '#vitrine-toggle { color: rgb(7, 8, 9); }',
                       '.track-row { color: rgb(10, 11, 12); }'])
        folha.insertRule(r, folha.cssRules.length);
    }""")
    p.wait_for_timeout(500)
    depois = p.evaluate("() => document.styleSheets.length")

    d = p.evaluate(JS_ORFAOS)
    orfaos = d["orfaos"] if isinstance(d, dict) else d
    bases = {o["base"] for o in orfaos}

    print("  --- 1. a varredura LE as folhas? ---")
    print(f"    folhas antes da injecao ... {antes}")
    print(f"    folhas depois ............. {depois}")
    leu = depois > antes and d.get("folhas", 0) >= depois
    print(f"    a varredura contou ........ {d.get('folhas')}   {'OK' if leu else '<<< NAO LEU'}")

    print()
    print("  --- 2. ela separa o que existe do que nao existe? ---")
    casos = [
        (".nao-existe-de-jeito-nenhum", True, "injetado: NAO existe"),
        (".outro-que-nao-existe", True, "injetado: NAO existe"),
        ("#vitrine-toggle", False, "existe de verdade"),
        (".track-row", False, "existe nesta tela"),
    ]
    ok = True
    for sel, devia, nota in casos:
        apareceu = sel in bases
        certo = apareceu == devia
        ok = ok and certo
        print(f"    {sel:34} {nota:24} apareceu={str(apareceu):5} {'OK' if certo else '<<< ERROU'}")

    print()
    print(f"  os orfaos que ela achou: {sorted(bases)}")
    if d.get("ilegiveis"):
        print(f"  folhas ilegiveis: {d['ilegiveis']}")
    print()
    if ok and leu:
        print(">>> A VARREDURA ENXERGA: ela le as folhas E separa o que nao existe")
    elif not leu:
        print(">>> A VARREDURA NAO ESTA LENDO AS FOLHAS - os zeros dela nao valem")
    else:
        print(">>> A VARREDURA ESTA CEGA na separacao - os zeros dela nao valem")
    ctx.close()
    b.close()
