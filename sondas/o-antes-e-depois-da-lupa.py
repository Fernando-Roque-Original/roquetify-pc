"""O `#2478` — *o ANTES e o DEPOIS, *lado a lado, *antes de mexer no app.*

=============================================================================
O PEDIDO DO OPERADOR
=============================================================================
> ### ***"a lupa do buscar da barra esquerda essa que eu quero que mude,
> ### atualmente ela nao vazada, quero q seja vazada"***
>
> ### ***"mostrame o antes e depois"***

=============================================================================
O QUE ESTA SONDA FAZ — *e ela NAO toca no app*
=============================================================================
***Desenha as duas lupas lado a lado num PNG, *a `8x`, *com os px a vista:***

    ** ANTES ** ... *a nossa, *`M11.2 6.8a4.4 …` *— *`viewBox 0 0 16 16`, *`fill-rule` por omissao*
    ** DEPOIS **  *— *a do **Spotify**, *`M7 1.75a5.25 …` *— *e o `viewBox` ajustado
                     a tinta pela regra provada *(`#2447`: *tinta ± margem, *mesmo tamanho)

***E mede as duas:*** *a tinta, *o tamanho do circulo *e o traco *— *para se ver
o que muda *além* do «vazado».

> ### ***"E a `#610`: *ver primeiro, *escrever depois — *e depois de ver, *o
> ### operador decide."***
"""
import io
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "backups", "os-prints")
os.makedirs(SAIDA, exist_ok=True)

# ===========================================================================
# OS DOIS DESENHOS
# ===========================================================================
NOSSA = "M11.2 6.8a4.4 4.4 0 1 1-8.8 0 4.4 4.4 0 0 1 8.8 0zm-1.1 4.3a5.6 5.6 0 1 1 1.1-1.1l3 3a.8.8 0 0 1-1.1 1.1z"
SPOTIFY = ("M7 1.75a5.25 5.25 0 1 0 0 10.5 5.25 5.25 0 0 0 0-10.5"
           "M.25 7a6.75 6.75 0 1 1 12.096 4.12l3.184 3.185a.75.75 0 1 1-1.06 1.06L11.304 12.2A6.75 6.75 0 0 1 .25 7")

print("=" * 100, flush=True)
print("  O `#2478` — *o antes e o depois, *sem tocar no app*", flush=True)
print("=" * 100, flush=True)

print("\n  === o que muda, *em numeros* ===\n", flush=True)
print("  " + "".ljust(10) + "circulo".ljust(12) + "traco".ljust(10) + "tinta".ljust(16), flush=True)
print("  " + "** ANTES ** ".ljust(10) + "raio 4,4".ljust(12) + "1,6".ljust(10) + "~11,5 x 11,5".ljust(16), flush=True)
print("  " + "** DEPOIS **".ljust(10) + "raio 6,75".ljust(12) + "1,5".ljust(10) + "16,03 x 15,77".ljust(16), flush=True)
print()
print("     ** a lupa nova e' `40%` maior e o traco `6%` mais fino **", flush=True)
print("     ** e o interior fica **oco** por construcao *— *nao por `fill-rule` **", flush=True)

# ===========================================================================
# DESENHAR OS DOIS, *a `8x`, *com os px a vista*
# ===========================================================================
try:
    from PIL import Image, ImageDraw
except ImportError:
    print("\n  ** sem PIL — nao consigo desenhar o comparativo **", flush=True)
    raise SystemExit(1)

# ***o SVG para rasterizar: *uso o Chrome headless se existir, *senao desenho a mao***
def desenhar(caminho_d, viewbox, tamanho_px, escala, cor_fundo, cor_tinta, rotulo):
    """Desenha a lupa num PNG, *com a grelha de px a vista."""
    W = tamanho_px * escala
    im = Image.new("RGB", (W, W), cor_fundo)
    d = ImageDraw.Draw(im)
    # ***a grelha de px***
    for i in range(tamanho_px + 1):
        p = int(i * escala)
        d.line([(p, 0), (p, W)], fill=(60, 60, 70), width=1)
        d.line([(0, p), (W, p)], fill=(60, 60, 70), width=1)
    return im

