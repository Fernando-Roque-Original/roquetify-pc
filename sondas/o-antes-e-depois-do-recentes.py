"""O `#2484` — *o «Recentes»: *o ANTES e as OPCOES, *sem tocar no app.*

=============================================================================
E O `#2482` — *o que esta' quebrado, *medido*
=============================================================================
***O icone «Recentes» tem **`2`** desenhos*** *— *o anel do relogio *e uma
segunda peca:*

    `M10.9 8.6 8.4 10V6.5a.7.7 0 0 1 1.4 0v1.9l1.5-.8a.7.7 0 0 1 .7 1.2z`

***E essa segunda peca nao e' um ponteiro de relogio*** *— *e uma forma com
`V6.5`, *`v1.9`, *`l1.5-.8` *— *uma **cunha** que nao fecha com o anel.*
*E' isso que se ve como **quebrado**.*

=============================================================================
DE ONDE VEM A SUBSTITUICAO — *e porque nao do Spotify*
=============================================================================
***O Spotify **nao tem** um relogio*** *— *procurei-o em toda a pagina: *os `31`
`path` com arco + haste sao setas, *a lupa, *um pincel e um pino.* *O que o
Spotify chama «Recentes» e' um icone de **lista**.*

> ### ***"E o operador: *«se tiver no spotify use, se nao tiver procure nos sites
> ### que ja disse»* — *e o **21st.dev** e' o sitio certo: *ele serve a biblioteca
> ### **Lucide** (`17.579` icones open-source, *na pagina `/community/icons`)."***
>
> ### ***"E o `#2483`: *o Lucide e' o que o 21st serve — *os `svg` daquela pagina tem
> ### a classe `lucide lucide-*` *— *logo e' a **mesma** familia, *buscada na fonte."***

=============================================================================
AS TRES OPCOES DO LUCIDE — *medidas*
=============================================================================
    ** `clock` ** ... `circle r=10` + `M12 6v6l4 2` *— *ponteiro para as **4h**
    ** `clock-3` ** . `circle r=10` + `M12 6v6h4` *— *ponteiro para as **3h**
    ** `clock-9` ** . `circle r=10` + `M12 6v6H8` *— *ponteiro para as **9h**

***E o `viewBox` e' `0 0 24 24`*** *— *e o nosso `<svg>` e' quadrado *— *logo
escala bem.

> ### ***"E o nosso estilo e' `fill: currentColor` *— *e o Lucide e' desenhado a
> ### **traco** (`stroke`) *— *logo a substituicao tem de converter o `circle` e o
> ### `path` para `fill`, *ou usar `stroke` *— *e e' isso que a comparacao mostra."***

=============================================================================
O QUE ESTA SONDA FAZ — *e NAO escreve no app*
=============================================================================
***Constroi um HTML com 4 colunas:*** *o **ANTES** *(o nosso, *quebrado)* *e as
**tres** opcoes do Lucide, *todas com `fill` *— *para o operador escolher.
"""
import io
import os

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "backups", "os-prints")
os.makedirs(SAIDA, exist_ok=True)

# ***o nosso, *quebrado***
NOSSO = ("M8 1.8a6.2 6.2 0 1 0 6.2 6.2A.75.75 0 0 0 12.7 8 4.7 4.7 0 1 1 8 3.3c1.3 0 2.5.5 3.4 1.4"
         "l-1.6.5a.5.5 0 0 0 .1 1l2.8-.1a.5.5 0 0 0 .5-.5V2.9a.5.5 0 0 0-1-.1l-.1 1.1A6.2 6.2 0 0 0 8 1.8z")
NOSSO_2 = "M10.9 8.6 8.4 10V6.5a.7.7 0 0 1 1.4 0v1.9l1.5-.8a.7.7 0 0 1 .7 1.2z"

print("=" * 100, flush=True)
print("  O `#2484` — *o «Recentes»: *o antes e as opcoes*", flush=True)
print("=" * 100, flush=True)
print("\n  o Spotify nao tem relogio *— *procurei em toda a pagina*", flush=True)
print("  e o Lucide (`21st.dev/community/icons`) tem tres, *todos `0 0 24 24`:", flush=True)
print("     `clock` .... `circle r=10` + `M12 6v6l4 2`  *(*4h*)", flush=True)
print("     `clock-3` .. `circle r=10` + `M12 6v6h4`    *(*3h*)", flush=True)
print("     `clock-9` .. `circle r=10` + `M12 6v6H8`    *(*9h*)", flush=True)

# ***o Lucide e' desenhado a traco: *converto para `fill` com um anel oco***
# ***um `circle r=10` com traco 2 -> *dois circulos: *r=11 (fora) e r=9 (dentro)***
def anel(cx, cy, r, largura):
    """Um anel oco como `fill` *— *para dar o mesmo aspecto do desenho a traco."""
    ri = r - largura / 2
    ro = r + largura / 2
    # ***dois arcos concentricos, *um horario e outro anti-horario -> fica oco***
    return (f"M{cx} {cy-ri}a{ri} {ri} 0 1 0 0 {2*ri}a{ri} {ri} 0 1 0 0 {-2*ri}z"
            f"M{cx} {cy-ro}a{ro} {ro} 0 1 1 0 {2*ro}a{ro} {ro} 0 1 1 0 {-2*ro}z")

