"""O `#2551` — *tira a bola do hover e poe o menu do botao direito no cartao.*

=============================================================================
O PEDIDO — *duas coisas*
=============================================================================
> ### ***«optar por retirar essa bola ao passar o dedo no card de musica e
> ### adicionar funcoes com o clique do botao direito do mouse e la ter o
> ### menuzinho dizendo curtir adicionar a playlist e etc»***

=============================================================================
E AS DUAS PECAS JA' EXISTEM — *o `#176` outra vez*
=============================================================================
***`(1)` O MENU DE CONTEXTO DAS FAIXAS JA' ESTA' FEITO:***

    `#track-context-menu` ......... *no `index.html` — *`position: fixed`, *`z=120`, *fundo `rgb(28,17,54)`*
    `abrirOMenuDeContexto(...)` ... *`app.js` `L2314` — *poe os filhos, *mostra, *mede, *da' o foco*
    `openTrackMenu(event, item)` .. *`app.js` `L2141` — ***monta as accoes***

***E as accoes, *lidas do ficheiro:***

    ** Ouvir agora ** ...................... *toca ja'*
    ** Tocar a seguir ** .................... *poe a seguir na fila*
    ** Adicionar à fila ** .................. *vai para o fim*
    ** Curtir (Músicas curtidas) ** ......... *<- o «**curtir**» que ele pediu*
    ** Remover das Músicas curtidas ** ...... *(*quando ja' esta' curtida*)*
    ** Adicionar a uma playlist nova ** ..... *<- o «**adicionar a playlist**»*
    ** Nova playlist com esta música ** ..... *(*o mesmo, *noutro caminho*)*
    ** Baixar para ouvir offline ** ......... *(*e «Remover download»*)*
    ** Tocar agora ** / ** Nova playlist ** / ** Minha playlist #N ** *(*submenu das playlists*)*

> ### ***"E o `#2550`: *e' tudo o que ele pediu — *«curtir», *«adicionar a
> ### playlist», *e «etc» — *e mais: *fila, *download. *Ja' **esta' escrito**."***
>
> ### ***"E o que **falta** e' uma coisa so': *o `.album-card` **nao** tem
> ### `contextmenu`.*** *Medido: *o `makeAlbumCard` (`L2329`) **nao** tem o
> ### listener, *e so' o `library-row` (`L2463`) *e o `playlist-card` (`L3015`)
> ### o tem."***
>
> ### ***"E o `#2550`: *e o mesmo vale para o `makeCard` *(`L2358`, *o de
> ### resultado de busca) — *que tambem nao tem."***

***`(2)` A BOLA — *e' o `.favorite-button`:***

    `styles.css` `L1302` ... `.album-card:hover .favorite-button { opacity: 1; transform: none; }`
    `styles.css` `L1299` ... *a regra base, *com `opacity: 0`*

> ### ***"E retirar a bola = **tirar o botao do cartao**, *nao escondê-lo mais:
> ### *o `#2547` deu-lhe o coracao, *e agora ele pede para o **tirar de la** e
> ### passar a funcao para o **menu**."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
    ** 1. ** *tira o `createFavoriteButton(item)` do `makeAlbumCard`* *— *e do `makeCard`
    ** 2. ** *liga o `contextmenu` ao cartao* *— *o `openTrackMenu(event, item)`

> ### ***"E o `#2547` NAO se perde: *o `createFavoriteButton` continua a existir
> ### *e continua usado — *so' deixa de ser posto **neste** cartao. *E o
> ### «Curtir (Músicas curtidas)» do menu faz o **mesmo** `toggleFavorite`."***
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_JS = os.path.join(RAIZ, "src", "app.js")

print("=" * 100, flush=True)
print("  O `#2551` — *fora a bola, dentro o menu*", flush=True)
print("=" * 100, flush=True)

texto = io.open(APP_JS, encoding="utf-8").read()
print(f"\n  o `app.js`: {len(texto)} caracteres", flush=True)

# ===========================================================================
# 1. O `makeAlbumCard` — tira a bola e poe o menu
# ===========================================================================
ANTES_ALBUM = """  const card = document.createElement("article");
  card.className = "album-card";
  card.append(artworkFor(item));
  if (item.streamUrl) card.append(createFavoriteButton(item));
  const copy = document.createElement("div");
  copy.className = "album-copy";"""

NOVO_ALBUM = """  const card = document.createElement("article");
  card.className = "album-card";
  card.append(artworkFor(item));
  // =========================================================================
  // O `#2551` — *a bola sai, o MENU entra*
  // =========================================================================
  // ***O operador:*** *«retirar essa bola ao passar o dedo no card de musica e
  // adicionar funcoes com o clique do botao direito do mouse»*.
  //
  // ***A bola era o `createFavoriteButton`*** *— *um circulo `44x44` de fundo
  // `rgb(245, 107, 168)` que aparecia no `:hover` (`styles.css` `L1302`).
  // *Sai daqui.*
  //
  // ***E o menu ja' existia*** *— *o `openTrackMenu` (`L2141`) monta **dez**
  // accoes: *Ouvir agora, *Tocar a seguir, *Adicionar à fila, *Curtir, *Remover
  // das curtidas, *Adicionar a uma playlist, *Nova playlist com esta música,
  // *Baixar para ouvir offline, *e as playlists do submenu.
  //
  // > ### ***"Faltava **liga-lo ao cartao** — *o `makeAlbumCard` nao tinha
  // > ### `contextmenu` nenhum. *Medido em 23/10/2026."***
  // =========================================================================
  card.addEventListener("contextmenu", (evento) => openTrackMenu(evento, item));
  const copy = document.createElement("div");
  copy.className = "album-copy";"""

n1 = texto.count(ANTES_ALBUM)
print(f"\n  === 1. o `makeAlbumCard` ===", flush=True)
print(f"     ocorrencias: ** {n1} **", flush=True)
if n1 == 1:
    texto = texto.replace(ANTES_ALBUM, NOVO_ALBUM)
    print(f"     - o `createFavoriteButton(item)` **saiu**", flush=True)
    print(f"     - o `contextmenu` -> `openTrackMenu` **entrou**", flush=True)
else:
    print(f"     ** esperava 1, *achei {n1} — *nao mexo neste **", flush=True)

# ===========================================================================
# 2. O `makeCard` — o de resultado de busca, *o mesmo tratamento*
# ===========================================================================
ANTES_CARD = """  const card = document.createElement("article");
  card.className = "result-card";
  card.dataset.itemId = item.id;
  card.append(artworkFor(item));
  if (item.streamUrl) card.append(createFavoriteButton(item));
