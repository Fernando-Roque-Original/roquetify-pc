#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
O APP COM A REDE CORTADA — o que continua, o que avisa, e o que retoma.

===========================================================================
MEDIDO em 20/10/2026
===========================================================================
Com uma faixa tocando e a rede cortada por 12 segundos:

    tocando ........ True      <- continuou
    pos ............ 12s -> 25s
    readyState ..... 4
    erro ........... None
    navigator.onLine False
    erros de pagina  0

**O audio continuou tocando**: o que ja estava em buffer nao depende da rede.

E o app avisou **uma vez**:

    "Sem conexao. A faixa atual retoma quando a rede voltar."

===========================================================================
E POR QUE NAO RETOMOU AO VOLTAR
===========================================================================
O handler de `online` tem uma guarda:

    if (!travadaPorRede) return;

**`travadaPorRede` separa DUAS causas de pausa:**

    a rede caiu, e a faixa parou   -> retomar
    o USUARIO pausou               -> NAO mexer

> *Uma pausa do usuario nao pode ser desfeita pela volta da rede.*

**No teste o audio nunca parou** (o buffer aguentou), entao `travadaPorRede`
continuou falso — e o handler **nao fez nada, corretamente.**

===========================================================================
O QUE ESTA SONDA MEDE
===========================================================================
  1. corta a rede com faixa tocando, e mede se o audio continua;
  2. registra os avisos que o app emite;
  3. confirma que o app NAO reinicia a faixa do zero ao voltar.

Uso:
    python sondas/medir-rede-cortada.py [url] [segundos]
"""
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4233"
SEGUNDOS = int(sys.argv[2]) if len(sys.argv) > 2 else 10
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

LER = """() => {
  const el = document.getElementById('audio-player');
  const s = document.getElementById('source-status');
  return {
    tocando: el ? !el.paused : null,
    pos: el ? Math.round(el.currentTime) : null,
    dur: el ? Math.round(el.duration) : null,
    readyState: el?.readyState ?? null,
    erro: el?.error?.code ?? null,
    online: navigator.onLine,
    aviso: (s?.textContent || '').trim().slice(0, 70),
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

    # Observar os avisos ANTES de cortar a rede.
    p.evaluate("""() => {
      window.__avisos = [];
      const t = document.getElementById('toast');
      if (t) new MutationObserver(() => {
        const txt = (t.textContent || '').trim();
        if (txt && window.__avisos[window.__avisos.length - 1] !== txt) window.__avisos.push(txt.slice(0, 80));
      }).observe(t, { childList: true, characterData: true, subtree: true });
    }""")

    p.evaluate("""() => {
      const b = [...document.querySelectorAll('.track-index')].filter(x => x.offsetParent !== null);
      if (b[0]) b[0].click();
    }""")
    p.wait_for_timeout(15000)

    antes = p.evaluate(LER)
    print("=" * 74)
    print("O APP COM A REDE CORTADA")
    print("=" * 74)
    print(f"  ANTES  tocando={antes['tocando']} pos={antes['pos']}s dur={antes['dur']}s")

    ctx.set_offline(True)
    p.wait_for_timeout(SEGUNDOS * 1000)
    offline = p.evaluate(LER)
    print(f"  OFFLINE({SEGUNDOS}s) tocando={offline['tocando']} pos={offline['pos']}s rs={offline['readyState']} online={offline['online']}")

    ctx.set_offline(False)
    p.wait_for_timeout(6000)
    voltou = p.evaluate(LER)
    avisos = p.evaluate("() => window.__avisos || []")
    print(f"  VOLTOU tocando={voltou['tocando']} pos={voltou['pos']}s online={voltou['online']}")
    print()

    ctx.close()
    b.close()

print(f"  avancou com a rede cortada .. {offline['pos'] - antes['pos']}s")
print(f"  avisos emitidos ............. {len(avisos)}")
for a in avisos:
    print(f"      {a}")

print()
print("=" * 74)
falhas = []
if offline["erro"] is not None:
    falhas.append(f"erro de audio com a rede cortada: {offline['erro']}")
if offline["pos"] <= antes["pos"]:
    falhas.append("o audio NAO continuou com a rede cortada")
if not avisos:
    falhas.append("o app nao avisou que a rede caiu")
if voltou["pos"] is not None and voltou["pos"] < antes["pos"]:
    falhas.append("a faixa reiniciou do zero ao voltar a rede")
if erros:
    falhas.append(f"{len(erros)} erro(s) de pagina")

if falhas:
    print(">>> PROBLEMA(S):")
    for f in falhas:
        print(f"      - {f}")
    sys.exit(1)

print(">>> A REDE CAIU E O AUDIO CONTINUOU — com aviso, sem erro, e sem reiniciar")
if voltou["pos"] is not None and voltou["pos"] < offline["pos"]:
    print(">>> (e ao voltar, a faixa continuou de onde estava — nao reiniciou)")
