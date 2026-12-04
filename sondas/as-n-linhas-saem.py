"""O `#2571` — *as N linhas saem, *com a indentacao CERTA.*

=============================================================================
O QUE A `#2570` FEZ *—* *e o que ela errou*
=============================================================================
***ENTROU:***

    ** o HTML do painel** *— *`#seletor-de-playlists`, *antes do `#track-context-menu`*
    ** o CSS** *— *com `max-height: min(52vh, 420px)` e as variaveis **do tema**
    ** a funcao `abrirOSeletorDePlaylists`** *— *antes do `openTrackMenu`*

***E NAO ENTROU:***

    ** o bloco das N linhas** *— *o `ocorrencias: ** 0 **`*

> ### ***"E a causa foi **minha**: *eu escrevi o `ANTES_JS` com **`4` espacos** de
> ### indentacao *e o ficheiro tem **`2`**. *Logo o `count` deu `0` — *e a sonda
> ### **parou**, *como devia, *em vez de forcar."***
>
> ### ***"E e' a `#610` a funcionar: *o `if n != 1: … raise` **impediu** uma
> ### substituicao errada. *Se eu tivesse usado `replace` sem contagem, *o bloco
> ### ficava la' e eu diria «feito»."***

=============================================================================
E O ESTADO FICOU **MEIO FEITO** *—* *e isso tem de ser dito*
=============================================================================
***O `#2570` escreveu o `app.js` com o **seletor** la' dentro *mas **sem** a accao
que o chama.*** *Logo:*

    ** o painel existe** *— *mas **ninguem o abre** *(*o menu ainda tem as N linhas*)*
    ** a `abrirOSeletorDePlaylists` existe** *— *e **nao e' chamada** por nada

***Isto **nao** e' um estado bom, *mas tambem **nao** parte nada:** *o menu
continua a funcionar como antes *(*as N linhas ainda estao la'`)* *— *so' que
agora ha' codigo morto.

> ### ***"E e' a `#107`: *o ficheiro foi escrito *e eu **nao** medi o resultado
> ### antes de dizer que entrou. *A sonda di-lo agora: *`0` ocorrencias."***

=============================================================================
O QUE ESTA SONDA FAZ — *o bloco, *com o texto lido do FICHEIRO*
=============================================================================
***Nao escreve o `ANTES` a mao*** *— *le'-o **do proprio ficheiro**, *pelos
marcadores de inicio e fim, *e substitui **por posicao.***

    ** inicio ** ... *`const gravadas = readPlaylists();`* *(`L2395`)*
    ** fim ** ...... *o `  }` que fecha o `else`* *— *identificado por **contagem
                       de chaves**, *nao por texto

> ### ***"E a `#176`: *o bloco **existe** no ficheiro — *nao preciso de o
> ### reescrever, *preciso de o **encontrar**."***
"""
import io
import os
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(RAIZ, "src", "app.js")

print("=" * 100, flush=True)
print("  O `#2571` — *as N linhas saem, *pela posicao*", flush=True)
print("=" * 100, flush=True)

js = io.open(APP, encoding="utf-8").read()
print(f"\n  o `app.js`: {len(js)} caracteres", flush=True)

# ===========================================================================
# 1. ACHAR O BLOCO PELO INICIO
# ===========================================================================
INICIO = "const gravadas = readPlaylists();\n  if (gravadas.length) {"
i = js.find(INICIO)
print(f"\n  === 1. o inicio do bloco ===", flush=True)
print(f"     na L{js[:i].count(chr(10)) + 1}   encontrado: ** {i != -1} **", flush=True)

if i == -1:
    print("\n  ** nao achei o inicio — *paro* **", flush=True)
    raise SystemExit(1)

# ===========================================================================
# 2. ACHAR O FIM *—* *pela contagem de chaves, *nao por texto*
# ===========================================================================
j = i
profundidade = 0
comecou = False
while j < len(js):
    if js[j] == "{":
        profundidade += 1
        comecou = True
    elif js[j] == "}":
        profundidade -= 1
        if comecou and profundidade == 0:
            j += 1
            break
    j += 1

