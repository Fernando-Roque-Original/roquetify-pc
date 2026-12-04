"""
A VERIFICACAO DO DANO — `var(--text)` dentro de comentarios.

***Por que existe:*** *o `trocar-o-branco-por-selector.py` usou um regex que nao
ignorava comentarios, e trocou `color: white;` em dois.*

> ***"O regex tem de ignorar comentarios — e eu ja escrevi essa licao tres vezes hoje."***

***E este ficheiro e a verificacao que faltava:*** *le o CSS, encontra as trocas
que cairam em comentarios, e restaura-as.*
"""
import io
import re

P = "styles.css"
s = io.open(P, encoding="utf-8", errors="replace").read()

# =========================================================================
# ENCONTRA os `var(--text)` que estao DENTRO de comentarios
# =========================================================================
comentarios = [(m.start(), m.end(), m.group(0)) for m in re.finditer(r"/\*[\s\S]*?\*/", s)]

danos = []
for ini, fim, texto in comentarios:
    if "var(--text)" in texto:
        # **E nao os que ja falavam de `var(--text)` por serem explicacao** -
        # *so os que TINHAM `color: white` e agora dizem `var(--text)`.*
        for mm in re.finditer(r"color\s*:\s*var\(--text\)", texto):
            danos.append((ini + mm.start(), ini + mm.end(), texto))

print("=" * 78)
print("  O DANO: `var(--text)` DENTRO DE COMENTARIOS")
print("=" * 78)

if not danos:
    print("  nenhum. O ficheiro esta limpo.")
else:
    print(f"  ** {len(danos)} ocorrencia(s):")
    for ini, fim, texto in danos:
        linha = s[:ini].count("\n") + 1
        ini_l = s.rfind("\n", 0, ini) + 1
        fim_l = s.find("\n", fim)
        print(f"    L{linha}: {s[ini_l:fim_l].strip()[:100]}")

# =========================================================================
# E RESTAURA — um comentario e prosa, e a prosa fala de `color: white`
# =========================================================================
if danos:
    print()
    print("  --- a restaurar ---")
    novo = s
    for ini, fim, texto in reversed(danos):
        novo = novo[:ini] + "color: white" + novo[fim:]
    io.open(P, "w", encoding="utf-8", errors="replace").write(novo)
    print(f"  ** {len(danos)} restaurado(s) para `color: white` **")

    # **E confirma.**
    s2 = io.open(P, encoding="utf-8", errors="replace").read()
    restam = sum(1 for m in re.finditer(r"/\*[\s\S]*?\*/", s2)
                 if re.search(r"color\s*:\s*var\(--text\)", m.group(0)))
    print(f"  e depois de restaurar: ** {restam} ** dentro de comentarios"
          + ("  (limpo)" if restam == 0 else "  ** AINDA HA"))

# =========================================================================
# E O RELATORIO DO ESTADO
# =========================================================================
s = io.open(P, encoding="utf-8", errors="replace").read()
limpo = re.sub(r"/\*[\s\S]*?\*/", "", s)
brancos = len(re.findall(r"color\s*:\s*(?:white|#fff\b|#ffffff)\s*[;}]", limpo, re.I))
textos = len(re.findall(r"color\s*:\s*var\(--text\)", limpo))

print()
print(f"  agora, no CODIGO (sem comentarios):")
print(f"    `color: var(--text)` ......... **{textos}**")
print(f"    `color: white` ............... **{brancos}**  (as superficies com fundo proprio)")
