"""O `#2407` — *os SVG do Spotify, *extraidos pelo REA.*

=============================================================================
E O PEDIDO DO OPERADOR
=============================================================================
> ### ***"voce consegue somente usar rea ghidra hooper ida no spotify e
> ### conseguir os parametros dos svg e como eles comportam com alinhamento
> ### e trazer ... para nos"***

=============================================================================
O QUE O REA JA DEU — *e medido*
=============================================================================
***`rea analyze-web-bundle` sobre o CDP do Spotify (`9222`):***

    ** alvo ** ......... `https://xpui.app.spotify.com/index.html`
    ** scripts ** ...... ** `82` ** observados, *`82` analisados, *`0` falhas
    ** nos de AST ** ... ** `1.096.993` **
    ** fonte ** ........ *`82` artefactos, *todos com `text_available`, ***`3,6` MB**
    ** completude ** ... `status: complete`

> ### ***"E o `#2408`: *e o REA **nao** executa o JavaScript — *observa e
> ### analisa estaticamente. *Logo os SVG tem de sair do **texto** dos scripts."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
***Le o `spotify-bundle.json` *— *que tem os `82` artefactos com `text_available`
— *e procura os **`viewBox`** no texto de cada um.***

*O `text_available` diz que o texto **foi capturado**, *mas o JSON que eu guardei
nao tem o campo `text` *— *so' o `sha256` e os `bytes`. *Logo o proximo passo e'
saber **onde** o REA guarda o texto.*

> ### ***"E a `#610`: *nao presumir que o texto esta no ficheiro que eu guardei —
> ### *procurar primeiro."***
"""
import io
import json
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FICHEIRO = os.path.join(os.path.dirname(RAIZ), "backups", "rea", "spotify-bundle.json")

print("=" * 100, flush=True)
print("  O `#2407` — *os SVG do Spotify, *vistos pelo REA*", flush=True)
print("=" * 100, flush=True)

with io.open(FICHEIRO, encoding="utf-8-sig") as f:
    bruto = f.read()
print(f"  o ficheiro: {len(bruto)} caracteres", flush=True)

d = json.loads(bruto)
arts = d["normalized_result"]["capture"]["source_artifacts"]

# ===========================================================================
# 1. O TEXTO ESTA NO FICHEIRO?
# ===========================================================================
print("\n  === 1. o texto dos scripts esta neste ficheiro? ===", flush=True)
temViewBox = bruto.count("viewBox")
temSvg = bruto.count("<svg")
temPath = bruto.count("<path")
print(f"     `viewBox` no ficheiro ....... ** {temViewBox} **", flush=True)
print(f"     `<svg` no ficheiro .......... ** {temSvg} **", flush=True)
print(f"     `<path` no ficheiro ......... ** {temPath} **", flush=True)

if temViewBox == 0 and temSvg == 0:
    print("     ** o texto NAO esta neste ficheiro ** — *so' os hashes e os tamanhos*", flush=True)
    print("     *logo o REA guarda o texto **noutro sitio** (cache ou bundle Evidence).*", flush=True)

# ===========================================================================
# 2. OS 82 URLS — *para se ver de onde vem cada chunk*
# ===========================================================================
print("\n  === 2. os scripts, *por tamanho* ===", flush=True)
for a in sorted(arts, key=lambda x: -x.get("bytes", 0))[:12]:
    nome = a.get("url", "(sem url)")
    print(f"     {str(a.get('bytes')).rjust(9)} bytes   {str(nome)[-58:]}", flush=True)

print("\n  === 3. e ha URL em todos? ===", flush=True)
comUrl = sum(1 for a in arts if a.get("url"))
print(f"     com `url`: ** {comUrl} ** de {len(arts)}", flush=True)

# ===========================================================================
# 3. ONDE ESTARA O TEXTO — *procurar a cache do REA*
# ===========================================================================
print("\n  === 4. a cache do REA, *onde ele guarda o que captura* ===", flush=True)
candidatos = [
    os.path.join(os.environ.get("USERPROFILE", ""), ".rea"),
    os.path.join(os.environ.get("USERPROFILE", ""), ".cache", "rea"),
    os.path.join(os.environ.get("LOCALAPPDATA", ""), "rea"),
    os.path.join(os.environ.get("TEMP", ""), "rea"),
]
for c in candidatos:
    existe = os.path.isdir(c)
    print(f"     {c}  ->  ** {'EXISTE' if existe else 'nao existe'} **", flush=True)
    if existe:
        try:
            for nome in os.listdir(c)[:12]:
                p = os.path.join(c, nome)
                tam = os.path.getsize(p) if os.path.isfile(p) else 0
                print(f"          {nome}  {tam} bytes", flush=True)
        except Exception as e:
            print(f"          (nao consegui listar: {type(e).__name__})", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO julga: *conta ocorrencias e lista caminhos ***", flush=True)
print("    - e se o texto nao estiver no ficheiro, *di-lo* *— *nao inventa SVG", flush=True)
