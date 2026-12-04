"""
AS DUAS FAMILIAS QUE VALEM: as superficies e os textos apagados.

***O que fica de fora, e por que:*** *as sombras `rgba(0,0,0,.58)` e os gradientes
(`linear-gradient(135deg, #414141, ...)`) sao decorativos de verdade — *uma sombra
preta e preta em qualquer tema, e um gradiente e um desenho, nao um papel.*
"""
import io
import re

P = "styles.css"
s = io.open(P, encoding="utf-8", errors="replace").read()

# =========================================================================
# FAMILIA A — AS SUPERFICIES
# =========================================================================
# ***Estas sao as que se veem num tema claro:*** *um cartao `#222` num fundo
# *`#e8ecf2` e um rectangulo quase preto.*
SUPERFICIES = [
    # **a arte dos cartoes** - *e o `<img>` que entra; e a COR DE FUNDO enquanto
    # *a capa nao carrega. E uma superficie.*
    (".featured-art", "background: #222", "--raised", "a arte em destaque"),
    (".cover", "background: #222", "--raised", "a capa (antes de carregar)"),
    (".hero-art", "background: #222", "--raised", "a arte do hero"),
    # **os campos dos dialogos** - *sao superficies ELEVADAS: o `--soft`.*
    (".source-dialog input", "background: #252525", "--soft", "os campos do dialogo"),
    (".file-picker", "background: #252525", "--soft", "o escolhedor de arquivo"),
    ("#appearance-custom-accent", "background: #252525", "--soft", "o campo da cor"),
    # **e as BORDAS deles** - *e o `--line`.*
    (".source-dialog input", "border: 1px solid #454545", "--line", "a borda do campo"),
    (".file-picker", "border: 1px dashed #454545", "--line", "a borda tracejada"),
    ("#appearance-custom-accent", "border: 1px solid #454545", "--line", "a borda da cor"),
]

print("=" * 76)
print("  AS SUPERFICIES")
print("=" * 76)

feitas = 0
for sel, alvo, variavel, motivo in SUPERFICIES:
    # **procura a regra do selector, e troca dentro dela**
    padrao = re.compile(re.escape(sel) + r"\s*\{([^}]*)\}", re.S)
    m = padrao.search(s)
    if not m:
        print(f"  --  nao achei a regra: {sel}")
        continue
    corpo = m.group(1)
    alvo_re = re.escape(alvo).replace(r"\ ", r"\s+")
    novo_corpo, n = re.subn(r"(" + alvo_re + r")",
                            lambda mm: mm.group(1).replace(
                                alvo.split(": ")[-1], f"var({variavel})"),
                            corpo)
    if n:
        s = s[: m.start(1)] + novo_corpo + s[m.end(1):]
        feitas += n
        print(f"  ok  {sel[-34:]:36} {alvo[:32]:34} -> var({variavel})")
        print(f"          ({motivo})")
    else:
        print(f"  --  {sel[-34:]:36} nao tem `{alvo[:30]}`")

# =========================================================================
# FAMILIA B — OS TEXTOS APAGADOS
# =========================================================================
# ***E estes sao os que somem:*** *o `#777` e o `#aaa` escritos a mao, quando
# *o tema ja tem o `--muted` e o `--subtext` para isso.*
TEXTOS = [
    ("color: #777;", "color: var(--muted);", "o texto do botao desactivado"),
    ("color: #aaa;", "color: var(--subtext);", "o texto apagado do cabecalho"),
    ("color: #d0d0d0;", "color: var(--subtext);", "o subtitulo do resultado"),
]
FIXOS = [
    ("box-shadow: inset 0 0 0 1px #777;", "box-shadow: inset 0 0 0 1px var(--muted);",
     "a borda do botao secundario"),
    ("background: #aaa;", "background: var(--muted);", "o fundo do botao desactivado"),
]

print()
print("  AS BORDAS E OS TEXTOS APAGADOS")
print("=" * 76)
for antes, depois, motivo in TEXTOS + FIXOS:
    n = s.count(antes)
    if n:
        s = s.replace(antes, depois)
        feitas += n
        print(f"  ok  {n}x  {antes[:40]:42} -> {depois[:30]}")
        print(f"          ({motivo})")
    else:
        print(f"  --  nao achei: {antes[:44]}")

io.open(P, "w", encoding="utf-8", errors="replace").write(s)
print()
print(f"  ** {feitas} trocas **")
