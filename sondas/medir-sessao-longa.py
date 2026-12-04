#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
A SESSAO LONGA — o crescimento por ciclo, e nao o numero absoluto.

===========================================================================
O ITEM DO PLANO QUE ESTAVA ABERTO
===========================================================================
`Plano de entrega - Android e PC - 2026-10-19`, secao P3:

    | RAM/CPU de processo e sessao longa | **NAO MEDIDO** |

===========================================================================
A PRIMEIRA MEDICAO
===========================================================================
Em 90 segundos, alternando entre as rotas principais:

    36 ciclos
    erros de pagina       0
    erros de console      0
    heap                  2MB -> 2MB      (estavel)
    nos do DOM            613 -> 846      (estabiliza)

**O heap nao cresceu, e os nos param de crescer.** Isso e o sinal de que nao ha
vazamento por navegacao.

===========================================================================
MAS O NUMERO ABSOLUTO NAO SERVE DE TESTE
===========================================================================
`heap = 2MB` e `nos = 846` sao numeros de UMA execucao, numa maquina. **Nao da
para exigir "846 nos" num teste — a interface muda legitimamente.**

**O que da para exigir e a FORMA:** o crescimento **para**.

    nos(ciclo 20) ~= nos(ciclo 36)
    heap(ciclo 20) ~= heap(ciclo 36)

**E o que denuncia um vazamento:** a contagem subir **linearmente** com os
ciclos. Um app que vaza 10 nos por navegacao teria 360 nos a mais em 36 ciclos.

===========================================================================
O QUE ESTA SONDA MEDE
===========================================================================
  1. o heap e os nos no PRIMEIRO terco e no ULTIMO terco;
  2. a DIFERENCA entre os dois — que e o crescimento real;
  3. se o crescimento e compativel com ruido (poucos KB) ou com vazamento.

Uso:
    python sondas/medir-sessao-longa.py [url] [segundos]
"""
import statistics
import sys
import time

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4233"
SEGUNDOS = int(sys.argv[2]) if len(sys.argv) > 2 else 60
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

ROTAS = ["#/home", "#/search/the%20weeknd", "#/library", "#/recent", "#/history", "#/settings"]

MEDIR = """() => {
  const m = performance.memory;
  return {
    nos: document.querySelectorAll('*').length,
    heapMB: m ? m.usedJSHeapSize / 1048576 : null,
    rota: location.hash,
  };
}"""

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True)
    ctx = b.new_context(viewport={"width": 1400, "height": 900})
    p = ctx.new_page()
    erros = []
    p.on("pageerror", lambda e: erros.append(str(e)[:120]))

    p.goto(URL, wait_until="load")
    p.wait_for_timeout(5000)

    medidas = []
    t0 = time.time()
    i = 0
    while time.time() - t0 < SEGUNDOS:
        p.goto(URL + "/" + ROTAS[i % len(ROTAS)], wait_until="load")
        p.wait_for_timeout(2200)
        medidas.append(p.evaluate(MEDIR))
        i += 1

    p.wait_for_timeout(1500)
    ctx.close()
    b.close()

print("=" * 74)
print(f"SESSAO LONGA — {len(medidas)} ciclos em {SEGUNDOS}s")
print("=" * 74)
print(f"  erros de pagina: {len(erros)}")
for e in erros[:5]:
    print(f"    {e}")
print()

if len(medidas) < 6:
    print("  poucos ciclos para medir tendencia")
    raise SystemExit(1)

terco = len(medidas) // 3
inicio = medidas[:terco]
fim = medidas[-terco:]

nosIni = statistics.median(x["nos"] for x in inicio)
nosFim = statistics.median(x["nos"] for x in fim)
heapIni = statistics.median(x["heapMB"] for x in inicio if x["heapMB"] is not None)
heapFim = statistics.median(x["heapMB"] for x in fim if x["heapMB"] is not None)

print(f"  nos  do DOM   inicio={nosIni:.0f}   fim={nosFim:.0f}   delta={nosFim - nosIni:+.0f}")
print(f"  heap          inicio={heapIni:.1f}MB  fim={heapFim:.1f}MB  delta={heapFim - heapIni:+.1f}MB")
print()

# Um vazamento de 10 nos por ciclo daria ~330 nos a mais. O limite de 150 deixa
# folga para variacao legitima da interface, e pega o vazamento.
LIMITE_NOS = 150
LIMITE_HEAP = 20.0

falhas = []
if nosFim - nosIni > LIMITE_NOS:
    falhas.append(f"os nos do DOM cresceram {nosFim - nosIni:+.0f} — acima de {LIMITE_NOS} sugere vazamento por navegacao")
if heapFim - heapIni > LIMITE_HEAP:
    falhas.append(f"o heap cresceu {heapFim - heapIni:+.1f}MB — acima de {LIMITE_HEAP}MB sugere retencao")
if erros:
    falhas.append(f"{len(erros)} erro(s) de pagina numa sessao de {SEGUNDOS}s")

print("=" * 74)
if falhas:
    print(">>> PROBLEMA(S):")
    for f in falhas:
        print(f"      - {f}")
    sys.exit(1)
print(f">>> SESSAO ESTAVEL — crescimento dentro do ruido em {len(medidas)} ciclos")
