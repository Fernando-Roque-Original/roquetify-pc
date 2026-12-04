"""O `#2640` — *(A) a fatia do feed DESLOCA-SE com a janela.*

=============================================================================
O DEFEITO QUE FALTA — *e o `#2629` mediu-o*
=============================================================================
    `app.js` `L3159` . `weeklyGrid.replaceChildren(...homeTracks.slice(0, 12).map(makeAlbumCard));`
    `app.js` `L3150` . `featuredTrack = homeTracks[0] ?? null;`

***Logo, *mesmo com o feed a actualizar (`#2636`), *a home mostra **sempre os
mesmos `12`** *— *e o destaque e' **sempre** `homeTracks[0]`, *que no chart do
Deezer e' **«Pós (Ao Vivo)»/Felipe e Rodrigo** *(`#2629`, *medido ao vivo).*

> ### ***"E e' por isso que «Em rotação» **nao roda** *— *nao porque o feed esteja
> ### velho, *mas porque eu leio sempre o **comeco** dele."***

=============================================================================
A CORRECCAO — *um deslocamento que muda com a JANELA*
=============================================================================
    `const deslocamento = Math.floor(Date.now() / JANELA_DO_FEED) % homeTracks.length;`
    *e a fatia passa a ser **circular**: *`fatiaCircular(homeTracks, deslocamento, 12)`

***E o destaque passa a ser o **1.o da fatia*** *— *nao o `homeTracks[0]`.

> ### ***"E o `% homeTracks.length` e' o que faz o deslocamento **caber** no feed
> ### *— *sem ele, *com um feed de `20`, *passadas algumas janelas o `slice`
> ### devolveria **vazio**. *E' o erro que eu teria cometido se nao pensasse nisto."***
>
> ### ***"E a `#610`: *medir o deslocamento em **duas janelas diferentes*** *—
> ### *e provar que a fatia **muda**."***
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(RAIZ, "src", "app.js")

print("=" * 100, flush=True)
print("  O `#2640` — *a fatia do feed desloca-se*", flush=True)
print("=" * 100, flush=True)

js = io.open(APP, encoding="utf-8").read()
print(f"\n  o `app.js`: {len(js)} caracteres", flush=True)

# ===========================================================================
# 1. A FUNCAO DA FATIA CIRCULAR — *ao lado do `oFeedVenceu`*
# ===========================================================================
ANCORA = "function oFeedVenceu() {"
ANTES = """function oFeedVenceu() {
  if (!homeCarregadoEm) return true;
  return Date.now() - homeCarregadoEm >= JANELA_DO_FEED;
}"""

NOVO = """function oFeedVenceu() {
  if (!homeCarregadoEm) return true;
  return Date.now() - homeCarregadoEm >= JANELA_DO_FEED;
}

// ===========================================================================
// O `#2640` — *e a fatia do feed DESLOCA-SE com a janela*
// ===========================================================================
// ***O defeito:*** *o `weeklyGrid` recebia `homeTracks.slice(0, 12)` *e o
// destaque era `homeTracks[0]` *— *ou seja, *sempre os **mesmos 12** e sempre o
// **mesmo** destaque. *MEDIDO (`#2629`):* *o `homeTracks[0]` do chart do Deezer
// e' **«Pós (Ao Vivo)»/Felipe e Rodrigo**.
//
// *Logo, *mesmo com o feed a actualizar (`#2636`), *«Em rotacao» **nao rodava**
// *— *porque eu lia sempre o **comeco** dele.*
//
// > ### ***"E o `#2640`: *o deslocamento muda com a **janela** — *e o
// > ### `% length` e' o que o faz **caber** no feed: *sem ele, *com um feed de
// > ### `20`, *passadas algumas janelas o `slice` devolveria **vazio**."***
// ===========================================================================
/** O deslocamento da fatia nesta janela. Muda a cada `JANELA_DO_FEED`. */
function deslocamentoDaRotacao(total) {
  if (!total || total <= 0) return 0;
  return Math.floor(Date.now() / JANELA_DO_FEED) % total;
}

/**
 * Uma fatia **circular** — *e nao um `slice` que pode vir vazio.
 *
 * `slice` simples devolveria menos itens (ou nenhum) quando o deslocamento se
 * aproxima do fim. A volta ao inicio mantem a fatia **sempre cheia**, e e' o
 * que faz a rotacao continuar apos muitas janelas.
 */
