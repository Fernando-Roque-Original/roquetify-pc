"""
OS DOIS BOTOES DE IR/VOLTAR — o `fill` ausente, corrigido com um PARSER.

***O operador circulou-os DUAS vezes, e disse:***
> *"botoes pretos com icones de ir e voltar na mesma cor do fundo nao da para
> entender oq eh nem saber oq eh"*

***E a medicao:***
    icone  history-back ..... cor=rgb(0,0,0)  fundo=rgb(18,18,18)  **1.12:1**

***A causa sao DUAS coisas:***
    1. o `<path>` nao tem `fill` — e o SVG **herda o preto do navegador**
    2. e o fundo do botao e `rgba(0,0,0,.65)` — **preto**

--------------------------------------------------------------------------
E POR QUE UM PARSER, E NAO UM `replace`
--------------------------------------------------------------------------
***A versao anterior fez `cabeca[:-1].rstrip() + ' fill=...>'` e partiu `48` tags:***
*o `cabeca` e o `<svg ...` **sem** o `>`, e tirar-lhe o ultimo caracter deixou
*`focusable="false" fill="currentColor">` — **sem fechar a propriedade anterior**.*

> ***"Um `replace` de texto num ficheiro de ESTRUTURA nao e uma edicao: e uma aposta."***

***Esta versao:***
    - le o ficheiro
    - acha cada `<svg ...>` com o regex **ancorado no `>`**
    - insere o `fill` **antes** do `>`, com espaco
    - e VERIFICA: conta as tags, e conta as aspas
"""
import io
import re

H = "index.html"

# =========================================================================
# 1. O ESTADO, ANTES
# =========================================================================
s = io.open(H, encoding="utf-8", errors="replace").read()
antes_abrem = len(re.findall(r"<svg\b", s))
antes_fecham = len(re.findall(r"</svg>", s))
antes_bytes = len(s)
print("=" * 78)
print("  ANTES")
print("=" * 78)
print(f"  <svg ...>  {antes_abrem}      </svg>  {antes_fecham}      {antes_bytes} bytes")

# =========================================================================
# 2. A CORRECCAO — o `fill` antes do `>`, e SO nos `<svg>` sem `fill`
# =========================================================================
# **O regex ancorado:** *`<svg`, tudo o que nao seja `>`, e o `>` — e o `>` FICA.*
TAG = re.compile(r"<svg\b[^>]*>")

alvos = []
for m in TAG.finditer(s):
    tag = m.group(0)
    # **Só os que não têm `fill` e não têm `stroke` no proprio `<svg>`**
    if "fill=" in tag or "stroke=" in tag:
        continue
    alvos.append((m.start(), m.end(), tag))

print()
print(f"  e **{len(alvos)}** `<svg>` sem `fill` e sem `stroke`, para corrigir")

# **Insere de tras para a frente, para os indices nao se deslocarem.**
novo = s
for ini, fim, tag in reversed(alvos):
    # **`tag` acaba em `>`. O `fill` entra ANTES dele, com espaco.**
    corrigida = tag[:-1].rstrip() + ' fill="currentColor">'
    novo = novo[:ini] + corrigida + novo[fim:]

io.open(H, "w", encoding="utf-8", errors="replace").write(novo)
print(f"  ** {len(alvos)} corrigidas **")

# =========================================================================
# 3. O ESTADO, DEPOIS — e a verificacao que faltava
# =========================================================================
s = io.open(H, encoding="utf-8", errors="replace").read()
depois_abrem = len(re.findall(r"<svg\b", s))
depois_fecham = len(re.findall(r"</svg>", s))
depois_bytes = len(s)

print()
print("=" * 78)
print("  DEPOIS — e a verificacao")
print("=" * 78)
print(f"  <svg ...>  {depois_abrem}      </svg>  {depois_fecham}      {depois_bytes} bytes")
print()

ok = True
if depois_abrem != antes_abrem:
    print(f"  ** O NUMERO DE `<svg>` MUDOU: {antes_abrem} -> {depois_abrem}")
    ok = False
else:
    print(f"  ok: o numero de `<svg>` nao mudou ({antes_abrem})")

# **E as aspas: cada tag tem de ter um numero PAR de `"`.**
cabecas = re.findall(r"<svg\b[^>]*>", s)
mal = [c for c in cabecas if c.count('"') % 2 != 0]
if mal:
    print(f"  ** {len(mal)} tags com aspas desemparelhadas:")
    for c in mal[:5]:
        print(f"      {c[:96]}")
    ok = False
else:
    print(f"  ok: as {len(cabecas)} tags tem aspas emparelhadas")

# **E nenhuma tag com o `fill` colado.**
colado = [c for c in cabecas if re.search(r'"[^">]*\s+fill="currentColor">', c)
          and not re.match(r'<svg\b(\s+[a-zA-Z-]+="[^"]*")*\s*>', c)]
if colado:
    print(f"  ** {len(colado)} tags com o `fill` mal inserido")
    ok = False
else:
    print("  ok: todas as tags estao bem formadas")

print()
print("  " + ("** A CORRECCAO ESTA BOA **" if ok else "** ALGUMA COISA ESTA MAL **"))

# =========================================================================
# 4. E OS DOIS BOTOES DE IR/VOLTAR, um a um
# =========================================================================
print()
print("  --- e os dois botoes, um a um ---")
for bid in ("history-back", "history-forward"):
    m = re.search(r'id="' + bid + r'"[^>]*>\s*(<svg\b[^>]*>)', s)
    if m:
        print(f"    #{bid}: {m.group(1)[:96]}")

print()
print("  --- PROVA NEGATIVA ---")
print("    - so o `index.html`; os SVGs criados por JavaScript nao entram")
print("    - o `fill=\"currentColor\"` so e legivel se o `color` do PAI for legivel")
print("    - e o fundo preto do botao (`--veu`) e corrigido no `styles.css`, a parte")
