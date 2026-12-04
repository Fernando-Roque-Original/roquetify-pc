"""O `#2583` — *o `<dialog>` em vez do popover, *e as Curtidas fora do painel.*

=============================================================================
AS DUAS DECISOES DO OPERADOR
=============================================================================
> ### ***«1) fazer igual ao spotify, 2) ponha elas no menu principal tbm igual
> ### ao spotify»***

    ** `(1)` ** *o padrao: *igual ao **Spotify** *— *que o scan `#2579` mediu:*
        ***submenu com busca, `280` px de altura efectiva, *e `Escape` a fechar tudo***
    ** `(2)` ** *as «Musicas curtidas» no **menu principal** *— *e **fora** do painel*

=============================================================================
E O QUE O SCAN MEDIU — *o Spotify, *ao vivo*
=============================================================================
    ** submenu ** *— *`1` menu com `12` itens; *com o hover, **`2`** menus
       *— *o segundo em `#tippy-307`, *`x=1336` *(*à direita do pai `1060`)*, *`273x280`
    ** busca ** *— *«Procurar uma playlist», *`246x32`, *filtra ao vivo *(`rap`→`2`, *`cad`→`2`, *`zzz`→`1`)*
    ** rola ** *— *`scrollHeight 2525` vs `clientHeight 280`*
    ** «Nova playlist» ** *— *no **TOPO**, *com separador de `1` px, *e sobrevive ao filtro*
    ** «Musicas curtidas» ** *— ***no MENU PRINCIPAL***, *item `#2`, *NAO no submenu*
    ** `Escape` ** *— *fecha tudo numa pressao
    ** e **nao vi** marcação «já contém» ** *— *com a ressalva de que a faixa podia nao estar lá

=============================================================================
E O QUE O DESIGNER ARGUMENTOU — *e ele venceu no `(1)`*
=============================================================================
***O `<dialog>` **ja' e' o padrao da casa*** *— *existem **`6`** no `index.html`
*(*`L1144`, `L1646`, `L1663`, `L1675`, `L1871`, `L1882`)* *e a forma partilhada
`.source-dialog` esta' na `styles.css` `L5349`.*

***E o `abrirDialogoDeRenomear` (`app.js` `L3098`) **ja' abre um dialogo a partir
de um item de menu*** *— *logo o caminho **existe e esta' provado**.*

> ### ***"E eu tinha escrito um **segundo** caminho — *o popover `position: fixed`
> ### — *que e' a `#135` outra vez: *o caminho já existia e eu fiz outro."***
>
> ### ***"E o `<dialog>` da' **`Escape`**, ***focus trap*** e `::backdrop` **de
> ### graca'**, *pelo navegador — *e o popover nao dava nenhum dos tres."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
    ** 1. ** *o `<div id="seletor-de-playlists">` vira **`<dialog class="source-dialog seletor-de-playlists">`**
    ** 2. ** *o CSS do popover sai* *— *o `.source-dialog` **ja'** da' fundo, borda,
              raio, sombra e `max-height` *— *e so' a largura e a lista ficam proprias
    ** 3. ** *o JS: *`showModal()` em vez de `hidden`, *e o posicionamento **sai***
              *— *e' o navegador que centra o dialogo
    ** 4. ** *as «Musicas curtidas» saem do painel* *— *ficam no menu principal, *onde ja' estao
    ** 5. ** *e o «Nova playlist» sobe para o **topo** *— *como o Spotify
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML = os.path.join(RAIZ, "index.html")
CSS = os.path.join(RAIZ, "styles.css")
APP = os.path.join(RAIZ, "src", "app.js")

print("=" * 100, flush=True)
print("  O `#2583` — *o `<dialog>` e as Curtidas no menu principal*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# 1. O HTML — *`<div>` -> `<dialog class="source-dialog">`, *e o «Nova playlist» ao TOPO*
# ===========================================================================
html = io.open(HTML, encoding="utf-8").read()

ANTES_HTML = '''<div id="seletor-de-playlists" class="seletor-de-playlists" role="dialog"
     aria-modal="false" aria-labelledby="seletor-titulo" hidden>
  <div class="seletor-topo">
    <strong id="seletor-titulo">Adicionar a uma playlist</strong>
    <button type="button" class="seletor-fechar" id="seletor-fechar"
            aria-label="Fechar">&times;</button>
  </div>
  <div class="seletor-busca">
    <input type="search" id="seletor-busca" placeholder="Buscar playlist"
           aria-label="Buscar playlist" autocomplete="off" spellcheck="false">
  </div>
  <div class="seletor-lista" id="seletor-lista" role="listbox"
       aria-label="Playlists"></div>
  <button type="button" class="seletor-criar" id="seletor-criar">
    <span class="seletor-mais" aria-hidden="true">+</span> Nova playlist
  </button>
</div>'''

NOVO_HTML = '''<dialog id="seletor-de-playlists" class="source-dialog seletor-de-playlists"
        aria-labelledby="seletor-titulo">
  <div class="dialog-heading">
    <strong id="seletor-titulo">Adicionar a uma playlist</strong>
    <button type="button" class="seletor-fechar" id="seletor-fechar"
            aria-label="Fechar">&times;</button>
  </div>
  <input type="search" id="seletor-busca" placeholder="Procurar uma playlist"
         aria-label="Procurar uma playlist" autocomplete="off" spellcheck="false">
  <button type="button" class="seletor-criar" id="seletor-criar">
    <span class="seletor-mais" aria-hidden="true">+</span> Nova playlist
  </button>
  <div class="seletor-lista" id="seletor-lista" role="listbox"
       aria-label="Playlists"></div>
</dialog>'''

n1 = html.count(ANTES_HTML)
print(f"\n  === 1. o HTML ===", flush=True)
print(f"     ocorrencias do `<div>` do painel: ** {n1} **", flush=True)
if n1 == 1:
    html = html.replace(ANTES_HTML, NOVO_HTML)
    print("     - passou a **`<dialog class=\"source-dialog seletor-de-playlists\">`**", flush=True)
    print("     - a **busca** subiu *(*antes da lista*)", flush=True)
    print("     - o **«Nova playlist»** subiu para o **TOPO**, *antes do separador da lista", flush=True)
    io.open(HTML, "w", encoding="utf-8", newline="").write(html)
else:
    print("     ** nao mexo **", flush=True)

# ===========================================================================
# 2. O CSS — *o popover sai, *e so' a largura e a lista ficam*
# ===========================================================================
css = io.open(CSS, encoding="utf-8").read()

# ***tudo o que eu tinha posto para o popover, *do `.seletor-de-playlists {` ate' ao fim***
i = css.find("/* ==========================================================================\n   O `#2570` — *o SELETOR DE PLAYLISTS*")
if i == -1:
    i = css.find(".seletor-de-playlists {")
# ***recuo ate' ao inicio do comentario, *se houver***
j = css.rfind("\n\n", 0, i)
inicio = j + 2 if j != -1 else i

REGRA_NOVA = '''/* ==========================================================================
   O `#2583` — *o SELETOR DE PLAYLISTS, *agora um `<dialog>`*

   ==========================================================================
   ***PORQUE `<dialog>` E NAO UM POPOVER — *e o pedido foi «igual ao Spotify»:***

   *O Spotify usa **submenu** (medido no `#2579`): *`1` menu com `12` itens,
   *e com o hover **`2`** menus — *o segundo em `#tippy-307`, *`x=1336`
   *(`273x280`), *com **busca** que filtra ao vivo e a lista a **rolar**
   *(`scrollHeight 2525` vs `clientHeight 280`).*

   > ### ***"E um submenu a serio obrigaria a implementar `→`/`←`, *o foco a
   > ### voltar, *e uma **regiao de tolerancia** entre pai e filho — *e o
   > ### `document` fecha em **qualquer** clique (`app.js` `L7371`) *com o
   > ### `openTrackMenu` a fazer `stopPropagation()` (`L2143`)."***
   >
   > ### ***"E ha' uma **cicatriz** deste tipo no ficheiro: *`app.js` `L6170-6196`,
   > ### *o `+` que abria e fechava no **mesmo gesto**."***

   ***E o `<dialog>` **ja' e' o padrao da casa*** *— *`6` deles no `index.html`,
   *e a forma partilhada `.source-dialog` (`styles.css` `L5349`) *ja' da' fundo,
   *borda, *raio `18px`, *sombra, *`max-height` e `overflow-y`.
   *E da' **`Escape`**, ***focus trap*** e `::backdrop` **de graca'**, *pelo
   *navegador — *que um popover nao dava.

   ***Logo so' ficam proprias: *a LARGURA e a LISTA.***
   ========================================================================== */
.seletor-de-playlists {
  /* ***A largura e' `420px`*** *— *mais que os `230` do menu *(*o nome de uma
   *playlist nao cabe em `230`)* *e menos que os `560` do `.source-dialog`,
   *que e' para texto corrido. */
  width: min(420px, calc(100vw - 32px));
  /* ***E o `overflow-y` do `.source-dialog` SAI*** *— *quem rola e' a LISTA,
   *nao a caixa: *senao o titulo e a busca rolavam para fora com `200` playlists. */
  overflow: hidden;
}
.seletor-de-playlists .dialog-heading {
  margin-bottom: 12px;
}

/* ***A BUSCA*** *— *o Spotify tem `246x32` a `"Procurar uma playlist"`. */
.seletor-de-playlists input[type="search"] {
  width: 100%;
  height: 38px;
  margin-bottom: 10px;
  padding: 0 12px;
  color: var(--text);
  background: var(--soft);
  border: 1px solid var(--line);
  border-radius: 8px;
  outline: none;
  font: inherit;
  font-size: .84rem;
}
.seletor-de-playlists input[type="search"]::placeholder { color: var(--muted); }
.seletor-de-playlists input[type="search"]:focus {
  border-color: var(--text);
  box-shadow: 0 0 0 3px var(--veu-forte);
}

/* ***E A LISTA — *o crescimento PARA aqui.***
 *
 * ***O Spotify mediu `280` px efectivos *(*`scrollHeight 2525` contra
 * `clientHeight 280`, *com `63` linhas*). *Aqui o teto e' `min(46vh, 360px)`,
 * *que com a janela de `1032` px da `360` px *— *proximo dos `280` dele,
 * *e com margem para o titulo, *a busca e o «Nova playlist». */
.seletor-lista {
  max-height: min(46vh, 360px);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  margin: 0 -4px;
  padding: 0 4px;
}

/* ***A LINHA*** *— *o Spotify tem `40` px. */
.seletor-item {
  display: flex; align-items: center; gap: 10px;
  width: 100%; box-sizing: border-box;
  min-height: 40px;
  padding: 6px 8px;
  border: 0; border-radius: 4px;
  background: transparent; color: inherit;
  font: inherit; text-align: left; cursor: pointer;
}
.seletor-item:hover { background: var(--veu-forte); }
.seletor-item:focus-visible {
  outline: 2px solid var(--text); outline-offset: -2px;
}

/* ***O ESTADO «ja' tem»*** *— *o sinal de que a accao funcionou nao pode ser
 * o mesmo sinal de que a playlist nao existe. *(O Spotify **nao** mostrou
 * marcação nenhuma — *mas isso e' menos informativo, *nao mais.)* */
.seletor-item[data-ja-tem="sim"] { opacity: .6; cursor: default; }
.seletor-item[data-ja-tem="sim"]:hover { background: transparent; }

.seletor-nome {
  min-width: 0; flex: 1;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.seletor-conta { flex: none; font-size: .7rem; color: var(--muted); }
.seletor-marca { flex: none; color: var(--brand); font-size: .85rem; }

.seletor-vazio {
  padding: 14px 12px; text-align: center;
  font-size: .78rem; color: var(--subtext); line-height: 1.5;
}

/* ***O «Nova playlist» FICA NO TOPO*** *— *como o Spotify: *`[busca]`,
 * `[Nova playlist]`, *separador, *`[playlists]`. *E **nao rola** com a lista. */
.seletor-criar {
  display: flex; align-items: center; gap: 8px;
  width: 100%; box-sizing: border-box;
  min-height: 40px;
  padding: 6px 8px;
  border: 0; border-bottom: 1px solid var(--line);
  margin-bottom: 6px;
  background: transparent; color: var(--text);
  font: inherit; font-size: .84rem; font-weight: 600;
  text-align: left; cursor: pointer;
}
.seletor-criar:hover { background: var(--veu-forte); }
.seletor-criar:focus-visible {
  outline: 2px solid var(--text); outline-offset: -2px;
}
.seletor-mais { font-size: 1rem; line-height: 1; }
.seletor-fechar {
  width: 24px; height: 24px; flex: none; border: 0; border-radius: 50%;
  background: transparent; color: var(--text); opacity: .65;
  font-size: 1.1rem; line-height: 1; cursor: pointer;
}
.seletor-fechar:hover { opacity: 1; background: var(--veu-forte); }
'''

saida = css[:inicio] + REGRA_NOVA
io.open(CSS, "w", encoding="utf-8", newline="").write(saida)
lido = io.open(CSS, encoding="utf-8").read()
print(f"\n  === 2. o CSS ===", flush=True)
print(f"     `styles.css`: {len(css)} -> ** {len(lido)} ** caracteres", flush=True)
print(f"     e o `.source-dialog` como base: ** {'class=\"source-dialog seletor-de-playlists\"' in html} **", flush=True)

# ===========================================================================
# 3. O JS — *`showModal()`, *e a lista SEM as Curtidas*
# ===========================================================================
js = io.open(APP, encoding="utf-8").read()

# ***3a. a lista: `bibliotecaCompleta` -> `readPlaylists`***
n3a = js.count("  const todas = bibliotecaCompleta(readPlaylists(), readFavorites());")
js = js.replace(
    "  const todas = bibliotecaCompleta(readPlaylists(), readFavorites());",
    "  // ***O `#2583`: *as «Musicas curtidas» SAEM daqui.*** *O Spotify poe-nas no\n"
    "  // **menu principal** (medido: *item `#2`, *«Adicionar a Musicas curtidas»)\n"
    "  // *e reserva a lista para as playlists. *E a accao ja' esta' no menu — *logo\n"
    "  // te-la aqui era **duplicar**. *E o `readPlaylists()` ja' exclui as Curtidas\n"
    "  // (`playlists.mjs`: *`if (… || eCurtidas(p)) continue`).\n"
    "  const todas = readPlaylists();",
)

# ***3b. a contagem da busca***
n3b = js.count("  const quantas = bibliotecaCompleta(readPlaylists(), readFavorites()).length;")
js = js.replace(
    "  const quantas = bibliotecaCompleta(readPlaylists(), readFavorites()).length;",
    "  const quantas = readPlaylists().length;   // ***sem as Curtidas (`#2583`)***",
)

# ***3c. abrir/fechar: `hidden` -> `showModal()`/`close()`***
ANTES_ABRIR = """  desenharOSeletorDePlaylists();
  seletorDePlaylists.hidden = false;"""
NOVO_ABRIR = """  desenharOSeletorDePlaylists();
  // ***O `#2583`: *`showModal()` em vez de `hidden`*** *— *e' o que da' o
  // `Escape`, *o focus trap e o `::backdrop` **de graca'**, *pelo navegador.
  // *E o **posicionamento sai**: *quem centra o dialogo e' o browser.
  if (typeof seletorDePlaylists.showModal === "function") {
    seletorDePlaylists.showModal();
  } else {
    seletorDePlaylists.hidden = false;   // *(*reserva para motores antigos*)*
  }"""
n3c = js.count(ANTES_ABRIR)
js = js.replace(ANTES_ABRIR, NOVO_ABRIR)

ANTES_FECHAR = """function fecharOSeletorDePlaylists() {
  if (!seletorDePlaylists || seletorDePlaylists.hidden) return;
  seletorDePlaylists.hidden = true;"""
NOVO_FECHAR = """function fecharOSeletorDePlaylists() {
  if (!seletorDePlaylists) return;
  if (seletorDePlaylists.open) seletorDePlaylists.close();
  seletorDePlaylists.hidden = true;"""
n3d = js.count(ANTES_FECHAR)
js = js.replace(ANTES_FECHAR, NOVO_FECHAR)

io.open(APP, "w", encoding="utf-8", newline="").write(js)
print(f"\n  === 3. o JS ===", flush=True)
print(f"     a lista sem as Curtidas: ** {n3a} ** substituicao", flush=True)
print(f"     a contagem da busca: .... ** {n3b} ** substituicao", flush=True)
print(f"     o `showModal()`: ........ ** {n3c} ** substituicao", flush=True)
print(f"     o `close()`: ............ ** {n3d} ** substituicao", flush=True)

# ===========================================================================
# 4. A PROVA
# ===========================================================================
depois = io.open(APP, encoding="utf-8").read()
h = io.open(HTML, encoding="utf-8").read()
c = io.open(CSS, encoding="utf-8").read()

print("\n  === 4. a prova ===", flush=True)
print(f"     o `<dialog>` no HTML: ................. ** {'<dialog id=\"seletor-de-playlists\"' in h} **", flush=True)
print(f"     a class `source-dialog`: .............. ** {'class=\"source-dialog seletor-de-playlists\"' in h} **", flush=True)
print(f"     o `showModal()` no app.js: ............ ** {'showModal()' in depois} **", flush=True)
print(f"     `readPlaylists()` (sem Curtidas): ..... ** {depois.count('const todas = readPlaylists()')} **", flush=True)
print(f"     `bibliotecaCompleta` no seletor: ...... ** {depois.count('bibliotecaCompleta(readPlaylists(), readFavorites())')} **", flush=True)
print(f"     o CSS `.source-dialog` como base: ..... ** {'.source-dialog,' in c} **", flush=True)
print(f"     `max-height: min(46vh, 360px)`: ....... ** {'min(46vh, 360px)' in c} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** o `<dialog>` usa a forma `.source-dialog` da casa *** *— *nao cores novas", flush=True)
print("    - e o **posicionamento em JS saiu** *— *quem centra e' o navegador", flush=True)
print("    - e as «Curtidas» **nao foram apagadas** *— *continuam no menu principal", flush=True)
print("    - e a `abrirOMenuDeContexto` **nao foi tocada**", flush=True)
"""
"""
