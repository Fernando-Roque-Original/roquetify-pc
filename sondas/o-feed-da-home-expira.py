"""O `#2636` — *o feed da home passa a EXPIRAR.*

=============================================================================
O DEFEITO — *um so', *e confirmado*
=============================================================================
    ** `app.js` `L641` ** . `let homeLoaded = false;`
    ** `app.js` `L3096` ** `if (homeLoaded) { … return; }` *— *sai **sem buscar**
    ** `app.js` `L3132` ** `homeLoaded = true;` *— *e **nunca** volta a `false`

***Logo o feed e' buscado **uma vez na vida do processo** *— *e a home fica
congelada exactamente no que veio no arranque.***

=============================================================================
E O QUE EU **CORRIGI** EM MIM MESMO (`#2635`)
=============================================================================
***Eu tinha dito que o cache do SERVIDOR nao tinha tempo.*** *E' **falso**:*

    `server.mjs` `L89` ..... `const API_TTL = 5 * 60 * 1000;`
    `server.mjs` `L321` .... `function cachedValue(key, ttl = API_TTL) {`

*E o `trendingMusic` chama `cachedValue(key)` **sem** `ttl` *— *logo **herda os
`5` minutos**.*

> ### ***"E eu li a **chave** (`trending:20`) *e conclui sobre o **tempo** *— *e o
> ### tempo estava no **valor por omissao**, *que eu nao fui ver. *A **terceira**
> ### vez nesta sessao que leio uma peca e relato o mecanismo inteiro."***
>
> ### ***"E logo: *o **servidor nao precisa de ser tocado**. *O defeito e' **um
> ### guarda de cliente** — *e o `#2635` encolheu o trabalho de dois ficheiros
> ### para **um**."***

=============================================================================
A CORRECCAO — *hora, *nao um booleano eterno*
=============================================================================
    `let homeLoaded = false;`  ->  `let homeCarregadoEm = 0;` *(*um instante*)*
    `if (homeLoaded)` ......... ->  `if (!homeVencido())`
    `homeLoaded = true;` ...... ->  `homeCarregadoEm = Date.now();`

***E a JANELA tem de ser maior que os `5` min do servidor*** *— *senao o cliente
pede, *o servidor devolve o **mesmo**, *e o pedido foi **em vao**.*

    `JANELA_DO_FEED = 30 * 60 * 1000`

> ### ***"E a `#2635`: *e **digo** que os `30` min sao **escolha minha**, *nao
> ### medida: *eu **nao** medi o Spotify a mudar as seccoes, *logo **nao** afirmo
> ### que ele roda a cada `30` min. *O que eu **sei** e' que `30 > 5`, *que e' a
> ### condicao para o pedido nao ser em vao."***
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(RAIZ, "src", "app.js")

print("=" * 100, flush=True)
print("  O `#2636` — *o feed da home expira*", flush=True)
print("=" * 100, flush=True)

js = io.open(APP, encoding="utf-8").read()
print(f"\n  o `app.js`: {len(js)} caracteres", flush=True)

# ===========================================================================
# 1. A DECLARACAO
# ===========================================================================
ANTES_1 = "let homeLoaded = false;"
NOVO_1 = """// ===========================================================================
// O `#2636` — *e o feed da home passa a ter HORA, *nao um booleano eterno*
// ===========================================================================
// ***O defeito, *medido:*** *o `homeLoaded` nascia `false`, *virava `true` na
// primeira carga (`L3132`)* *e **nunca** voltava atras. *Logo o `renderHome`
// saia em `if (homeLoaded) return` *(`L3096`)* *para sempre* — *e a home ficava
// congelada no que veio no arranque. *E' o que o operador reportou:*
// *«nosso app atual nao atualiza as musicas em rotacao».*
//
// ***E eu tinha dito que o cache do SERVIDOR tambem nao expirava. *E' FALSO***
// *(`#2635`):* *o `API_TTL` e' `5 min` (`server.mjs` `L89`) *e o `cachedValue`
// (`L321`) usa-o por omissao. *O servidor **nao precisa de ser tocado**.
//
// > ### ***"E a JANELA tem de ser MAIOR que os `5 min` do servidor** — *senao o
// > ### cliente pede, *o servidor devolve o mesmo, *e o pedido foi **em vao**."***
//
// ***E os `30 min` sao ESCOLHA MINHA, *nao medida:*** *eu **nao** medi o Spotify
// a mudar de seccoes *— *logo **nao** afirmo que ele roda a cada `30 min`.
// *O que eu **sei** e' que `30 > 5`, *que e' a unica condicao que eu posso provar.
// ===========================================================================
const JANELA_DO_FEED = 30 * 60 * 1000;
/** Quando o feed foi carregado pela ultima vez. `0` = nunca. */
let homeCarregadoEm = 0;
/** O feed esta' velho o bastante para valer um pedido novo? */
function oFeedVenceu() {
  if (!homeCarregadoEm) return true;
  return Date.now() - homeCarregadoEm >= JANELA_DO_FEED;
}"""

n1 = js.count(ANTES_1)
print(f"\n  === 1. a declaracao ===", flush=True)
print(f"     ocorrencias: ** {n1} **", flush=True)
if n1 == 1:
    js = js.replace(ANTES_1, NOVO_1)
    print("     - `homeLoaded` -> `homeCarregadoEm` + `JANELA_DO_FEED` + `oFeedVenceu()`", flush=True)

# ===========================================================================
# 2. O GUARDA
# ===========================================================================
ANTES_2 = """  if (homeLoaded) {
    visiblePlayableTracks = homeTracks;
    updateFavoriteUI();
    return;
  }"""
NOVO_2 = """  // ***O `#2636`: *e aqui estava o defeito.***
  // *Antes era `if (homeLoaded) { … return; }` *— *e o `homeLoaded` nunca voltava
  // a `false`. *Agora a pergunta e' **«o feed venceu?»** *— *e enquanto nao
  // vencer, *a home usa o que ja' tem (instantaneo, *sem piscar); *quando vencer,
  // *busca de novo.
  if (!oFeedVenceu()) {
    visiblePlayableTracks = homeTracks;
    updateFavoriteUI();
    return;
  }"""
n2 = js.count(ANTES_2)
print(f"\n  === 2. o guarda ===", flush=True)
print(f"     ocorrencias: ** {n2} **", flush=True)
if n2 == 1:
    js = js.replace(ANTES_2, NOVO_2)
    print("     - `if (homeLoaded)` -> `if (!oFeedVenceu())`", flush=True)

# ===========================================================================
# 3. A MARCA
# ===========================================================================
ANTES_3 = "    homeLoaded = true;"
NOVO_3 = "    homeCarregadoEm = Date.now();   // ***O `#2636`: *a HORA da carga***"
n3 = js.count(ANTES_3)
print(f"\n  === 3. a marca ===", flush=True)
print(f"     ocorrencias: ** {n3} **", flush=True)
if n3 == 1:
    js = js.replace(ANTES_3, NOVO_3)
    print("     - `homeLoaded = true` -> `homeCarregadoEm = Date.now()`", flush=True)

bk = APP + ".antes-do-feed-expirar"
if not os.path.exists(bk):
    shutil.copy2(APP, bk)
    print(f"\n  copia: `{os.path.basename(bk)}`", flush=True)
io.open(APP, "w", encoding="utf-8", newline="").write(js)

# ===========================================================================
# A PROVA
# ===========================================================================
depois = io.open(APP, encoding="utf-8").read()
print("\n  === 4. a prova ===", flush=True)
print(f"     `let homeLoaded`: .................. ** {depois.count('let homeLoaded')} ** *(*tem de ser 0*)", flush=True)
print(f"     `homeLoaded = true`: ............... ** {depois.count('homeLoaded = true')} ** *(*tem de ser 0*)", flush=True)
print(f"     `homeLoaded` em codigo: ............ ** {len(re.findall(r'(?m)^.*[^/].*homeLoaded.*$', depois))} **", flush=True)
print(f"     `JANELA_DO_FEED = 30 * 60 * 1000`: . ** {'const JANELA_DO_FEED = 30 * 60 * 1000;' in depois} **", flush=True)
print(f"     `homeCarregadoEm = 0`: ............. ** {'let homeCarregadoEm = 0;' in depois} **", flush=True)
print(f"     `oFeedVenceu()` definida: .......... ** {'function oFeedVenceu()' in depois} **", flush=True)
print(f"     e chamada no guarda: ............... ** {'if (!oFeedVenceu())' in depois} **", flush=True)
print(f"     e a marca com `Date.now()`: ........ ** {'homeCarregadoEm = Date.now();' in depois} **", flush=True)
print(f"     `30 > 5` *(*a janela > o TTL*)*: ......... ** {30 * 60 * 1000 > 5 * 60 * 1000} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** NAO toquei no `server.mjs` *** *— *o `API_TTL` de `5` min ja' expira", flush=True)
print("    - e a janela do cliente e' **maior** que a do servidor *— *senao o pedido era em vao", flush=True)
print("    - e **digo** que os `30` min sao escolha, *nao medida", flush=True)
print("    - e o `if (homeLoading) return` **continua** *— *o guarda do duplo-pedido no boot fica", flush=True)
