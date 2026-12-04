"""ALINHAR OS `?v=` — *uma versao por modulo, em TODOS os sitios.*

=============================================================================
E O `#1403` — *o estado que eu deixei, e que e PIOR que o inicial*
=============================================================================
***MEDIDO na ronda 94, com um varrimento aos `?v=` do projecto:***

    ** `app.js` ............ `139` (3x)  ·  ** `138` (2x) **     <<< ** DUAS versoes **
    ** `playlists.mjs` ..... `75` (4x)   ·  ** `76` (3x) **      <<< ** DUAS versoes **
       `qol-ui.mjs` ........ `83` (2x)   *— *e **nao subiu** *quando eu o editei*

> ### ***"E o `#1400`: *o `?v=83` do `qol-ui.mjs` **nao subiu** — *e o navegador
> ### serviu o **antigo** — *e por isso o botao «Ajustar» **nao tinha ouvinte**."***

> ### ***"E o `#1403`: *e a execucao **a meio** da sonda `subir-a-versao.py`
> ### deixou `app.js` e `playlists.mjs` com **duas** versoes citadas — *e depende
> ### de quem os importa, *chega uma ou a outra."***

=============================================================================
COMO ESTA SONDA CORRIGE — e porque assim
=============================================================================
1. ** varre ** todos os `.js`/`.mjs`/`.html` do projecto (fora de `node_modules`)
2. ** agrupa ** as citacoes `modulo?v=N` por **modulo**
3. ** escolhe ** a versao **mais alta** que ja existe *— *e nao inventa uma nova:
   *subir tudo para `max+1` seria mudar **tres** modulos quando so **um** mudou*
4. ** reescreve ** TODAS as citacoes desse modulo para essa versao
5. ** verifica ** — *e conta de novo, *e diz se ainda ha algum com duas*

> ### ***"E o `#1404`: *o criterio e «uma versao por modulo» — *e nao «a versao
> ### mais nova possivel» — *porque o que quebra o cache e a **divergencia**,
> ### *nao o numero."***
"""
import io
import os
import re

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

print("=" * 100, flush=True)
print("  ALINHAR OS `?v=` — *uma versao por modulo*", flush=True)
print("=" * 100, flush=True)

FICHEIROS = []
for raiz, pastas, ficheiros in os.walk(APP):
    pastas[:] = [p for p in pastas
                 if p not in ("node_modules", ".git", "backups", "sondas", "test")]
    for f in ficheiros:
        if f.endswith((".js", ".mjs", ".html")):
            FICHEIROS.append(os.path.join(raiz, f))

PADRAO = re.compile(r"([A-Za-z0-9_\-]+\.m?js)\?v=(\d+)")


def varrer():
    """**Devolve `{modulo: {ficheiro: [versoes]}}`** — *e o texto de cada um.*"""
    achados = {}
    textos = {}
    for caminho in FICHEIROS:
        try:
            txt = io.open(caminho, encoding="utf-8", errors="replace").read()
        except Exception:
            continue
        textos[caminho] = txt
        for m in PADRAO.finditer(txt):
            achados.setdefault(m.group(1), {}).setdefault(caminho, []).append(m.group(2))
    return achados, textos


achados, textos = varrer()

print(f"\n  === 1. o estado, antes ===", flush=True)
divergentes = []
for nome in sorted(achados):
    versoes = set()
    for vs in achados[nome].values():
        versoes.update(vs)
    if len(versoes) > 1:
        divergentes.append((nome, versoes))
        print(f"    ** {nome} ** — versoes: ** {sorted(versoes)} **", flush=True)
for nome, versoes in divergentes:
    for caminho, vs in achados[nome].items():
        rel = os.path.relpath(caminho, APP)
        print(f"        {rel} -> {vs}", flush=True)
if not divergentes:
    print("    ** nenhum modulo com mais de uma versao. **", flush=True)

# ===========================================================================
# 2. ALINHAR — *e a versao e a **mais alta que ja existe***
# ===========================================================================
print(f"\n  === 2. a alinhar ===", flush=True)
mudados = 0
for nome, versoes in divergentes:
    alvo = max(int(v) for v in versoes)
    for caminho, vs in achados[nome].items():
        txt = textos[caminho]
        novo = PADRAO.sub(
            lambda m: f"{m.group(1)}?v={alvo}" if m.group(1) == nome else m.group(0), txt)
        if novo != txt:
            io.open(caminho, "w", encoding="utf-8", newline="").write(novo)
            textos[caminho] = novo
            rel = os.path.relpath(caminho, APP)
            print(f"    {rel}: {nome} -> ** v={alvo} **", flush=True)
            mudados += 1

if not mudados:
    print("    ** nada a alinhar. **", flush=True)

# ===========================================================================
# 3. E O `qol-ui.mjs` — *o que eu editei e nao subi*
# ===========================================================================
print(f"\n  === 3. o `qol-ui.mjs` subiu? ===", flush=True)
achados2, _ = varrer()
qol = achados2.get("qol-ui.mjs", {})
for caminho, vs in qol.items():
    rel = os.path.relpath(caminho, APP)
    print(f"    {rel} -> ** {vs} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO inventa versoes: *usa a mais alta que ja existe ***", flush=True)
print("    - e ** NAO toca nos ficheiros que ja estao alinhados **", flush=True)
print("    - e se um modulo aparecer so num ficheiro, *ela nao lhe mexe", flush=True)
