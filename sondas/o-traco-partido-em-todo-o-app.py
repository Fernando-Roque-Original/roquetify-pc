"""O `#116` — *o `”` colado ao travessao, em TODO o app.*

=============================================================================
O QUE ELE DISSE
=============================================================================
> ### ***"muitos textos do apps estao desalinhado emojis e etc ao final fazer um
> ### auditoria um por um para melhorar isso"***

***E o `#116` foi o primeiro: *`Roquetify —” música pública` — *o `”` e um `"`
mal codificado, *colado ao travessao.*

=============================================================================
E A CORRECCAO DE UM NAO E A CORRECCAO DE TODOS
=============================================================================
> ### ***"Corrigir o sitio que eu vi nao e corrigir o defeito — *e preciso
> ### **varrer** o app inteiro."***

***Esta sonda varre `index.html`, `src/*.js`, `src/*.mjs` e `styles.css`** — *e
lista **todas** as ocorrencias do padrao `—` seguido de `”` ou `"`.*

***E ela tambem procura a familia maior:** *aspas curvas onde o app quis dizer
aspas retas* — *porque e assim que estes defeitos nascem.*
"""
import io
import os
import re

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

EXTENSOES = (".html", ".js", ".mjs", ".css", ".webmanifest")

print("=" * 100, flush=True)
print("  O `#116` — O `”` COLADO AO TRAVESSAO, EM TODO O APP", flush=True)
print("=" * 100, flush=True)

arquivos = []
for raiz, pastas, nomes in os.walk(APP):
    pastas[:] = [p for p in pastas
                 if p not in ("node_modules", ".git", "backups", "sondas", "dist")]
    for nome in nomes:
        if nome.endswith(EXTENSOES):
            arquivos.append(os.path.join(raiz, nome))
arquivos.sort()

# ===========================================================================
# 1. O PADRAO EXACTO — *o travessao colado a uma aspa curva*
# ===========================================================================
print(f"\n  === 1. `—` seguido de aspa curva (o `#116`) ===", flush=True)
achados = 0
for caminho in arquivos:
    fonte = io.open(caminho, encoding="utf-8", errors="replace").read()
    for i, linha in enumerate(fonte.split("\n"), 1):
        if re.search(r"—[\u2018\u2019\u201c\u201d\u201e\u201f]", linha):
            achados += 1
            rel = os.path.relpath(caminho, APP)
            print(f"    ** {rel}:{i} **", flush=True)
            print(f"       {linha.strip()[:88]}", flush=True)
print(f"  ** {achados} ocorrencia(s) **", flush=True)

# ===========================================================================
# 2. A FAMILIA MAIOR — *as aspas curvas em texto que o app MOSTRA*
# ===========================================================================
# ***Cuidado: numa string JS as aspas curvas podem ser legitimas** — *se o texto
# for portugues, `“assim”` e certo.*
#
# > ### ***"Logo esta parte e um AVISO, *e nao uma lista de defeitos."***
# ===========================================================================
print(f"\n  === 2. e as aspas curvas em geral (AVISO, nao defeito) ===", flush=True)
por_arquivo = {}
for caminho in arquivos:
    rel = os.path.relpath(caminho, APP)
    if rel.startswith("test") or rel.startswith("sondas"):
        continue
    fonte = io.open(caminho, encoding="utf-8", errors="replace").read()
    n = len(re.findall(r"[\u201c\u201d]", fonte))
    if n:
        por_arquivo[rel] = n
for rel, n in sorted(por_arquivo.items(), key=lambda x: -x[1])[:8]:
    print(f"    {rel:34} {n:4} aspas curvas", flush=True)
print(f"  ** {sum(por_arquivo.values())} no total, em {len(por_arquivo)} ficheiro(s) **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - isto le TEXTO: *nao prova o que aparece no ecra*", flush=True)
print("    - e as aspas curvas do item 2 sao, na maioria, **legitimas** (texto em", flush=True)
print("      portugues) — *so o item 1 e defeito*", flush=True)
print("    - *** quem prova e o `document.title` lido no navegador ***", flush=True)
