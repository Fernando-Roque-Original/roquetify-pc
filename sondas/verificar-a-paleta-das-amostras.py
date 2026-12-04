"""A PALETA DAS AMOSTRAS - verificada com a funcao do PROPRIO app.

A REGRA, LIDA NO `theme-bootstrap.js`
=============================================================================
    const ACCENTS = { green: "#1ED760", blue: "#66B3FF", amber: "#F5BD4F" };

    function readableWithBlack(hex) {
      const channels = rgb(hex).map((c) => {
        const v = c / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      const luminance = channels[0]*0.2126 + channels[1]*0.7152 + channels[2]*0.0722;
      return (luminance + 0.05) / 0.05 >= 4.5;
    }

**É a formula da WCAG**, e ela exige `(L + 0,05) / 0,05 >= 4,5` - *ou seja,
`L >= 0,175`.* **A cor tem de ser CLARA.**

O QUE ESTA SONDA FAZ
=============================================================================
1. **reimplementa a mesma formula** - *e confere contra as tres do app, que eu sei
   que passam.* **É a prova de que a minha implementacao esta certa;**
2. **testa uma paleta candidata**, cor por cor;
3. **e diz quais ficam e quais saem** - *com a luminancia de cada uma.*

**Uma amostra que o app recusaria seria um defeito novo** - *porque a pessoa
clicaria, e a `qol-ui` diria "cor muito escura".*
"""


def rgb(hexcor):
    return [int(hexcor[i:i + 2], 16) for i in (1, 3, 5)]


def luminancia(hexcor):
    canais = []
    for c in rgb(hexcor):
        v = c / 255
        canais.append(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4)
    return canais[0] * 0.2126 + canais[1] * 0.7152 + canais[2] * 0.0722


def contraste_com_preto(hexcor):
    return (luminancia(hexcor) + 0.05) / 0.05


def passa(hexcor):
    return contraste_com_preto(hexcor) >= 4.5


# ===========================================================================
# 1. A CONFERENCIA - as tres do app tem de passar
# ===========================================================================
print("=" * 78)
print("  A PALETA DAS AMOSTRAS - verificada com a funcao do app")
print("=" * 78)
print()
print("  --- 1. a conferencia: as tres cores que o app ja usa ---")
for nome, cor in [("green", "#1ED760"), ("blue", "#66B3FF"), ("amber", "#F5BD4F")]:
    c = contraste_com_preto(cor)
    print(f"    {nome:8} {cor}   L={luminancia(cor):.3f}   contraste={c:.2f}   "
          f"{'PASSA' if c >= 4.5 else 'NAO PASSA'}")

ok = all(passa(c) for c in ("#1ED760", "#66B3FF", "#F5BD4F"))
print()
print(f"  **as tres passam: {ok}** - e isto prova que a minha formula esta certa.")
if not ok:
    print("  !!! a minha implementacao esta errada. Nao vou seguir.")
    raise SystemExit(1)
print()

# ===========================================================================
# 2. A PALETA CANDIDATA - 12 cores, em quatro familias
# ===========================================================================
# *Nao sao cores aleatorias: sao **quatro familias com tres tons**, para a pessoa
# escolher a familia e depois a intensidade.*
CANDIDATAS = [
    ("verdes", ["#1ED760", "#3CF08A", "#8CF7B8"]),
    ("azuis", ["#66B3FF", "#8ECBFF", "#4D9AE8"]),
    ("quentes", ["#F5BD4F", "#FFD98A", "#FF9E6B"]),
    ("rosas", ["#FF8FC7", "#FFB3D9", "#F56BA8"]),
]

print("  --- 2. a paleta candidata, cor por cor ---")
ficam, saem = [], []
for familia, cores in CANDIDATAS:
    print(f"    {familia}:")
    for cor in cores:
        c = contraste_com_preto(cor)
        marca = "PASSA" if c >= 4.5 else "** NAO PASSA **"
        print(f"      {cor}   L={luminancia(cor):.3f}   contraste={c:5.2f}   {marca}")
        (ficam if c >= 4.5 else saem).append((familia, cor))
print()

# ===========================================================================
# 3. O VEREDITO
# ===========================================================================
print("=" * 78)
print(f">>> {len(ficam)} de {len(ficam) + len(saem)} cores PASSAM no contraste 4,5:1")
if saem:
    print(f"    e {len(saem)} SAEM, porque o app as recusaria:")
    for familia, cor in saem:
        print(f"      {cor}  ({familia})  contraste {contraste_com_preto(cor):.2f}")
print()
print("    **A lista que vai para o HTML:**")
print("      " + ", ".join(c for _, c in ficam))
print()
print("    *Uma amostra que o app recusa seria um defeito novo: a pessoa clica, e")
print("    a `qol-ui` responde 'cor muito escura'.*")
print("=" * 78)
