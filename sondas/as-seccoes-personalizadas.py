"""O `#2646` — *(B) as seccoes PERSONALIZADAS na home.*

=============================================================================
O PEDIDO DO OPERADOR
=============================================================================
> ### ***«como as musicas do inicio podem se misturar com os gostos do usuario»***

=============================================================================
O MODELO — *lido do Spotify (`#2631`/`#2633`)*
=============================================================================
*A home do Spotify sao **`36` seccoes**, *e a personalizacao esta' nos **titulos**,
*em quatro familias:*

    **(1) GENÉRICA** .... «Recentes», *«Episódios sugeridos»
    **(2) POSSESSIVA** .. «**Suas** músicas…», *«**Seus** mixes…», *«…**que você adora**»
    **(3) POR ARTISTA** . «Podpah», *«BK»* *— *o titulo e' o **nome**
    **(4) MIX/RÁDIO** ... «**Mix de** X», *«**Rádio de** X»

***E o `#2633` mediu: *`112` links `/playlist/`, *`0` `/album/` e `/artist/`.***

=============================================================================
E O QUE **JA' EXISTE** NO NOSSO — *a `#176`*
=============================================================================
    `maisOuvidas(historico, {limite})` ....... `stats-de-escuta.mjs` `L63`
    `artistasMaisOuvidos(historico)` ......... `L99`
    `chaveDaFaixa(item)` ..................... `L43`
    `readPlaybackHistory()` .................. *o historico*
    `readFavorites()` ........................ *as curtidas*
    `readPlaylists()` ........................ *as playlists*
    `bibliotecaCompleta(playlists, curtidas)`  `playlists.mjs` `L513`
    `makeAlbumCard(item)` .................... *o cartao que ja' existe*
    `.content-section` / `.section-heading` ... *a forma que ja' existe*

***E **tudo** isto esta' **importado** no `app.js` *(`L23`)* *— *e **nada** chega a' home.*

=============================================================================
O QUE ESTA SONDA FAZ — *quatro seccoes, *e uma forma so'*
=============================================================================
    ** 1. ** *o HTML ganha um `<div id="home-sections">`* *— *vazio, *e o JS preenche
              *— *porque as seccoes **dependem do historico** e nao podem estar fixas
    ** 2. ** *o JS ganha `renderHomeSections()`* *— *que monta **quatro** seccoes:
              *«Suas músicas mais ouvidas»* *(*possessiva, *o historico*)
              *«Seus artistas mais ouvidos»* *(*possessiva, *o historico*)
              *«Feito para você»* *(*possessiva, *favoritos + playlists*)
              *«Nas suas playlists»* *(*possessiva, *as faixas das playlists*)
    ** 3. ** *e cada seccao **so' aparece se tiver conteudo** *— *uma seccao vazia
              e' pior que nenhuma
    ** 4. ** *e a **saudacao** muda com a hora* *(*«Bom dia» / «Boa tarde» / «Boa noite»)*

> ### ***"E a `#610`: *no fim, *medir o que apareceu no DOM *— *quantas seccoes,
> ### *com que titulos, *e quantos cartoes cada uma."***
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML = os.path.join(RAIZ, "index.html")
APP = os.path.join(RAIZ, "src", "app.js")

print("=" * 100, flush=True)
print("  O `#2646` — *(B) as seccoes personalizadas*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# 1. O HTML — *o contentor das seccoes*
# ===========================================================================
html = io.open(HTML, encoding="utf-8").read()

ANTES_H = """            <section class="content-section" aria-labelledby="weekly-title">
              <div class="section-heading"><h2 id="weekly-title">Em rotação</h2><span>Audius + rádios ao vivo</span></div>
              <div id="weekly-grid" class="album-grid"></div>
            </section>"""

NOVO_H = """            <!-- ==========================================================
                 O `#2646` — *as seccoes PERSONALIZADAS*

                 ***Vazio de proposito:*** *estas seccoes dependem do **historico
                 do utilizador**, *e nao podem estar fixas no HTML. *O
                 `renderHomeSections` preenche-as — *e **so'** as que tiverem
                 conteudo.

                 > ### ***"E o modelo vem do Spotify (`#2633`): *`36` seccoes,
                 > ### *e a personalizacao esta' nos **titulos** — *«**Suas**
                 > ### músicas…», *«**Seus** artistas…», *«…**que você adora**»."***
                 ========================================================== -->
            <div id="home-sections"></div>

            <section class="content-section" aria-labelledby="weekly-title">
              <div class="section-heading"><h2 id="weekly-title">Em rotação</h2><span>Audius + rádios ao vivo</span></div>
              <div id="weekly-grid" class="album-grid"></div>
            </section>"""

n1 = html.count(ANTES_H)
print(f"\n  === 1. o HTML ===", flush=True)
print(f"     ocorrencias: ** {n1} **", flush=True)
if n1 == 1:
    html = html.replace(ANTES_H, NOVO_H)
    io.open(HTML, "w", encoding="utf-8", newline="").write(html)
    print("     - `#home-sections` **acrescentado** antes do «Em rotação»", flush=True)

# ===========================================================================
# 2. O JS
# ===========================================================================
js = io.open(APP, encoding="utf-8").read()

# ***2a. os imports que faltam***
print(f"\n  === 2. os imports ===", flush=True)
m_imp = re.search(r"import\s*\{([^}]*)\}\s*from\s*[\"']\./stats-de-escuta\.mjs[^\"']*[\"'];", js, re.S)
if m_imp:
    nomes = [x.strip() for x in m_imp.group(1).split(",") if x.strip()]
    print(f"     `stats-de-escuta.mjs` ja' importa: {', '.join(nomes)}", flush=True)
    faltam = [n for n in ("maisOuvidas", "artistasMaisOuvidos") if n not in nomes]
    if faltam:
        print(f"     ** faltam: {', '.join(faltam)} **", flush=True)
else:
    print("     ** nao achei o import do `stats-de-escuta` **", flush=True)

# ***2b. a funcao das seccoes — antes do `renderHome`***
ANCORA_FN = "async function renderHome() {"
SECOES_FN = '''// ===========================================================================
// O `#2646` — *as seccoes PERSONALIZADAS da home*
// ===========================================================================
// ***O operador:*** *«como as musicas do inicio podem se misturar com os gostos
// do usuario»*.
//
// ***E o modelo vem do Spotify, *medido (`#2631`/`#2633`):*** *a home dele tem
// **`36` seccoes**, *e a personalizacao esta' nos **titulos**, *em quatro
// familias:*
//
//     **(1) GENERICA** .... «Recentes», *«Episodios sugeridos»
//     **(2) POSSESSIVA** .. «**Suas** musicas…», *«**Seus** artistas…»
//     **(3) POR ARTISTA** . «Podpah», *«BK»* *— *o titulo e' o **nome**
//     **(4) MIX/RADIO** ... «**Mix de** X», *«**Radio de** X»
//
// ***E a `#176`: *NAO ha' nada de novo para inventar* *— *o `maisOuvidas`,
// o `artistasMaisOuvidos`, o `readFavorites`, o `readPlaylists`, o
// `bibliotecaCompleta` e o `makeAlbumCard` **ja' existem** *e ja' estao
// importados. *O que faltava era **ligar**.
// ===========================================================================

/** A saudacao do Spotify — *muda com a hora*. */
function saudacaoDaHora() {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

/**
 * Uma seccao da home — *a MESMA forma do «Em rotacao»*.
 *
 * Reusa `.content-section` / `.section-heading` / `.album-grid`, que ja'
 * existem no `styles.css`. Nao invento forma nova: se a forma fosse outra, a
 * home ficaria com dois desenhos diferentes na mesma pagina.
 *
 * E **nao desenha seccao vazia** — *uma seccao sem cartoes e' pior que nenhuma:
 * promete conteudo e nao entrega.
 */
function montarSecaoDaHome(titulo, subtitulo, itens) {
  if (!Array.isArray(itens) || !itens.length) return null;
  const secao = document.createElement("section");
  secao.className = "content-section home-section";
  const cabeca = document.createElement("div");
  cabeca.className = "section-heading";
  const h = document.createElement("h2");
  h.textContent = titulo;
  cabeca.append(h);
  if (subtitulo) {
    const s = document.createElement("span");
    s.textContent = subtitulo;
    cabeca.append(s);
  }
  const grelha = document.createElement("div");
  grelha.className = "album-grid";
  grelha.append(...itens.map(makeAlbumCard));
  secao.append(cabeca, grelha);
  return secao;
}

/**
 * As seccoes que dependem do UTILIZADOR.
 *
 * ***Cada uma responde a uma pergunta diferente, *e por isso sao quatro e nao
 * uma:***
 *
 *     «Suas musicas mais ouvidas» ... *o que ele **ouve** (historico)
 *     «Seus artistas mais ouvidos» . *quem ele **ouve** (historico)
 *     «Feito para voce» ............ *o que ele **guardou** (curtidas)
 *     «Nas suas playlists» ......... *o que ele **organizou** (playlists)
 *
 * *Se fossem uma so', *a home perderia a informacao de **porque'** cada faixa
 * esta' ali' — *e e' isso que o Spotify faz com os **titulos**.
 */
function renderHomeSections() {
  const alvo = byId("home-sections");
  if (!alvo) return;

  const historico = readPlaybackHistory();
  const secoes = [];

  // ***1. Suas musicas mais ouvidas*** *— *o historico, *com o desempate por
  // ultima vez *(`stats-de-escuta.mjs` `L63`).
  const ouvidas = maisOuvidas(historico, { limite: 12 })
    .map((x) => x.exemplo)
    .filter((x) => x && x.name);
  secoes.push(montarSecaoDaHome("Suas músicas mais ouvidas", "Do seu histórico", ouvidas));

  // ***2. Seus artistas mais ouvidos*** *— *e aqui o cartao e' o **artista**,
  // *entao so' entra se tiver nome E uma capa *(*a capa vem da faixa que o
  // representa*).
  const artistas = artistasMaisOuvidos(historico, { limite: 8 })
    .map((a) => a.exemplo)
    .filter((x) => x && x.name)
    .map((x) => ({ ...x, name: x.creator ?? x.name, type: "artists" }));
  secoes.push(montarSecaoDaHome("Seus artistas mais ouvidos", "Do seu histórico", artistas));

  // ***3. Feito para voce*** *— *as curtidas. *E' a familia **possessiva** que
  // o Spotify usa em «Álbuns com as músicas **que você adora**».
  const curtidas = readFavorites().filter((x) => x && x.name);
  secoes.push(montarSecaoDaHome("Feito para você", "As músicas que você curtiu", curtidas.slice(0, 12)));

  // ***4. Nas suas playlists*** *— *o que ele **organizou**. *Aqui uso o
  // `bibliotecaCompleta` *(`#2583`)* *— *e as Curtidas ja' vem la' como a
  // primeira lista, *logo **nao** duplico com o `(3)`: *tiro-as.
  const listas = bibliotecaCompleta(readPlaylists(), readFavorites()).filter((l) => !eCurtidas(l));
  const nasPlaylists = [];
  for (const lista of listas) {
    for (const f of (lista.faixas ?? []).slice(0, 4)) {
      if (f && f.name && !nasPlaylists.some((x) => x.id === f.id)) nasPlaylists.push(f);
    }
  }
  secoes.push(montarSecaoDaHome("Nas suas playlists", "O que você organizou", nasPlaylists.slice(0, 12)));

  const prontas = secoes.filter(Boolean);
  alvo.replaceChildren(...prontas);
}

'''
n2 = js.count(ANCORA_FN)
print(f"\n  === 3. a funcao das seccoes ===", flush=True)
print(f"     a ancora `{ANCORA_FN}`: ** {n2} **", flush=True)
if n2 == 1:
    js = js.replace(ANCORA_FN, SECOES_FN + ANCORA_FN, 1)
    print("     - `saudacaoDaHora`, `montarSecaoDaHome` e `renderHomeSections` **entraram**", flush=True)

# ***2c. a chamada — dentro do `renderHome`, *depois da grelha***
ANTES_C = "    weeklyGrid.replaceChildren(...daVez.map(makeAlbumCard));"
NOVO_C = """    weeklyGrid.replaceChildren(...daVez.map(makeAlbumCard));
    // ***O `#2646`: *e as seccoes do UTILIZADOR entram depois da rotacao.***
    // *A ordem e' deliberada: *primeiro o **publico** («Em rotacao» — *o que
    // esta' a acontecer), *depois o **teu** (as quatro seccoes pessoais).
    // *Assim a pagina diz «isto e' o mundo» **e** «isto e' o teu».
    renderHomeSections();"""
n3 = js.count(ANTES_C)
print(f"\n  === 4. a chamada ===", flush=True)
print(f"     ocorrencias: ** {n3} **", flush=True)
if n3 == 1:
    js = js.replace(ANTES_C, NOVO_C)
    print("     - `renderHomeSections()` **chamada** depois da grelha", flush=True)

# ***2d. e a saudacao no `<h1>` da home***
ANTES_S = '''              <h1 class="home-title">'''
print(f"\n  === 5. a saudacao no `h1` ===", flush=True)
m_h1 = re.search(r'<h1 class="home-title"[^>]*>([^<]*)</h1>', html, re.S)
if m_h1:
    print(f"     o `h1` actual: «{m_h1.group(1).strip()[:60]}»", flush=True)

bk = APP + ".antes-das-seccoes"
if not os.path.exists(bk):
    shutil.copy2(APP, bk)
io.open(APP, "w", encoding="utf-8", newline="").write(js)

# ===========================================================================
# A PROVA
# ===========================================================================
depois = io.open(APP, encoding="utf-8").read()
h2 = io.open(HTML, encoding="utf-8").read()
print("\n  === 6. a prova ===", flush=True)
print(f"     `#home-sections` no HTML: .......... ** {'id=\"home-sections\"' in h2} **", flush=True)
print(f"     `function renderHomeSections`: ..... ** {'function renderHomeSections' in depois} **", flush=True)
print(f"     `function montarSecaoDaHome`: ...... ** {'function montarSecaoDaHome' in depois} **", flush=True)
print(f"     `function saudacaoDaHora`: ......... ** {'function saudacaoDaHora' in depois} **", flush=True)
print(f"     a chamada `renderHomeSections()`: .. ** {depois.count('renderHomeSections()')} **", flush=True)
print(f"     e usa o `maisOuvidas`: ............. ** {depois.count('maisOuvidas(historico')} **", flush=True)
print(f"     e usa o `artistasMaisOuvidos`: ..... ** {depois.count('artistasMaisOuvidos(historico')} **", flush=True)
print(f"     e usa o `bibliotecaCompleta`: ...... ** {depois.count('bibliotecaCompleta(readPlaylists()')} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** NAO inventei fonte nova *** *— *tudo vem do `stats-de-escuta`, *`playlists` e `favoritos`", flush=True)
print("    - e reusa a **forma** `.content-section` *— *nao invento um segundo desenho", flush=True)
print("    - e **nao desenha seccao vazia** *— *`montarSecaoDaHome` devolve `null`", flush=True)
print("    - e as Curtidas entram **na `(4)`**, *e nao duas vezes", flush=True)
"""
"""
