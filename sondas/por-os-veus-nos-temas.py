"""
Acrescenta os VEUS a cada tema do `theme.css`, e o `--text` que falta ao `hazy`.

A regra, e ela e uma so: **num tema claro, o veu e escuro.**
"""
import io
import re

P = "src/theme.css"
t = io.open(P, encoding="utf-8", errors="replace").read()

# **A luminancia do `--base` de cada tema decide o lado do veu.**
def lum(hex_):
    m = re.findall(r"[0-9a-f]{2}", hex_.lstrip("#"))
    v = [int(x, 16) / 255 for x in m[:3]]
    f = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in v]
    return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]

# **O veu para tema ESCURO** - *luz por cima.*
VEU_ESCURO = """  /* =========================================================================
   * OS VEUS — e o tema decide de que lado eles caem
   * =========================================================================
   * ***Num tema ESCURO o veu e BRANCO** (luz por cima da superficie).*
   * ***Num tema CLARO ele e PRETO** (sombra por cima).*
   *
   * > ***"Nao se pinta branco por cima de branco."***
   * ====================================================================== */
  --veu: rgb(255 255 255 / .08);
  --veu-forte: rgb(255 255 255 / .16);
  --veu-suave: rgb(255 255 255 / .04);
  --icone-fraco: rgb(255 255 255 / .7);
  --texto-suave: rgb(255 255 255 / .72);"""

# **O veu para tema CLARO** - *sombra por cima.*
VEU_CLARO = """  /* **O veu INVERTIDO** - *num tema claro, a luz seria invisivel.* */
  --veu: rgb(0 0 0 / .05);
  --veu-forte: rgb(0 0 0 / .10);
  --veu-suave: rgb(0 0 0 / .03);
  --icone-fraco: rgb(0 0 0 / .62);
  --texto-suave: rgb(0 0 0 / .66);"""

trocas = 0
for m in list(re.finditer(r'(html\[data-theme="([a-z]+)"\]\s*\{)([^}]*)(\})', t)):
    nome = m.group(2)
    corpo = m.group(3)
    base = re.search(r"--base\s*:\s*(#[0-9a-fA-F]{6})", corpo)
    if not base:
        print(f"  {nome:11} ** sem `--base` - fica como esta")
        continue
    claro = lum(base.group(1)) > 0.4
    veu = VEU_CLARO if claro else VEU_ESCURO

    novo_corpo = corpo
    # **o `hazy` nao define o `--text`** - *e herda o branco do :root.*
    if claro and not re.search(r"--text\s*:", corpo):
        novo_corpo = novo_corpo.rstrip() + "\n  /* **O TEXTO PRINCIPAL** - *e o `hazy` nao o definia:*\n   * herdava o BRANCO do `:root`, e por isso o texto sumia. */\n  --text: #14181f;"
        print(f"  {nome:11} + o `--text` que faltava")
    novo_corpo = novo_corpo.rstrip() + "\n" + veu + "\n"

    t = t.replace(m.group(0), m.group(1) + novo_corpo + m.group(4), 1)
    trocas += 1
    tipo = "CLARO" if claro else "escuro"
    print(f"  {nome:11} ({tipo:6}, base={base.group(1)}) + os veus")

io.open(P, "w", encoding="utf-8", errors="replace").write(t)
print(f"\n  {trocas} temas tratados")
