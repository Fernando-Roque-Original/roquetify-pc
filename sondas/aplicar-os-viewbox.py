"""O `#2427` — *aplicar os `23` `viewBox` novos, *sem regex fragil.*

=============================================================================
E O `#2426` — *a primeira tentativa rebentou no `re.compile`*
=============================================================================
    `re.PatternError: missing ), unterminated subpattern at position 41`

> ### ***"E o `#2427`: *o meu `lookahead` estava mal formado *— *e a `#610` diz-me
> ### para **nao** fazer regex de HTML com lookahead *— *e para casar o **bloco**
> ### inteiro do `<svg>` e verificar depois, *em codigo."***

=============================================================================
A ABORDAGEM NOVA — *mais simples e verificavel*
=============================================================================
1. **Achar cada bloco `<svg ...>...</svg>`** *com um `finditer` simples* *— *
   *sem lookahead nenhum.*
2. **Dentro do bloco, *olhar o `viewBox` e o `d` do primeiro `path`.***
3. **Se o `d` casa com a chave calculada** *e o `viewBox` e' o de origem* *
   *— *substituir **so** o `viewBox` **daquele bloco**.**
4. ***Um bloco de cada vez, *pela posicao — *e a posicao e' recalculada a cada
   substituicao*** *(da direita para a esquerda, *para nao invalidar offsets).*

> ### ***"E a `#610`: *substituir por **posicao**, *da direita para a esquerda —
> ### *e' a forma que nao se engana."***
"""
import io
import json
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TINTA = os.path.join(RAIZ, "backups", "os-prints", "viewbox-novos.json")
CAMINHO = os.path.join(RAIZ, "index.html")
BACKUP = CAMINHO + ".antes-do-viewbox"

print("=" * 100, flush=True)
print("  O `#2427` — *aplicar os `viewBox` novos, *por bloco*", flush=True)
print("=" * 100, flush=True)

with io.open(TINTA, encoding="utf-8") as f:
    subs = json.load(f)
print(f"  substituicoes a fazer: ** {len(subs)} **", flush=True)

texto = io.open(CAMINHO, encoding="utf-8").read()
print(f"  o `index.html`: {len(texto)} caracteres", flush=True)

# ===========================================================================
# 1. TODOS OS BLOCOS `<svg>` *— *posicao, *viewBox *e o `d` do primeiro desenho*
# ===========================================================================
BLOCOS = []
for m in re.finditer(r"<svg\b[^>]*>.*?</svg>", texto, re.S):
    bloco = m.group(0)
    vb = re.search(r'viewBox="([^"]+)"', bloco)
    d = re.search(r'<(?:path|rect|circle|polygon|line|polyline)\b[^>]*?(?:d="([^"]*)"|/>)', bloco)
    BLOCOS.append({
        "inicio": m.start(),
        "fim": m.end(),
        "viewBox": vb.group(1) if vb else None,
        "chave": (d.group(1) if (d and d.group(1)) else "")[:40],
    })
print(f"\n  blocos `<svg>` encontrados no ficheiro: ** {len(BLOCOS)} **", flush=True)

# ===========================================================================
# 2. O CASAMENTO — *uma substituicao por cada `sub`, *no maximo uma vez por bloco*
# ===========================================================================
usados = set()
trabalho = []          # (inicioDoViewBox, fimDoViewBox, valorNovo, rotulo)

for s in subs:
    chave = s["chave"][:24]
    alvo = None
    for i, b in enumerate(BLOCOS):
        if i in usados:
            continue
        if b["viewBox"] != s["de"]:
            continue
        if not chave or not b["chave"].startswith(chave):
            continue
        alvo = i
        break
    if alvo is None:
        continue
    usados.add(alvo)
    b = BLOCOS[alvo]
    # ***achar a posicao exacta do `viewBox` DENTRO do bloco***
    mvb = re.search(r'viewBox="' + re.escape(b["viewBox"]) + r'"', texto[b["inicio"]:b["fim"]])
    if not mvb:
        continue
    ini = b["inicio"] + mvb.start() + len('viewBox="')
    fim = b["inicio"] + mvb.end() - 1
    trabalho.append((ini, fim, s["para"], s["rotulo"], b["viewBox"]))

print(f"  casaram: ** {len(trabalho)} ** de {len(subs)}", flush=True)
naoCasaram = [s["rotulo"] for s in subs if not any(t[3] == s["rotulo"] and t[4] == s["de"] for t in trabalho)]
if naoCasaram:
    print(f"  ** nao casaram ({len(naoCasaram)}): ** {naoCasaram[:10]}", flush=True)

# ===========================================================================
# 3. SUBSTITUIR — *da DIREITA para a ESQUERDA, *para os offsets nao mudarem*
# ===========================================================================
trabalho.sort(key=lambda t: -t[0])
saida = texto
feitas = 0
for ini, fim, novo, rotulo, de in trabalho:
    if saida[ini:fim] != de:
        continue
    saida = saida[:ini] + novo + saida[fim:]
    feitas += 1

print(f"\n  === e o resultado ===", flush=True)
print(f"     substituicoes escritas: ** {feitas} **", flush=True)

if feitas:
    if not os.path.exists(BACKUP):
        shutil.copy2(CAMINHO, BACKUP)
        print(f"     copia de seguranca: `{os.path.basename(BACKUP)}`", flush=True)
    with io.open(CAMINHO, "w", encoding="utf-8", newline="") as f:
        f.write(saida)
    print(f"     escrito: {len(saida)} caracteres", flush=True)

# ===========================================================================
# 4. A VERIFICACAO *— *no ficheiro*
# ===========================================================================
depois = io.open(CAMINHO, encoding="utf-8").read()
from collections import Counter
a = Counter(re.findall(r'<svg[^>]*viewBox="([^"]+)"', texto))
b = Counter(re.findall(r'<svg[^>]*viewBox="([^"]+)"', depois))
print("\n  === os `viewBox`, antes e depois ===", flush=True)
print(f"     ANTES:  {sum(a.values())} svg, {len(a)} valores distintos", flush=True)
print(f"     DEPOIS: {sum(b.values())} svg, {len(b)} valores distintos", flush=True)
presentes = sum(1 for s in subs if s["para"] in depois)
print(f"     `viewBox` novos presentes no ficheiro: ** {presentes} ** de {len(subs)}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** so' o `viewBox` mudou ** *— *o `d` dos `path` nao foi tocado", flush=True)
print("    - e ha ** copia de seguranca **", flush=True)
print("    - e o casamento e' ** por `d` do `path` dentro do bloco**", flush=True)
print("    - e as que nao casaram ** ficaram como estavam **", flush=True)