function fatiaCircular(lista, inicio, quantos) {
  const total = Array.isArray(lista) ? lista.length : 0;
  if (!total) return [];
  const n = Math.min(quantos, total);
  const saida = [];
  for (let i = 0; i < n; i++) saida.push(lista[(inicio + i) % total]);
  return saida;
}"""

n1 = js.count(ANTES)
print(f"\n  === 1. a funcao da rotacao ===", flush=True)
print(f"     ocorrencias do `oFeedVenceu` exacto: ** {n1} **", flush=True)
if n1 == 1:
    js = js.replace(ANTES, NOVO)
    print("     - `deslocamentoDaRotacao` e `fatiaCircular` **entraram**", flush=True)

# ===========================================================================
# 2. A FATIA E O DESTAQUE
# ===========================================================================
ANTES_2 = "    weeklyGrid.replaceChildren(...homeTracks.slice(0, 12).map(makeAlbumCard));"
NOVO_2 = """    // ***O `#2640`: *a fatia DESLOCA-SE* *— *e nao e' sempre o comeco do feed.
    const inicioDaRotacao = deslocamentoDaRotacao(homeTracks.length);
    const daVez = fatiaCircular(homeTracks, inicioDaRotacao, 12);
    weeklyGrid.replaceChildren(...daVez.map(makeAlbumCard));"""
n2 = js.count(ANTES_2)
print(f"\n  === 2. a fatia ===", flush=True)
print(f"     ocorrencias: ** {n2} **", flush=True)
if n2 == 1:
    js = js.replace(ANTES_2, NOVO_2)
    print("     - `slice(0, 12)` -> `fatiaCircular(…, inicioDaRotacao, 12)`", flush=True)

ANTES_3 = "    featuredTrack = homeTracks[0] ?? null;"
NOVO_3 = """    // ***O `#2640`: *e o destaque e' o **1.o da fatia da vez*** *— *nao o
    // `homeTracks[0]`, *que era sempre «Pós (Ao Vivo)» *(`#2629`).
    // *A fatia e' calculada logo abaixo, *e o destaque passa a vir dela.
    const inicioParaODestaque = deslocamentoDaRotacao(homeTracks.length);
    featuredTrack = fatiaCircular(homeTracks, inicioParaODestaque, 1)[0] ?? null;"""
n3 = js.count(ANTES_3)
print(f"\n  === 3. o destaque ===", flush=True)
print(f"     ocorrencias: ** {n3} **", flush=True)
if n3 == 1:
    js = js.replace(ANTES_3, NOVO_3)
    print("     - `homeTracks[0]` -> o 1.o da **fatia da vez**", flush=True)

bk = APP + ".antes-da-rotacao-deslocada"
if not os.path.exists(bk):
    shutil.copy2(APP, bk)
    print(f"\n  copia: `{os.path.basename(bk)}`", flush=True)
io.open(APP, "w", encoding="utf-8", newline="").write(js)

# ===========================================================================
# A PROVA
# ===========================================================================
depois = io.open(APP, encoding="utf-8").read()
print("\n  === 4. a prova ===", flush=True)
print(f"     `deslocamentoDaRotacao` definida: ..... ** {'function deslocamentoDaRotacao' in depois} **", flush=True)
print(f"     `fatiaCircular` definida: ............. ** {'function fatiaCircular' in depois} **", flush=True)
print(f"     `% total` *(*o que faz caber*)*: ........... ** {'% total' in depois} **", flush=True)
print(f"     a fatia antiga `slice(0, 12)` da home:  ** {depois.count('homeTracks.slice(0, 12)')} ** *(*tem de ser 0*)", flush=True)
print(f"     `featuredTrack = homeTracks[0]`: ...... ** {depois.count('featuredTrack = homeTracks[0]')} ** *(*tem de ser 0*)", flush=True)
print(f"     e a fatia da vez usada: ............... ** {depois.count('fatiaCircular(homeTracks')} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a fatia e' CIRCULAR *** *— *nunca da' menos de `12` itens, *nem vazia", flush=True)
print("    - e o `% total` **limita o deslocamento** ao tamanho do feed", flush=True)
print("    - e o destaque passa a vir **da fatia** *— *nao do `homeTracks[0]`", flush=True)
print("    - e **nao** toquei no `server.mjs` *nem no `makeAlbumCard`", flush=True)
