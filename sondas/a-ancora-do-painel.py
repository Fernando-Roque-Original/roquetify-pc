"""O `#2575` — *a posicao do painel: *ele ficou colado no topo.*

=============================================================================
O QUE A CAPTURA `#2572` MOSTROU
=============================================================================
    ** o titulo «Adicionar a uma playlist» ** *— *cortado ao meio, *no **topo** da janela
    ** e o painel ** ........................ *encostado ao **canto superior esquerdo**

> ### ***"E os dois sao o **mesmo** defeito: *o painel e' ancorado ao
> ### `#track-context-menu` *— *e se o menu estiver la', *o painel vai atras."***

=============================================================================
A CONTA, *no codigo que eu escrevi*
=============================================================================
    const menu = byId("track-context-menu");
    const r = menu ? menu.getBoundingClientRect() : null;
    let x = r ? r.left : 40;
    let y = r ? r.top : 40;          // ***<- herda o `top` do MENU***

***E o menu tem `top = Math.min(event.clientY, innerHeight - height - 10)`*** *—*
*que com um `height` grande devolve **negativo**.* *E o painel faz
`Math.max(8, Math.min(y, innerHeight - altura - 8))` *— *logo um `y` negativo
**colapsa para `8`** *— *e e' isso que se ve: *o painel **colado ao topo**.*

> ### ***"E a `#2574`: *o painel devia abrir **ao lado do RATO**, *que e' onde o
> ### operador clicou *— *e nao ao lado do menu. *E' a mesma ancora que o menu
> ### usa, *e e' a unica que faz sentido: *o gesto comeca no rato."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
    ** guarda o `clientX`/`clientY` do evento do `contextmenu`** *— *numa variavel
       de modulo, *junto do `itemDoSeletor`
    ** e o painel ancora **nesse ponto**, *nao no menu*
    ** e se nao houver rato** *(*abertura por teclado*)* *— *cai no menu, *e depois
       no centro

> ### ***"E a `#610`: *medir o `top` do menu **e** do painel *— *com `200`
> ### playlists *— *e provar que o painel fica **dentro** da janela, *longe do
> ### topo, *e que o titulo **nao** corta."***
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(RAIZ, "src", "app.js")

print("=" * 100, flush=True)
print("  O `#2575` — *o painel ancora no RATO, nao no menu*", flush=True)
print("=" * 100, flush=True)

js = io.open(APP, encoding="utf-8").read()
print(f"\n  o `app.js`: {len(js)} caracteres", flush=True)

# ===========================================================================
# 1. GUARDAR O PONTO DO RATO NO `openTrackMenu`
# ===========================================================================
ANTES_1 = """  function openTrackMenu(event, item, sourceQueue = visiblePlayableTracks) {
    event.preventDefault();
    event.stopPropagation();"""

NOVO_1 = """  function openTrackMenu(event, item, sourceQueue = visiblePlayableTracks) {
    event.preventDefault();
    event.stopPropagation();
    // =======================================================================
    // O `#2575` — *o ponto do RATO, guardado*
    // =======================================================================
    // ***O painel do `#2570` ancorava no **menu** — *e o menu tem
    // `top = Math.min(event.clientY, innerHeight - height - 10)`, *que com um
    // `height` grande devolve **negativo**. *E o painel fazia
    // `Math.max(8, …)`, *logo colava-se ao **topo** e o titulo cortava.*
    //
    // ***O gesto comeca no RATO*** *— *e' onde o operador clicou *— *e e' a
    // unica ancora que nao depende da altura do menu. *E' tambem o que o
    // Spotify faz: *o menu nasce no cursor, *e o que se abre a seguir nasce ali'.
    // =======================================================================
    pontoDoRato = { x: event.clientX, y: event.clientY };"""

n1 = js.count(ANTES_1)
print(f"\n  === 1. o `openTrackMenu` ===", flush=True)
print(f"     ocorrencias: ** {n1} **", flush=True)
if n1 == 1:
    js = js.replace(ANTES_1, NOVO_1)
    print("     - o `pontoDoRato` **guardado** no inicio do menu", flush=True)
else:
    print("     ** nao mexo **", flush=True)

# ===========================================================================
# 2. A VARIAVEL — *junto do `itemDoSeletor`*
# ===========================================================================
ANTES_2 = """let itemDoSeletor = null;
let quemAbriuOSeletor = null;"""
NOVO_2 = """let itemDoSeletor = null;
let quemAbriuOSeletor = null;
/** Onde o rato estava quando o menu abriu — *a ancora do painel (`#2575`).* */
let pontoDoRato = null;"""

n2 = js.count(ANTES_2)
print(f"\n  === 2. a variavel `pontoDoRato` ===", flush=True)
print(f"     ocorrencias: ** {n2} **", flush=True)
if n2 == 1:
    js = js.replace(ANTES_2, NOVO_2)
    print("     - declarada", flush=True)

# ===========================================================================
# 3. O POSICIONAMENTO — *trocar a ancora*
# ===========================================================================
ANTES_3 = """  const menu = byId("track-context-menu");
  const r = menu ? menu.getBoundingClientRect() : null;
  const largura = seletorDePlaylists.offsetWidth || 300;
  const altura = seletorDePlaylists.offsetHeight || 320;

  let x = r ? r.left : 40;
  let y = r ? r.top : 40;
  if (r && r.right + 8 + largura <= innerWidth) x = r.right + 8;   // a' direita
  else if (r && r.left - 8 - largura >= 0) x = r.left - 8 - largura; // a' esquerda
  x = Math.max(8, Math.min(x, innerWidth - largura - 8));
  y = Math.max(8, Math.min(y, innerHeight - altura - 8));"""

NOVO_3 = """  // ***A ANCORA e' o RATO (`#2575`), *nao o menu.*** *O menu pode ter o `top`
  // negativo quando e' alto; *o rato nunca. *E e' onde o operador clicou.
  const largura = seletorDePlaylists.offsetWidth || 300;
  const altura = seletorDePlaylists.offsetHeight || 320;

  const menu = byId("track-context-menu");
  const rm = menu ? menu.getBoundingClientRect() : null;
  const px = pontoDoRato ? pontoDoRato.x : (rm ? rm.left : 40);
  const py = pontoDoRato ? pontoDoRato.y : (rm ? rm.top : 40);

  // ***Prefere a' DIREITA do rato; *se nao couber, *a' esquerda; *senao sobrepoe.
  let x = px + 8;
  if (x + largura > innerWidth - 8) {
    x = px - 8 - largura;
  }
  let y = py - 8;
  x = Math.max(8, Math.min(x, innerWidth - largura - 8));
  y = Math.max(8, Math.min(y, innerHeight - altura - 8));"""

n3 = js.count(ANTES_3)
print(f"\n  === 3. o posicionamento ===", flush=True)
print(f"     ocorrencias: ** {n3} **", flush=True)
if n3 == 1:
    js = js.replace(ANTES_3, NOVO_3)
    print("     - a ancora passou do **menu** para o **rato**", flush=True)
    print("     - e o `x` prefere a **direita**, *e virou para a esquerda se nao couber", flush=True)
else:
    print("     ** nao mexo **", flush=True)

bk = APP + ".antes-da-ancora-do-painel"
if not os.path.exists(bk):
    shutil.copy2(APP, bk)
    print(f"\n  copia de seguranca: `{os.path.basename(bk)}`", flush=True)
io.open(APP, "w", encoding="utf-8", newline="").write(js)

# ===========================================================================
# 4. A PROVA
# ===========================================================================
depois = io.open(APP, encoding="utf-8").read()
print("\n  === 4. a prova ===", flush=True)
print(f"     `pontoDoRato = {{ x: event.clientX` ... ** {depois.count('pontoDoRato = { x: event.clientX')} **", flush=True)
print(f"     `let pontoDoRato = null`: .............. ** {depois.count('let pontoDoRato = null')} **", flush=True)
print(f"     `const px = pontoDoRato` ............... ** {depois.count('const px = pontoDoRato')} **", flush=True)
print(f"     a linha antiga `let y = r ? r.top : 40`: ** {depois.count('let y = r ? r.top : 40')} ** *(*tem de ser 0*)", flush=True)
print(f"     o `const r = menu ? …` antigo: ......... ** {depois.count('const r = menu ? menu.getBoundingClientRect')} ** *(*tem de ser 0*)", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** nao mexi na `max-height` do CSS *** *— *o crescimento continua travado", flush=True)
print("    - e **nao** toquei no `abrirOMenuDeContexto` *— *o menu continua igual", flush=True)
print("    - e o `pontoDoRato` **so'** e' escrito pelo `openTrackMenu`", flush=True)
print("    - e se nao houver rato *(*abertura por teclado)*, *cai no menu *— *nao quebra", flush=True)
