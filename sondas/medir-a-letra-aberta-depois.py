"""A LETRA - o outro caminho: a LETRA demora, e a musica ja esta tocando.

POR QUE ESTA SONDA, E NAO A OUTRA
=============================================================================
A `medir-a-letra-acompanha.py` abriu a **vitrine** 12s depois do play, e a letra
**acompanhou** (*a linha ativa foi de 2 para 3, com o audio andando de 21s a 31s*).

**Mas o relato do operador tem outra leitura:**

    "se voce iniciar ELA depois da musica ter comecado, ela nao acompanha"

**"Ela" pode ser a LETRA, e nao a vitrine.** *E ai o cenario e outro: a musica ja
toca, e o painel de letra e aberto depois.*

O QUE MUDA NESSE CAMINHO
=============================================================================
No primeiro, a letra **chega junto com a vitrine** - *as duas sao pedidas na mesma
acao, e o app espera antes de desenhar.*

**Neste, a letra e pedida SOZINHA, com o audio ja em andamento.** *Se o codigo marca
a linha ativa apenas no momento em que a letra chega - e nao no `timeupdate`
seguinte - **a letra fica parada na primeira linha.***

O QUE ELA MEDE
=============================================================================
1. toca uma faixa;
2. espera **20s** - *bem depois do comeco*;
3. **so entao** abre o painel de letra (`#lyrics-toggle`);
4. e le a linha ativa duas vezes, com 10s entre elas.

**O numero que decide e o mesmo: o audio andou, e a linha mudou?**
"""

import os
import socket
import subprocess
import sys

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


JS_PAINEL = """() => {
  const caixa = document.querySelector('.lyrics-panel');
  const botao = document.getElementById('lyrics-toggle');
  return {
    temBotao: !!botao,
    painelExiste: !!caixa,
    painelAberto: caixa ? !caixa.hasAttribute('hidden') : null,
    botaoAria: botao ? botao.getAttribute('aria-expanded') : null,
  };
}"""

JS_LETRA = """() => {
  const caixa = document.querySelector('.lyrics-panel')
             || document.querySelector('.vitrine-letra')
             || document.querySelector('.lyrics-content');
  if (!caixa) return { erro: 'sem caixa de letra' };
  const linhas = [...caixa.querySelectorAll('.lyrics-line')];
  const ativas = linhas.filter(l => l.classList.contains('is-active'));
  const a = document.querySelector('audio');
  return {
    total: linhas.length,
    ativas: ativas.length,
    indiceAtivo: ativas.length ? linhas.indexOf(ativas[0]) : -1,
    textoAtivo: ativas.length ? ativas[0].textContent.trim().slice(0, 40) : null,
    currentTime: a ? Math.round(a.currentTime) : null,
    status: (caixa.querySelector('.lyrics-status')?.textContent || '').trim().slice(0, 46) || null,
  };
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  A LETRA - aberta DEPOIS, com a musica ja tocando")
    print("=" * 78)
    print()
    print("  *A outra sonda abriu a VITRINE no meio, e a letra acompanhou.*")
    print("  *Esta abre So a LETRA no meio - que e a outra leitura do relato.*")
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(exiting=False) if False else pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        p.goto(f"{base}/#/search/blinding%20lights", wait_until="load")
        p.wait_for_timeout(9000)

        p.evaluate("""() => { const b=[...document.querySelectorAll('.track-index')].filter(x=>x.offsetParent!==null); if(b[0]) b[0].click(); }""")
        visivel = False
        for _ in range(20):
            p.wait_for_timeout(1000)
            visivel = p.evaluate("""() => { const d=document.querySelector('.player-dock');
              return !!d && !d.hasAttribute('hidden') && d.getBoundingClientRect().height > 0; }""")
            if visivel:
                break
        print(f"  a faixa comecou: {visivel}")
        if not visivel:
            print("  ** sem audio, a medicao nao vale.")
            return 1

        print("  esperando 20s - a musica ja vai estar no meio...")
        p.wait_for_timeout(20000)
        t = p.evaluate("""() => { const a=document.querySelector('audio'); return a ? Math.round(a.currentTime) : null; }""")
        print(f"  o audio esta em {t}s")

        antes = p.evaluate(JS_PAINEL)
        print(f"  o painel de letra: botao={antes['temBotao']} aberto={antes['painelAberto']}")
        if not antes["temBotao"]:
            print("  ** nao ha botao de letra nesta tela.")
            return 2

        # **ABRIR A LETRA AGORA** - o cenario do relato
        p.evaluate("() => document.getElementById('lyrics-toggle')?.click()")
        print("  abri a letra")
        p.wait_for_timeout(9000)

        d1 = p.evaluate(JS_LETRA)
        print()
        print("  --- leitura 1 (logo depois de abrir) ---")
        for k, v in d1.items():
            print(f"    {k:14} {v}")
        print("  esperando 10s...")
        p.wait_for_timeout(10000)
        d2 = p.evaluate(JS_LETRA)
        print()
        print("  --- leitura 2 ---")
        for k, v in d2.items():
            print(f"    {k:14} {v}")
        print()

        print("=" * 78)
        if d1.get("erro") or d2.get("erro"):
            print(f">>> erro: {d1.get('erro') or d2.get('erro')}")
            return 2
        if d1["total"] == 0:
            print(">>> a letra nao tem linhas - o defeito e o de CHEGAR, nao o de acompanhar.")
            print(f"    status: {d1.get('status')!r}")
            return 2
        andou = (d2["currentTime"] or 0) - (d1["currentTime"] or 0)
        mudou = d1["indiceAtivo"] != d2["indiceAtivo"]
        print(f"  o audio andou ....... {andou}s  ({d1['currentTime']} -> {d2['currentTime']})")
        print(f"  a linha ativa ....... {d1['indiceAtivo']} -> {d2['indiceAtivo']}   "
              f"{'MUDOU' if mudou else 'NAO MUDOU'}")
        print(f"  o texto ativo ....... {d1['textoAtivo']!r} -> {d2['textoAtivo']!r}")
        print()
        if andou >= 8 and not mudou:
            print(">>> REPRODUZIDO: a letra NAO acompanha quando e aberta depois.")
            return 1
        if andou < 8:
            print(f">>> o audio nao andou o bastante ({andou}s).")
            return 2
        print(">>> a letra acompanhou tambem neste caminho.")
        print("    **E as duas medicoes juntas dizem: nestas faixas e nestes tempos, o")
        print("    mecanismo de sincronia funciona.** *O defeito do operador e")
        print("    intermitente - e sem reproduzir, eu nao afirmo a causa.*")
        print("=" * 78)
        return 0


if __name__ == "__main__":
    sys.exit(main())