"""

NOVO_CARD = """  const card = document.createElement("article");
  card.className = "result-card";
  card.dataset.itemId = item.id;
  card.append(artworkFor(item));
  // ***O `#2551` — *o mesmo tratamento do `makeAlbumCard`: *sem bola, com menu.***
  card.addEventListener("contextmenu", (evento) => openTrackMenu(evento, item));
"""

n2 = texto.count(ANTES_CARD)
print(f"\n  === 2. o `makeCard` *(*resultado de busca*) ===", flush=True)
print(f"     ocorrencias: ** {n2} **", flush=True)
if n2 == 1:
    texto = texto.replace(ANTES_CARD, NOVO_CARD)
    print(f"     - a bola **saiu** *e o `contextmenu` **entrou**", flush=True)
else:
    print(f"     ** esperava 1, *achei {n2} — *nao mexo neste **", flush=True)

bk = APP_JS + ".antes-do-menu-no-cartao"
if not os.path.exists(bk):
    shutil.copy2(APP_JS, bk)
    print(f"\n  copia de seguranca: `{os.path.basename(bk)}`", flush=True)
io.open(APP_JS, "w", encoding="utf-8", newline="").write(texto)
print(f"  ** ESCRITO ** — {len(io.open(APP_JS, encoding='utf-8').read())} caracteres", flush=True)

# ===========================================================================
# 3. A PROVA
# ===========================================================================
depois = io.open(APP_JS, encoding="utf-8").read()

def trecho(nome, tam=1500):
    m = re.search(r'function ' + nome + r'\(', depois)
    if not m:
        return ""
    return depois[m.start():m.start() + tam]

alb = trecho("makeAlbumCard")
crd = trecho("makeCard")

print("\n  === 3. a prova, *por funcao* ===", flush=True)
for nome, corpo in (("makeAlbumCard", alb), ("makeCard", crd)):
    print(f"     ** {nome} **", flush=True)
    print(f"        tem `createFavoriteButton`: ** {'createFavoriteButton' in corpo} ** *(*tem de ser False*)", flush=True)
    print(f"        tem `contextmenu`: .......... ** {'contextmenu' in corpo} ** *(*tem de ser True*)", flush=True)
    print(f"        tem `openTrackMenu`: ........ ** {'openTrackMenu' in corpo} **", flush=True)

print(f"\n     o `createFavoriteButton` ainda existe no ficheiro: ** {'function createFavoriteButton' in depois} **", flush=True)
print(f"     e ainda e' usado em: ** {depois.count('createFavoriteButton(item') + depois.count('createFavoriteButton(')-1} ** sitios", flush=True)
ofertas = len(re.findall(r'action\(\s*"', depois))
print(f"     e o `openTrackMenu` continua com ** {ofertas} ** accoes", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** so' os DOIS cartoes mudaram ** *— *`makeAlbumCard` *e `makeCard`", flush=True)
print("    - e **nao** mexi no `openTrackMenu` *— *as accoes ja' estavam feitas", flush=True)
print("    - e **nao** mexi no CSS *— *a regra do `:hover` fica, *mas sem botao para mostrar", flush=True)
print("    - e o `createFavoriteButton` **nao foi apagado** *— *pode continuar a servir noutro sitio", flush=True)
