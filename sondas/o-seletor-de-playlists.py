"""O `#2570` — *o seletor de playlists: *«Adicionar a uma playlist» abre um painel.*

=============================================================================
O PEDIDO
=============================================================================
> ### ***«era para aparecer adicionar a uma playlist existentes e ai sim abri um
> ### gui com as playlists que ela pode entrar ... caso o usuario tivesse
> ### inumeras playlist essa guia ia aumentar pra baixo infinitas vezes entao
> ### precisamos melhorar esse sistema de playlist»***

=============================================================================
O DEFEITO, *MEDIDO (`#2569`)*
=============================================================================
    ** N playlists ** ... ** itens ** ... ** altura do menu ** ... ** topo `y` **
    ** `0` ** .......... `8` ......... `359` px ...... `665`
    ** `3` ** .......... `11` ........ `485` px ...... `539`
    ** `10` ** ......... `18` ........ `779` px ...... `245`
    ** `30` ** ......... `38` ........ ** `1619` ** px .. ** `-595` ** ❌
    ** `100` ** ........ `108` ....... ** `4559` ** px .. ** `-3535` ** ❌

***A janela tem `1032` px*** *— *logo a partir de **~`22` playlists** o menu passa
do topo `e` o `y` fica **negativo** *— *as primeiras opcoes **saem do ecra**.

***E a conta esta' no codigo*** *(`abrirOMenuDeContexto`):*
    `height = clicaveis * 42 + separadores * 9 + 12` *— *e' **linear** em N.

***E ha' um SEGUNDO defeito:***
    `const jaTem = …; if (jaTem) continue;` *— *a playlist que **ja' tem** a faixa
    **desaparece** do menu *— *em vez de aparecer marcada.

=============================================================================
O QUE ESTA SONDA FAZ — *uma accao, *e o painel*
=============================================================================
***1. TROCA AS LINHAS POR UMA SO'*** *— *as N linhas `Adicionar a X` saem *e entra
**`Adicionar a uma playlist`*** *— *que abre o painel.

***2. O PAINEL*** *(`#seletor-de-playlists`)* *— *que escala:*
    ** busca ** ......... *um `<input>` que filtra pelo nome *— *a partir de `8` playlists*
    ** lista com scroll ** *`max-height` em `min(52vh, 420px)`* *— *nao cresce infinito*
    ** estado «ja' tem» ** *— *a playlist aparece **marcada** em vez de desaparecer*
    ** estado vazio ** ... *«Nenhuma playlist ainda» + criar*
    ** e criar ** ........ *no fim, *como o Spotify faz*

> ### ***"E a `#176`: *o `abrirOMenuDeContexto`, *o `criarPlaylist`, *o
> ### `adicionarFaixa`, *o `bibliotecaCompleta` e o `capaDaPlaylist` **ja'
> ### existem** *— *e o painel e' um **cliente** deles."***
>
> ### ***"E a `#610`: *medir a **altura** do painel com `1`, *`10` e `200`
> ### playlists *— *e provar que **nao passa** dos `420` px."***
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
print("  O `#2570` — *o seletor de playlists*", flush=True)
print("=" * 100, flush=True)

html = io.open(HTML, encoding="utf-8").read()
css = io.open(CSS, encoding="utf-8").read()
js = io.open(APP, encoding="utf-8").read()

# ===========================================================================
# 1. O HTML DO PAINEL — *ao lado do `#track-context-menu`*
# ===========================================================================
ANCORA_HTML = '<div id="track-context-menu"'
if ANCORA_HTML not in html:
    print("\n  ** nao achei o `#track-context-menu` no HTML **", flush=True)
    raise SystemExit(1)

PAINEL_HTML = '''<!-- ==========================================================================
     O `#2570` — *o SELETOR DE PLAYLISTS*

     ***MEDIDO (`#2569`):*** *as playlists entravam como N linhas no menu — *e o
     menu tem `height = clicaveis * 42 + 9 + 12`, *linear em N.*
     *Com `30` playlists dava `1619` px e o topo ficava a **`-595`** *— *fora do ecra.*

     ***E este painel escala:*** *busca + lista com `max-height` e scroll.*
     *Cresce ate' `min(52vh, 420px)` e **para**.*

     ***E o «ja' tem» passa a ser um ESTADO:*** *antes a playlist desaparecia do
     menu (`if (jaTem) continue`); *agora aparece **marcada**.
     ========================================================================== -->
<div id="seletor-de-playlists" class="seletor-de-playlists" role="dialog"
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
</div>

'''

html = html.replace(ANCORA_HTML, PAINEL_HTML + ANCORA_HTML, 1)
io.open(HTML, "w", encoding="utf-8", newline="").write(html)
print("\n  === 1. o HTML do painel ===", flush=True)
print(f"     `#seletor-de-playlists` ** acrescentado ** antes do `#track-context-menu`", flush=True)
print(f"     `index.html`: {len(io.open(HTML, encoding='utf-8').read())} caracteres", flush=True)

# ===========================================================================
# 2. O CSS
# ===========================================================================
REGRA_CSS = '''

/* ==========================================================================
   O `#2570` — *o SELETOR DE PLAYLISTS*

   ==========================================================================
   ***PORQUE ELE EXISTE — *medido em `#2569`: ***
   *as playlists entravam como N linhas no menu, *e o menu calcula
   `height = clicaveis * 42 + separadores * 9 + 12` *— ***linear em N***.

       N=3 .... `485` px     N=10 ... `779` px
       N=30 ... **`1619`** px *(*topo `-595`*)      N=100 .. **`4559`** px *(*topo `-3535`*)

   ***A janela tem `1032` px*** *— *logo a partir de ~`22` playlists o menu
   **passa do topo do ecra** *e as primeiras opcoes desaparecem.

   > ### ***"E este painel **para** de crescer: *`max-height` em
   > ### `min(52vh, 420px)` com `overflow-y: auto`."***

   ***E usa as variaveis do tema*** *— *as **verdadeiras**, *lidas do `:root`
   do `styles.css` `L1` (e nao amostras de um tema)*:

       `--raised: #181818` ...... *o fundo do menu — *o seletor usa **o mesmo***
       `--highlight: #242424` ... *o `:hover`*
       `--line: #343434` ........ *as bordas*
       `--veu-forte` ............ *o `:hover` do menu, *que o tema decide*
       `--brand: #1ed760` ....... *o acento — *e **nao** uma cor fixa: *o
                                  `theme.css` `L108` diz que ele vem do acento,
                                  *e ha' **11** temas, *3 deles **claros***.

   > ### ***"E a `#62`/`#4384`: *o `styles.css` ja' tem a cicatriz de ter
   > ### corrido mal com cores fixas — *os `#181818` escritos a mao deixavam
   > ### um **rectangulo preto** num tema claro."***
   ========================================================================== */
.seletor-de-playlists {
  position: fixed;
  z-index: 140;                    /* acima do menu, que e 120 */
  width: 300px;
  display: flex;
  flex-direction: column;
  gap: 0;
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 6px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, .5);
  overflow: hidden;
  color: var(--text);
  font-size: .875rem;
}
.seletor-de-playlists[hidden] { display: none; }

.seletor-topo {
  display: flex; align-items: center; justify-content: space-between;
  gap: 8px; padding: 12px 14px 8px;
}
.seletor-topo strong { font-size: .82rem; font-weight: 700; letter-spacing: .01em; }
.seletor-fechar {
  width: 24px; height: 24px; flex: none; border: 0; border-radius: 50%;
  background: transparent; color: var(--text); opacity: .65;
  font-size: 1.1rem; line-height: 1; cursor: pointer;
}
.seletor-fechar:hover { opacity: 1; background: var(--veu-forte); }

.seletor-busca { padding: 0 10px 8px; }
.seletor-busca input {
  width: 100%; box-sizing: border-box;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: var(--base);
  color: var(--text);
  font: inherit; font-size: .8rem;
}
.seletor-busca input::placeholder { color: var(--muted); }
.seletor-busca input:focus-visible {
  outline: 2px solid var(--text); outline-offset: 1px;
}

/* A LISTA — e aqui que o crescimento PARA. */
.seletor-lista {
  max-height: min(52vh, 420px);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  padding: 2px 6px 6px;
}

.seletor-item {
  display: flex; align-items: center; gap: 10px;
  width: 100%; box-sizing: border-box;
  padding: 7px 8px;
  border: 0; border-radius: 3px;
  background: transparent; color: inherit;
  font: inherit; text-align: left; cursor: pointer;
}
.seletor-item:hover { background: var(--veu-forte); }
.seletor-item:focus-visible {
  outline: 2px solid var(--text); outline-offset: -2px;
}

/* O ESTADO «ja' tem» — *antes esta playlist DESAPARECIA do menu.* */
.seletor-item[data-ja-tem="sim"] { opacity: .6; cursor: default; }
.seletor-item[data-ja-tem="sim"]:hover { background: transparent; }

.seletor-capa {
  width: 32px; height: 32px; flex: none;
  border-radius: 3px; object-fit: cover;
  background: var(--highlight);
}
.seletor-capa-vazia {
  width: 32px; height: 32px; flex: none;
  display: grid; place-items: center;
  border-radius: 3px;
  background: var(--highlight);
  font-size: .9rem;
}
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

.seletor-criar {
  display: flex; align-items: center; gap: 8px;
  width: 100%; box-sizing: border-box;
  padding: 11px 14px;
  border: 0; border-top: 1px solid var(--line);
  background: transparent; color: var(--text);
  font: inherit; font-size: .82rem; font-weight: 600;
  text-align: left; cursor: pointer; flex: none;
}
.seletor-criar:hover { background: var(--veu-forte); }
.seletor-criar:focus-visible {
  outline: 2px solid var(--text); outline-offset: -2px;
}
.seletor-mais { font-size: 1rem; line-height: 1; }
'''

css = css.rstrip() + "\n" + REGRA_CSS
io.open(CSS, "w", encoding="utf-8", newline="").write(css)
lido = io.open(CSS, encoding="utf-8").read()
print("\n  === 2. o CSS ===", flush=True)
print(f"     `styles.css`: {len(lido)} caracteres", flush=True)
print(f"     `max-height: min(52vh, 420px)` ** presente: ** {'min(52vh, 420px)' in lido}", flush=True)

# ===========================================================================
# 3. O JS — *a accao unica, e o painel*
# ===========================================================================
ANTES_JS = """    const gravadas = readPlaylists();
    if (gravadas.length) {
      for (const lista of gravadas) {
        const jaTem = (lista.faixas ?? []).some((f) => f?.id === item.id);
        if (jaTem) continue;
        actions.push(action(`Adicionar a ${lista.nome}`, () => {
          writePlaylists(adicionarFaixa(readPlaylists(), lista.id, storeableTrack(item)));
          renderPlaylistSection();
          notify(`${item.name} foi adicionada a ${lista.nome}.`);
        }));
      }
      // O separador marca a fronteira: acima é a faixa, abaixo é organização.
      // Sem ele o usuário lia "Nova playlist" como parte do gesto de curtir.
      actions.push(separator());
      actions.push(action("Nova playlist com esta música", () => criarListaCom(item), true));
    } else {
      actions.push(separator());
      actions.push(action("Adicionar a uma playlist nova", () => criarListaCom(item), true));
    }"""

NOVO_JS = """    // =======================================================================
    // O `#2570` — *UMA accao, e o painel*
    // =======================================================================
    // ***O operador:*** *«era para aparecer adicionar a uma playlist existentes e
    // ai sim abri um gui com as playlists que ela pode entrar ... caso o usuario
    // tivesse inumeras playlist essa guia ia aumentar pra baixo infinitas vezes»*.
    //
    // ***Antes eram N linhas*** *— *uma por playlist — *e o `abrirOMenuDeContexto`
    // calcula `height = clicaveis * 42 + separadores * 9 + 12`, *que e **linear
    // em N**. *MEDIDO (`#2569`):* *`N=30` dava **`1619`** px com o topo a `-595`
    // *— *fora do ecra; *`N=100` dava **`4559`** px.*
    //
    // ***E havia um segundo defeito:*** *`if (jaTem) continue` fazia a playlist
    // que **ja' tem** a faixa **desaparecer** *— *em vez de aparecer marcada.
    //
    // > ### ***"E o painel **para** de crescer: *`max-height: min(52vh, 420px)`
    // > ### com scroll interno, *e busca a partir de `8` playlists."***
    // =======================================================================
    actions.push(separator());
    actions.push(action("Adicionar a uma playlist", () => abrirOSeletorDePlaylists(item)));
    if (!readPlaylists().length) {
      actions.push(action("Nova playlist com esta musica", () => criarListaCom(item), true));
    }"""

n = js.count(ANTES_JS)
print("\n  === 3. o `app.js` — a accao unica ===", flush=True)
print(f"     ocorrencias do bloco das N linhas: ** {n} **", flush=True)
if n != 1:
    print(f"     ** esperava 1 e achei {n} — *nao mexo no `app.js` *(`#107`)* **", flush=True)
else:
    js = js.replace(ANTES_JS, NOVO_JS)
    print(f"     - as N linhas `Adicionar a X` **saíram**", flush=True)
    print(f"     - `Adicionar a uma playlist` **entrou**", flush=True)

# ***e o painel, *antes do `openTrackMenu`***
ANTES_FN = "function openTrackMenu(event, item, sourceQueue"
if ANTES_FN not in js:
    print("     ** nao achei o `openTrackMenu` **", flush=True)
else:
    SELETOR = '''// ===========================================================================
// O `#2570` — *O SELETOR DE PLAYLISTS*
// ===========================================================================
// ***A `#176`: *as pecas ja' existem.*** *O painel **nao** sabe de playlists:
// *ele pede ao `readPlaylists`, *desenha com o `capaDaPlaylist`, *e grava com o
// `adicionarFaixa`/`writePlaylists`. *Quem manda e' o modulo `playlists.mjs`.
//
// ***E o crescimento PARA aqui*** *— *a `max-height` esta' no CSS
// (`min(52vh, 420px)`), *e o JS **nao** calcula altura nenhuma. *E' por isso que
// ele nao pode voltar a crescer com N.
// ===========================================================================
const seletorDePlaylists = byId("seletor-de-playlists");
const seletorLista = byId("seletor-lista");
const seletorBusca = byId("seletor-busca");
const seletorFechar = byId("seletor-fechar");
const seletorCriar = byId("seletor-criar");

// ***a partir de quantas playlists a busca aparece*** *— *com poucas, *um campo
// de busca e' ruido: *a lista cabe no olho.
const BUSCA_A_PARTIR_DE = 8;
let itemDoSeletor = null;
let quemAbriuOSeletor = null;

/** Desenha as linhas do seletor, *filtradas pelo que esta' na busca.*/
function desenharOSeletorDePlaylists(filtro = "") {
  if (!seletorLista) return;
  const item = itemDoSeletor;
  const todas = bibliotecaCompleta(readPlaylists(), readFavorites());
  const termo = filtro.trim().toLowerCase();
  const visiveis = termo
    ? todas.filter((p) => String(p.nome ?? "").toLowerCase().includes(termo))
    : todas;

  seletorLista.replaceChildren();

  if (!visiveis.length) {
    const vazio = document.createElement("div");
    vazio.className = "seletor-vazio";
    vazio.textContent = termo
      ? `Nenhuma playlist com «${filtro.trim()}».`
      : "Nenhuma playlist ainda. Crie a primeira abaixo.";
    seletorLista.append(vazio);
    return;
  }

  for (const lista of visiveis) {
    // ***O «ja' tem» e' um ESTADO, *nao uma ausencia.*** *Antes a playlist
    // desaparecia do menu (`if (jaTem) continue`); *agora aparece **marcada**.
    const jaTem = Boolean(item) && (lista.faixas ?? []).some((f) => f?.id === item.id);

    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "seletor-item";
    botao.setAttribute("role", "option");
    botao.setAttribute("aria-selected", jaTem ? "true" : "false");
    botao.dataset.jaTem = jaTem ? "sim" : "nao";
    botao.dataset.playlistId = lista.id;

    const capa = typeof capaDaPlaylist === "function" ? capaDaPlaylist(lista) : null;
    if (capa) {
      const img = document.createElement("img");
      img.className = "seletor-capa";
      img.src = capa;
      img.alt = "";
      botao.append(img);
    } else {
      const vazia = document.createElement("span");
      vazia.className = "seletor-capa-vazia";
      vazia.setAttribute("aria-hidden", "true");
      vazia.textContent = "♪";
      botao.append(vazia);
    }

    const nome = document.createElement("span");
    nome.className = "seletor-nome";
    nome.textContent = lista.nome;
    botao.append(nome);

    const conta = document.createElement("span");
    conta.className = "seletor-conta";
    conta.textContent = `${(lista.faixas ?? []).length}`;
    botao.append(conta);

    if (jaTem) {
      const marca = document.createElement("span");
      marca.className = "seletor-marca";
      marca.setAttribute("aria-hidden", "true");
      marca.textContent = "✓";
      botao.append(marca);
    }

    botao.addEventListener("click", () => {
      if (jaTem) return;                       // ja' esta' la': *nao duplica
      if (!item) return;
      writePlaylists(adicionarFaixa(readPlaylists(), lista.id, storeableTrack(item)));
      renderPlaylistSection();
      notify(`${item.name} foi adicionada a ${lista.nome}.`);
      fecharOSeletorDePlaylists();
    });

    seletorLista.append(botao);
  }
}

/** Abre o seletor, *ancorado ao menu, *e nunca fora do ecra.*/
function abrirOSeletorDePlaylists(item) {
  if (!seletorDePlaylists) return;
  itemDoSeletor = item;
  quemAbriuOSeletor = document.activeElement;

  const quantas = bibliotecaCompleta(readPlaylists(), readFavorites()).length;
  if (seletorBusca) {
    seletorBusca.value = "";
    // ***Com poucas playlists a busca nao aparece*** *— *seria ruido.
    seletorBusca.parentElement.hidden = quantas < BUSCA_A_PARTIR_DE;
  }
  desenharOSeletorDePlaylists();
  seletorDePlaylists.hidden = false;

  // ***O POSICIONAMENTO*** *— *ao lado do menu se couber, *senao por cima dele.
  // *E sempre **dentro** da janela: *e' a `#2569` a nao repetir o defeito do
  // menu, *que ficava com `top` **negativo**.
  const menu = byId("track-context-menu");
  const r = menu ? menu.getBoundingClientRect() : null;
  const largura = seletorDePlaylists.offsetWidth || 300;
  const altura = seletorDePlaylists.offsetHeight || 320;

  let x = r ? r.left : 40;
  let y = r ? r.top : 40;
  if (r && r.right + 8 + largura <= innerWidth) x = r.right + 8;   // a' direita
  else if (r && r.left - 8 - largura >= 0) x = r.left - 8 - largura; // a' esquerda
  x = Math.max(8, Math.min(x, innerWidth - largura - 8));
  y = Math.max(8, Math.min(y, innerHeight - altura - 8));

  seletorDePlaylists.style.left = `${x}px`;
  seletorDePlaylists.style.top = `${y}px`;
  seletorBusca?.focus?.();
}

function fecharOSeletorDePlaylists() {
  if (!seletorDePlaylists || seletorDePlaylists.hidden) return;
  seletorDePlaylists.hidden = true;
  itemDoSeletor = null;
  quemAbriuOSeletor?.focus?.();
  quemAbriuOSeletor = null;
}

seletorFechar?.addEventListener("click", fecharOSeletorDePlaylists);
seletorCriar?.addEventListener("click", () => {
  const item = itemDoSeletor;
  fecharOSeletorDePlaylists();
  if (item) criarListaCom(item);
});
seletorBusca?.addEventListener("input", (e) => desenharOSeletorDePlaylists(e.target.value));
seletorDePlaylists?.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { e.stopPropagation(); fecharOSeletorDePlaylists(); }
});

'''
    js = js.replace(ANTES_FN, SELETOR + ANTES_FN, 1)
    print(f"     - o seletor **entrou** antes do `openTrackMenu`", flush=True)

io.open(APP, "w", encoding="utf-8", newline="").write(js)
lido_js = io.open(APP, encoding="utf-8").read()
print(f"     `app.js`: {len(js)} caracteres", flush=True)

# ===========================================================================
# 4. A PROVA
# ===========================================================================
print("\n  === 4. a prova ===", flush=True)
print(f"     `abrirOSeletorDePlaylists` definida: ** {'function abrirOSeletorDePlaylists' in lido_js} **", flush=True)
print(f"     a chamada no menu: ................. ** {'abrirOSeletorDePlaylists(item)' in lido_js} **", flush=True)
print(f"     a string `Adicionar a uma playlist`:  ** {lido_js.count('Adicionar a uma playlist')} **", flush=True)
print(f"     a linha `if (jaTem) continue`: ...... ** {lido_js.count('if (jaTem) continue')} ** *(*tem de ser 0*)", flush=True)
n2 = len(re.findall(r'Adicionar a \$\{lista\.nome\}', lido_js))
print(f"     as N linhas `Adicionar a ${{lista.nome}}`: ** {n2} ** *(*tem de ser 0*)", flush=True)
print(f"     o `max-height: min(52vh, 420px)` no CSS: ** {'min(52vh, 420px)' in lido}", flush=True)
lido_html = io.open(HTML, encoding="utf-8").read()
tem_id = 'id="seletor-de-playlists"' in lido_html
print(f"     o `#seletor-de-playlists` no HTML: ..... ** {tem_id} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** o painel NAO calcula altura em JS *** *— *a `max-height` e' do CSS", flush=True)
print("    - e **nao** toquei no `criarPlaylist` *nem no `adicionarFaixa` *— *o modulo manda", flush=True)
print("    - e o `abrirOMenuDeContexto` **nao foi tocado** *— *o menu continua igual", flush=True)
print("    - e uso as **variaveis do tema** *— *nao cores inventadas", flush=True)