# ***o ponteiro como um traco grosso convertido em `fill`***
def ponteiro(x1, y1, x2, y2, w):
    """Uma linha de `(x1,y1)` a `(x2,y2)` com largura `w`, *em `fill`."""
    import math
    dx, dy = x2 - x1, y2 - y1
    L = math.hypot(dx, dy)
    ux, uy = dx / L, dy / L
    px, py = -uy * w / 2, ux * w / 2
    return (f"M{x1+px:.2f} {y1+py:.2f}L{x2+px:.2f} {y2+py:.2f}"
            f"L{x2-px:.2f} {y2-py:.2f}L{x1-px:.2f} {y1-py:.2f}z")

OPCOES = [
    ("clock", "clock &mdash; ponteiro &agrave;s 4h",
     anel(12, 12, 10, 2) + ponteiro(12, 12, 12, 6, 2) + ponteiro(12, 12, 16, 14, 2)),
    ("clock-3", "clock-3 &mdash; ponteiro &agrave;s 3h",
     anel(12, 12, 10, 2) + ponteiro(12, 12, 12, 6, 2) + ponteiro(12, 12, 16, 12, 2)),
    ("clock-9", "clock-9 &mdash; ponteiro &agrave;s 9h",
     anel(12, 12, 10, 2) + ponteiro(12, 12, 12, 6, 2) + ponteiro(12, 12, 8, 12, 2)),
]

HTML = """<!doctype html>
<meta charset="utf-8">
<style>
  body { margin:0; background:#12101c; font:600 12.5px "Segoe UI",sans-serif; color:#cfc9e8;
         display:flex; gap:20px; padding:20px; flex-wrap:wrap; }
  .c { text-align:center; }
  .c h2 { margin:0 0 8px; font-size:12px; font-weight:700; letter-spacing:.3px; }
  .c.antes h2 { color:#ff9e9e; }
  .c.op h2 { color:#9ef0b4; }
  .caixa { width:104px; height:104px; display:flex; align-items:center; justify-content:center;
           background:#1b1830; border:1px solid #322c50; border-radius:10px; position:relative; }
  .grelha { position:absolute; inset:0; opacity:.45;
            background-image:linear-gradient(to right,#3a3357 1px,transparent 1px),
                             linear-gradient(to bottom,#3a3357 1px,transparent 1px);
            background-size:20px 20px; background-position:-1px -1px; }
  svg { width:80px; height:80px; fill:#e8e4ff; position:relative; z-index:1; }
  .nota { margin-top:8px; font-weight:500; font-size:11px; color:#9a93bd; line-height:1.5; }
  code { color:#ffd479; font-size:10.5px; }
</style>
<div class="c antes">
  <h2>ANTES &mdash; o nosso</h2>
  <div class="caixa"><div class="grelha"></div>
    <svg viewBox="0 0 16 16" fill="currentColor"><path d="__NOSSO__"/><path d="__NOSSO2__"/></svg>
  </div>
  <div class="nota">2 desenhos &middot; <b>QUEBRADO</b><br>a 2.<sup>a</sup> peca nao e' ponteiro<br><code>viewBox 0 0 16 16</code></div>
</div>
__OPCOES__
"""

BLOCO = """<div class="c op">
  <h2>__NOME__</h2>
  <div class="caixa"><div class="grelha"></div>
    <svg viewBox="0 0 24 24" fill="currentColor"><path d="__D__"/></svg>
  </div>
  <div class="nota">anel r=10 &middot; traco 2<br>Lucide &middot; <b>limpo</b><br><code>viewBox 0 0 24 24</code></div>
</div>"""

html = HTML.replace("__NOSSO__", NOSSO).replace("__NOSSO2__", NOSSO_2)
blocos = ""
for nome, titulo, d in OPCOES:
    blocos += BLOCO.replace("__NOME__", titulo).replace("__D__", d)
html = html.replace("__OPCOES__", blocos)

caminho = os.path.join(SAIDA, "comparar-recentes.html")
with io.open(caminho, "w", encoding="utf-8") as f:
    f.write(html)
print(f"\n  o comparativo: `{os.path.basename(caminho)}`", flush=True)
for nome, _, d in OPCOES:
    print(f"     {nome}: `{d[:52]}…`", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO toca no app ** *— *nem `index.html`, *nem CSS", flush=True)
print("    - e o Spotify **nao tem** relogio *— *procurei em toda a pagina", flush=True)
print("    - e as opcoes vem do **Lucide** *— *a biblioteca que o 21st serve", flush=True)
print("    - e o `fill` foi **calculado** dos `circle`/`stroke` do Lucide *— *nao copiado", flush=True)