bloco = js[i:j]
print(f"     o bloco tem ** {len(bloco)} ** caracteres, *ate' a L{js[:j].count(chr(10)) + 1}", flush=True)
print(f"     e fecha com: `{bloco[-30:].strip()}`", flush=True)

# ===========================================================================
# 3. O NOVO — *uma accao, *e o painel*
# ===========================================================================
NOVO = """// =======================================================================
    // O `#2571` — *UMA accao, e o painel*
    // =======================================================================
    // ***O operador:*** *«era para aparecer adicionar a uma playlist existentes e
    // ai sim abri um gui com as playlists que ela pode entrar ... caso o usuario
    // tivesse inumeras playlist essa guia ia aumentar pra baixo infinitas vezes»*.
    //
    // ***Antes eram N linhas*** *— *uma por playlist — *e o `abrirOMenuDeContexto`
    // calcula `height = clicaveis * 42 + separadores * 9 + 12`, *linear em N.*
    // *MEDIDO (`#2569`):* *`N=30` dava **`1619`** px com o topo a **`-595`** *—
    // fora do ecra; *`N=100` dava **`4559`** px.*
    //
    // ***E havia um segundo defeito:*** *`if (jaTem) continue` fazia a playlist
    // que **ja' tem** a faixa **desaparecer** *— *em vez de aparecer marcada.
    // *O sinal de que a accao funcionou era o mesmo de que a playlist nao existe.*
    //
    // > ### ***"E o painel **para** de crescer: *`max-height: min(52vh, 420px)`
    // > ### com scroll interno, *busca a partir de `8` playlists, *e o «ja' tem»
    // > ### como **estado**."***
    // =======================================================================
    actions.push(separator());
    actions.push(action("Adicionar a uma playlist", () => abrirOSeletorDePlaylists(item)));
    if (!readPlaylists().length) {
      actions.push(action("Nova playlist com esta música", () => criarListaCom(item), true));
    }"""

saida = js[:i] + NOVO + js[j:]

bk = APP + ".antes-das-n-linhas"
if not os.path.exists(bk):
    shutil.copy2(APP, bk)
    print(f"\n  copia de seguranca: `{os.path.basename(bk)}`", flush=True)
io.open(APP, "w", encoding="utf-8", newline="").write(saida)
print(f"  ** ESCRITO ** — {len(js)} -> {len(saida)} caracteres", flush=True)

# ===========================================================================
# 4. A PROVA
# ===========================================================================
depois = io.open(APP, encoding="utf-8").read()
print("\n  === 4. a prova ===", flush=True)
print(f"     `const gravadas = readPlaylists()` ainda existe: ** {depois.count('const gravadas = readPlaylists()')} ** *(*tem de ser 0*)", flush=True)
print(f"     `if (jaTem) continue`: ....................... ** {depois.count('if (jaTem) continue')} ** *(*tem de ser 0*)", flush=True)
print(f"     `Adicionar a ${{lista.nome}}`: ................. ** {depois.count('Adicionar a ${lista.nome}')} ** *(*tem de ser 0*)", flush=True)
print(f"     `Adicionar a uma playlist` (a accao nova): ... ** {depois.count(chr(34) + 'Adicionar a uma playlist' + chr(34))} **", flush=True)
print(f"     `abrirOSeletorDePlaylists(item)` chamada: ... ** {depois.count('abrirOSeletorDePlaylists(item)')} **", flush=True)
print(f"     `function abrirOSeletorDePlaylists` definida: ** {depois.count('function abrirOSeletorDePlaylists')} **", flush=True)
print(f"     `function criarListaCom` ainda la': ......... ** {depois.count('function criarListaCom')} **", flush=True)
print(f"     `function openTrackMenu`: .................... ** {depois.count('function openTrackMenu')} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** o bloco foi achado por POSICAO e por CONTAGEM DE CHAVES *** *— *nao por texto copiado a mao", flush=True)
print("    - e o `criarListaCom` **continua** *— *so' deixou de ser chamado quando **ha'** playlists", flush=True)
print("    - e **nao** toquei no `openTrackMenu` *nem no `abrirOMenuDeContexto`", flush=True)
print("    - e ha' copia `app.js.antes-das-n-linhas`", flush=True)