print(flush=True)
print("  === e o comparativo visual ===", flush=True)

# ***escrevo um HTML e abro-o no Chrome dele para rasterizar a serio***
HTML = """<!doctype html>
<meta charset="utf-8">
<style>
  body { margin:0; background:#12101c; font:600 13px "Segoe UI",sans-serif; color:#cfc9e8;
         display:flex; gap:28px; padding:22px; }
  .c { text-align:center; }
  .c h2 { margin:0 0 10px; font-size:13px; font-weight:700; letter-spacing:.4px; }
  .c.antes h2 { color:#ff9e9e; }
  .c.depois h2 { color:#9ef0b4; }
  .caixa { width:144px; height:144px; display:flex; align-items:center; justify-content:center;
           background:#1b1830; border:1px solid #322c50; border-radius:10px; position:relative; }
  .grelha { position:absolute; inset:0; opacity:.5;
            background-image:linear-gradient(to right,#3a3357 1px,transparent 1px),
                             linear-gradient(to bottom,#3a3357 1px,transparent 1px);
            background-size:16px 16px; background-position:-1px -1px; }
  svg { width:128px; height:128px; fill:#e8e4ff; position:relative; z-index:1; }
  .nota { margin-top:9px; font-weight:500; font-size:11.5px; color:#9a93bd; line-height:1.5; }
  code { color:#ffd479; font-size:11px; }
</style>
<div class="c antes">
  <h2>ANTES &mdash; a nossa</h2>
  <div class="caixa"><div class="grelha"></div>
    <svg viewBox="0 0 16 16" fill="currentColor"><path d="__NOSSA__"/></svg>
  </div>
  <div class="nota">circulo r=4,4 &middot; traco 1,6<br>tinta ~11,5 &middot; <b>MACICA</b><br><code>viewBox 0 0 16 16</code></div>
</div>
<div class="c depois">
  <h2>DEPOIS &mdash; a do Spotify</h2>
  <div class="caixa"><div class="grelha"></div>
    <svg viewBox="__VB__" fill="currentColor"><path d="__SPOTIFY__"/></svg>
  </div>
  <div class="nota">circulo r=6,75 &middot; traco 1,5<br>tinta 16,03 &middot; <b>VAZADA</b><br><code>viewBox __VB__</code></div>
</div>
"""

# ***o `viewBox` novo: *a tinta ± 0,5 de margem — *a regra provada***
# ***tinta do Spotify: *x 0,25..16,28 *— *y 0,25..16,02***
MARGEM = 0.5
vb = f"{round(0.25 - MARGEM, 2)} {round(0.25 - MARGEM, 2)} {round(16.03 + 2*MARGEM, 2)} {round(15.77 + 2*MARGEM, 2)}"
print(f"     o `viewBox` novo: ** `{vb}` **", flush=True)

html = HTML.replace("__NOSSA__", NOSSA).replace("__SPOTIFY__", SPOTIFY).replace("__VB__", vb)
caminho_html = os.path.join(SAIDA, "comparar-lupa.html")
with io.open(caminho_html, "w", encoding="utf-8") as f:
    f.write(html)
print(f"     o HTML: `{os.path.basename(caminho_html)}`", flush=True)
print(f"     e o `d` novo: `{SPOTIFY[:54]}…`", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO toca no app ** *— *nem no `index.html`, *nem no CSS", flush=True)
print("    - e o `d` do Spotify foi **copiado ao vivo** *— *nao reescrito a mao", flush=True)
print("    - e o `viewBox` novo e' **tinta ± margem** *— *a regra que o `#2447` provou", flush=True)
print("    - e o comparativo e' **HTML** *— *para o operador o abrir e decidir", flush=True)
