"""A ALTURA MINIMA DO MINI PLAYER - o numero que falta.

O QUE A MEDICAO ANTERIOR ACHOU
=============================================================================
Com uma faixa TOCANDO, em `420x130`:

    .player-dock           420x130 @0,0      <- preenche a janela
    .now-playing img        68x68  @18,-39   <- **y = -39: FORA, por cima**
    .player-copy          264x22  @96,-26    <- **y = -26**
    .transport            384x64  @18,45
    .transport-buttons    384x44  @18,45
    .timeline             384x14  @18,95
    .player-tools         384x44  @18,125

**O conteudo tem ~208px e a janela tem 130.** *O alinhamento central empurra o topo
para fora, e a capa e o titulo ficam com `y` negativo.*

> *O mini player esta bem desenhado, e a janela e MENOR que o desenho.*

O QUE ESTA SONDA MEDE
=============================================================================
**A altura que o conteudo PRECISA** - *medindo a altura natural das tres partes, sem
o `justify-items: center` esconder o problema.*

E ela responde: **em que altura o conteudo para de vazar?** *Subindo a janela em
passos e vendo em qual delas nenhum `y` fica negativo.*

USO
=============================================================================
    python sondas/medir-altura-do-mini-player.py [http://127.0.0.1:4173]
"""

import os
import socket
import subprocess
import sys
import time

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Largura fixa (o `min-width` do `body` e 420), e a altura variando.
ALTURAS = [130, 160, 180, 200, 220, 240, 280]


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


JS = """() => {
  const q = (s) => document.querySelector(s);
  const pecas = ['.now-playing', '.transport', '.player-tools'];
  const out = {};
  let minTop = Infinity, maxBottom = -Infinity;
  for (const p of pecas) {
    const el = q(p);
    if (!el) { out[p] = null; continue; }
    const r = el.getBoundingClientRect();
    out[p] = { h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) };
    minTop = Math.min(minTop, r.top);
    maxBottom = Math.max(maxBottom, r.bottom);
  }
  const dock = q('.player-dock');
  const dr = dock ? dock.getBoundingClientRect() : null;
  return {
    pecas: out,
    janela: { w: innerWidth, h: innerHeight },
    dock: dr ? { h: Math.round(dr.height) } : null,
    // **as duas perguntas**
    vazaPorCima: minTop < -1,
    vazaPorBaixo: dr ? maxBottom > dr.bottom + 1 : null,
    alturaNecessaria: Math.round(maxBottom - minTop),
    topoMaisAlto: Math.round(minTop),
  };
}"""


def main():
    from playwright.sync_api import sync_playwright

    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

    print("=" * 78)
    print("  A ALTURA DO MINI PLAYER - em que altura o conteudo para de vazar")
    print("=" * 78)
    print()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        p = ctx.new_page()
        p.goto(f"{base}/#/search/blinding%20lights", wait_until="load")
        p.wait_for_timeout(9000)

        # tocar, e ESPERAR o dock
        p.evaluate("""() => { const b=[...document.querySelectorAll('.track-index')].filter(x=>x.offsetParent!==null); if(b[0]) b[0].click(); }""")
        visivel = False
        for _ in range(20):
            p.wait_for_timeout(1000)
            visivel = p.evaluate("""() => { const d=document.querySelector('.player-dock');
              return !!d && !d.hasAttribute('hidden') && d.getBoundingClientRect().height > 0; }""")
            if visivel:
                break
        if not visivel:
            print("  o dock nao apareceu - sem musica, esta medicao nao vale.")
            ctx.close(); b.close()
            return 1

        p.evaluate("() => document.body.classList.add('is-mini-player')")
        p.wait_for_timeout(600)

        print(f"  {'altura':>7}  {'capa/titulo':>12}  {'transporte':>11}  {'ferramentas':>12}  "
              f"{'precisa':>8}  veredito")
        ultima_boa = None
        for h in ALTURAS:
            p.set_viewport_size({"width": 420, "height": h})
            p.wait_for_timeout(500)
            d = p.evaluate(JS)
            pz = d["pecas"]
            def f(k):
                v = pz.get(k)
                return f"{v['h']}px" if v else "-"
            if d["vazaPorCima"]:
                vd = f"VAZA por cima (top={d['topoMaisAlto']})"
            elif d["vazaPorBaixo"]:
                vd = "VAZA por baixo"
            else:
                vd = "OK"
                ultima_boa = h
            print(f"  {h:>5}px  {f('.now-playing'):>12}  {f('.transport'):>11}  "
                  f"{f('.player-tools'):>12}  {d['alturaNecessaria']:>6}px  {vd}")

        print()
        if ultima_boa:
            print(f"  >>> a MENOR altura em que o conteudo cabe: {ultima_boa}px")
            print(f"      *e e esse o `min-height` que a janela do mini player precisa.*")
        else:
            print("  >>> nem na maior altura testada o conteudo coube.")
            print("      *o conteudo e maior que 280px - meça a alturaNecessaria acima.*")
        ctx.close()
        b.close()
    print("=" * 78)
    return 0


if __name__ == "__main__":
    sys.exit(main())
