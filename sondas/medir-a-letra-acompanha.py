"""A LETRA ACOMPANHA O TEMPO? - o item 2, medido como o operador descreveu.

O QUE ELE RELATOU
=============================================================================
    "tanto da vitrine quanto da home, as vezes se voce iniciar ela depois da
     musica ter comecado ela nao acompanha a musica"

**A hipotese:** *a linha ativa so avanca se a letra carregar ANTES do play.*
*Se ela chega depois - porque a rede demorou, ou porque a vitrine abriu no meio da
musica - **a linha fica parada.***

E POR QUE A BATERIA NAO PEGA ISTO
=============================================================================
A `bateria.py` mede "**35 linhas de letra, 1 ativa**" - *e isso e verdade no instante
em que ela olha.* **O que ela NAO mede e se a linha ativa MUDA quando o tempo anda.**

> ***Contar a linha ativa nao e medir que ela acompanha.***

O QUE ESTA SONDA MEDE
=============================================================================
1. toca uma faixa com letra sincronizada;
2. **abre a vitrine NO MEIO da musica** - o cenario exato do relato;
3. e le **duas vezes**, com alguns segundos entre elas:

       qual linha esta ativa, e em que segundo ela esta?

**Se a linha nao mudar enquanto o tempo anda, o defeito esta reproduzido.**
"""

import os
import socket
import subprocess
import sys
import time

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


# ===========================================================================
# O QUE LER - a linha ativa, o tempo, e a letra
# ===========================================================================
JS_LETRA = """() => {
  const caixa = document.querySelector('.vitrine-letra')
             || document.querySelector('.lyrics-content')
             || document.querySelector('.lyrics-panel');
  if (!caixa) return { erro: 'sem caixa de letra' };
  const linhas = [...caixa.querySelectorAll('.lyrics-line')];
  const ativas = linhas.filter(l => l.classList.contains('is-active'));
  const tempo = document.querySelector('#player-current')?.textContent
             || document.querySelector('.vitrine-tempo')?.textContent || null;
  return {
    total: linhas.length,
    ativas: ativas.length,
    indiceAtivo: ativas.length ? linhas.indexOf(ativas[0]) : -1,
    textoAtivo: ativas.length ? ativas[0].textContent.trim().slice(0, 44) : null,
    // **o tempo do audio**, que e a referencia
    tempo,
    currentTime: (() => {
      const a = document.querySelector('audio');
      return a ? Math.round(a.currentTime) : null;
    })(),
    // e o status, que diz se a letra foi encontrada
    status: caixa.querySelector('.lyrics-status')?.textContent?.trim().slice(0, 40) || null,
  };
}"""

JS_ABRIR_VITRINE = """() => {
  const b = document.getElementById('vitrine-toggle');
  if (!b) return 'sem botao';
  if (!document.getElementById('vitrine')?.hidden) return 'ja aberta';
  b.click();
  return 'abri';
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  A LETRA ACOMPANHA O TEMPO? - o item 2, no cenario do relato")
    print("=" * 78)
    print()
    print("  *O relato: \"se voce iniciar ela depois da musica ter comecado, ela nao")
    print("   acompanha\". Entao a sonda abre a vitrine NO MEIO.*")
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        erros = []
        p.on("pageerror", lambda e: erros.append(str(e)[:110]))
        p.goto(f"{base}/#/search/blinding%20lights", wait_until="load")
        p.wait_for_timeout(9000)

        # 1. tocar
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
            print("  ** o audio nao resolveu: a medicao nao vale sem ela tocando.")
            return 1

        # 2. **ESPERAR A MUSICA ANDAR** - e so entao abrir a vitrine
        print("  esperando a musica andar 12s (para abrir a vitrine NO MEIO)...")
        p.wait_for_timeout(12000)
        antes = p.evaluate("""() => { const a=document.querySelector('audio'); return a ? Math.round(a.currentTime) : null; }""")
        print(f"  o audio esta em {antes}s")

        print(f"  abrindo a vitrine: {p.evaluate(JS_ABRIR_VITRINE)}")
        p.wait_for_timeout(9000)   # o tempo da letra chegar

        # 3. LER DUAS VEZES, com o tempo andando entre elas
        d1 = p.evaluate(JS_LETRA)
        print()
        print("  --- leitura 1 ---")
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

        # -----------------------------------------------------------------------
        # 4. O VEREDITO - e ele compara o TEMPO, nao so a linha
        # -----------------------------------------------------------------------
        print("=" * 78)
        if d1.get("erro") or d2.get("erro"):
            print(f">>> NAO CONSEGUI LER A LETRA: {d1.get('erro') or d2.get('erro')}")
            return 2
        if d1["total"] == 0:
            print(">>> A LETRA NAO TEM LINHAS. *O defeito aqui e outro - o da letra nao")
            print("    chegar. E a linha ativa nem existe para nao acompanhar.*")
            return 2

        andou = (d2["currentTime"] or 0) - (d1["currentTime"] or 0)
        mudou = d1["indiceAtivo"] != d2["indiceAtivo"]
        print(f"  o audio andou ....... {andou}s  ({d1['currentTime']} -> {d2['currentTime']})")
        print(f"  a linha ativa ....... {d1['indiceAtivo']} -> {d2['indiceAtivo']}   "
              f"{'MUDOU' if mudou else 'NAO MUDOU'}")
        print(f"  o texto ativo ....... {d1['textoAtivo']!r}")
        print(f"                     -> {d2['textoAtivo']!r}")
        print()

        if andou >= 8 and not mudou:
            print(">>> O DEFEITO ESTA REPRODUZIDO.")
            print("    **O audio andou, e a linha ativa ficou parada.**")
            print("    *E o cenario foi o do relato: a vitrine abriu NO MEIO.*")
            return 1
        if andou < 8:
            print(f">>> O AUDIO NAO ANDOU O BASTANTE ({andou}s). *Nao da para concluir.*")
            return 2
        print(">>> A LETRA ACOMPANHOU. *Neste cenario, o defeito nao aparece.*")
        print("    **E isto NAO prova que ele nao existe** - prova que ele nao aparece")
        print("    quando a vitrine abre 12s depois, nesta faixa.")
        print("=" * 78)
        return 0


if __name__ == "__main__":
    sys.exit(main())
