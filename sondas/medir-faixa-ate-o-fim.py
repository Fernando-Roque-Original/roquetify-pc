#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
A FAIXA TOCA ATE O FIM — e avanca SOZINHA (ADR-003).

===========================================================================
O QUE ESTA SONDA PROVA
===========================================================================
`ADR-003`: *"a faixa deve tocar COMPLETA"*.

**Completude tem uma consequencia:** ao terminar, o app tem de **avancar
sozinho** — senao a musica acaba em silencio, e o usuario acha que travou.

**E "avancar" tem duas causas possiveis:** o usuario clicou, ou a faixa acabou.

> *Uma sonda que so olha "a faixa mudou" nao distingue as duas.*

===========================================================================
A ASSINATURA: 1 CLIQUE, 2 FAIXAS
===========================================================================
Esta sonda:

  1. instala um **contador de cliques** na pagina, em fase de captura;
  2. instala um `MutationObserver` no titulo do jogador;
  3. clica em **UMA** faixa;
  4. pula para perto do fim;
  5. espera.

**Se ao final houver 1 clique e 2 faixas, o avanco foi AUTOMATICO.**

MEDIDO em 20/10/2026:

    cliques na pagina (total): 1
    id inicial:   deezer:2203579527
    id final:     deezer:908604612     <- a segunda
    pos final:    8s   dur: 202s       <- comecou do inicio

===========================================================================
E POR QUE NAO COMPARAR `currentTime` COM `duration`
===========================================================================
**O valor e float.** O navegador pode parar em `duration - 0.001`, e uma
comparacao de igualdade nunca dispara. **O evento `ended` existe para isso** —
e esta sonda pula para `duration - 12` justamente para nao depender do ultimo
milissegundo.

Uso:
    python sondas/medir-faixa-ate-o-fim.py [url] [segundos-perto-do-fim]
"""
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4233"
ANTES_DO_FIM = int(sys.argv[2]) if len(sys.argv) > 2 else 12
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

INSTALAR = """() => {
  window.__trocas = [];
  window.__cliques = 0;
  document.addEventListener('click', () => { window.__cliques += 1; }, true);
  const alvo = document.getElementById('player-title');
  if (alvo) {
    new MutationObserver(() => {
      const s = JSON.parse(localStorage.getItem('roquetify:playback-session') || '{}');
      window.__trocas.push({
        titulo: (alvo.textContent || '').slice(0, 26),
        id: (s.currentTrack || {}).id ?? null,
      });
    }).observe(alvo, { childList: true, characterData: true, subtree: true });
  }
  return Boolean(alvo);
}"""

ESTADO = """() => {
  const el = document.getElementById('audio-player');
  const s = JSON.parse(localStorage.getItem('roquetify:playback-session') || '{}');
  return {
    id: (s.currentTrack || {}).id ?? null,
    trocas: window.__trocas || [],
    cliques: window.__cliques || 0,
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

    ok = p.evaluate(INSTALAR)
    if not ok:
        print("  o titulo do jogador nao existe — a sonda nao pode observar a troca")
        raise SystemExit(1)

    # UM clique, e so um.
    p.evaluate("""() => {
      const b = [...document.querySelectorAll('.track-index')].filter(x => x.offsetParent !== null);
      if (b[0]) b[0].click();
    }""")
    p.wait_for_timeout(13000)

    antes = p.evaluate(ESTADO)
    print("=" * 74)
    print("A FAIXA TOCA ATE O FIM — e avanca sozinha")
    print("=" * 74)
    print(f"  id inicial ......... {antes['id']}")
    print(f"  cliques ate agora .. {antes['cliques']}")
    print(f"  dur ................ {antes['dur']}s")
    print()

    pulou = p.evaluate("""(antesDoFim) => {
      const el = document.getElementById('audio-player');
      if (!el || !el.duration || !isFinite(el.duration)) return null;
      el.currentTime = Math.max(0, el.duration - antesDoFim);
      return { dur: Math.round(el.duration), pulouPara: Math.round(el.currentTime) };
    }""", ANTES_DO_FIM)

    if pulou is None:
        print("  a faixa nao tem duracao — nao da para pular para o fim")
        raise SystemExit(1)

    print(f"  pulei para ......... {pulou['pulouPara']}s (de {pulou['dur']}s)")
    print(f"  esperando {ANTES_DO_FIM + 8}s pelo fim...")

    p.wait_for_timeout((ANTES_DO_FIM + 8) * 1000)
    depois = p.evaluate(ESTADO)

    ctx.close()
    b.close()

print()
print(f"  id final ........... {depois['id']}")
print(f"  cliques na pagina .. {depois['cliques']}")
print(f"  tocando ............ {depois['tocando']}   pos={depois['pos']}s  dur={depois['dur']}s  rs={depois['readyState']}")
print(f"  trocas observadas .. {len(depois['trocas'])}")
for t in depois["trocas"]:
    print(f"      {t['titulo']}  id={t['id']}")

print()
print("=" * 74)
falhas = []
mudou = depois["id"] and depois["id"] != antes["id"]
if not mudou:
    falhas.append(f"a faixa NAO mudou ao terminar (id continua {depois['id']}) — a musica acabaria em silencio")
if depois["cliques"] > 1:
    falhas.append(f"houve {depois['cliques']} cliques — o avanco NAO foi automatico, foi manual")
if depois["erroDeAudio"] is not None:
    falhas.append(f"erro de audio {depois['erroDeAudio']} na faixa seguinte")
if depois["readyState"] is not None and depois["readyState"] < 2:
    falhas.append("a faixa seguinte nao chegou a ter dados")
if erros:
    falhas.append(f"{len(erros)} erro(s) de pagina")

if falhas:
    print(">>> PROBLEMA(S):")
    for f in falhas:
        print(f"      - {f}")
    sys.exit(1)

print(f">>> AVANCO AUTOMATICO — {antes['id']} -> {depois['id']} com {depois['cliques']} clique(s)")
print(">>> (a faixa tocou ate o fim, e a proxima comecou sozinha)")
