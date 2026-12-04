"""
O CONTRASTE EM CADA TEMA — texto, icone e veu, contra o fundo real.

Le o `theme.css` e o `styles.css` de verdade, e calcula.
"""
import io
import re

t = io.open("src/theme.css", encoding="utf-8", errors="replace").read()
s = io.open("styles.css", encoding="utf-8", errors="replace").read()

raiz = re.search(r":root\s*\{([^}]*)\}", s)
base_root = raiz.group(1) if raiz else ""


def pega(corpo, nome, padrao=None):
    m = re.search(re.escape(nome) + r"\s*:\s*([^;]+)", corpo)
    if m:
        return m.group(1).strip()
    return padrao


def rgb_de(valor):
    """*Aceita `#rrggbb` e `rgb(r g b / a)` — e devolve `(r,g,b,a)`.*"""
    if valor is None:
        return None
    v = valor.strip()
    if v.startswith("#"):
        h = v.lstrip("#")
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        if len(h) < 6:
            return None
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 1.0)
    m = re.match(r"rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+))?", v)
    if m:
        a = float(m.group(4)) if m.group(4) else 1.0
        return (float(m.group(1)), float(m.group(2)), float(m.group(3)), a)
    return None


def sobre(cor, fundo):
    """*A cor com alfa, composta sobre o fundo.*"""
    if cor is None:
        return None
    if fundo is None:
        return cor[:3]
    a = cor[3]
    return tuple(cor[i] * a + fundo[i] * (1 - a) for i in range(3))


def lum(c):
    f = []
    for x in c[:3]:
        v = x / 255
        f.append(v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4)
    return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]


def razao(a, b):
    la, lb = lum(a), lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


temas = {"dark": base_root}
for m in re.finditer(r'html\[data-theme="([a-z]+)"\]\s*\{([^}]*)\}', t):
    temas[m.group(1)] = m.group(2)

print("=" * 78)
print("  O CONTRASTE EM CADA TEMA")
print("=" * 78)
print(f"  {'tema':11} {'fundo':9} {'texto':9} {'contr':>7}  {'icone-fraco':26} {'contr':>7}")
print("  " + "-" * 74)

falhas = []
for nome in ["dark", "black", "midnight", "soft", "fluent", "galaxy", "hazy", "retroblur"]:
    corpo = temas.get(nome)
    if corpo is None:
        print(f"  {nome:11} ** NAO EXISTE")
        continue
    fundo = rgb_de(pega(corpo, "--base", pega(base_root, "--base")))
    # **o `--text` de cada tema** - *e o do `:root` quando ele nao define.*
    texto_v = pega(corpo, "--text", pega(base_root, "--text"))
    icone_v = pega(corpo, "--icone-fraco", pega(base_root, "--icone-fraco"))

    texto = sobre(rgb_de(texto_v), fundo)
    icone = sobre(rgb_de(icone_v), fundo)

    cr = razao(texto, fundo)
    ci = razao(icone, fundo)

    marca_t = " " if cr >= 4.5 else "**"
    marca_i = " " if ci >= 3 else "**"
    print(f"  {nome:11} {pega(corpo, '--base', '?'):9} {texto_v:9} {cr:6.2f}:1{marca_t} "
          f"{icone_v:26} {ci:6.2f}:1{marca_i}")

    if cr < 4.5:
        falhas.append(f"{nome}: o TEXTO a {cr:.2f}:1 (minimo 4.5)")
    if ci < 3:
        falhas.append(f"{nome}: o ICONE a {ci:.2f}:1 (minimo 3)")

print()
if falhas:
    print("  ** FALHAS:")
    for f in falhas:
        print("     " + f)
else:
    print("  Todos os temas passam: texto >= 4.5:1 e icone >= 3:1.")

print()
print("  --- PROVA NEGATIVA: o que esta sonda NAO cobriu ---")
print("    - so o `--base` como fundo; o `--raised` e o `--highlight` nao entram")
print("    - so o `--text` e o `--icone-fraco`; os outros papeis nao")
print("    - nao ve as cores vindas do JavaScript (o `--brand` esta ai)")
print("    - e nao ve o que o CSS faz sem variavel (as cores fixas que faltam trocar)")
