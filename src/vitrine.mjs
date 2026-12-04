// JavaScript ES2022/browser — a vitrine: tela cheia por cima, e nada mais.
//
// ===========================================================================
// O QUE ESTE MODULO E, E O QUE ELE NAO E
// ===========================================================================
// **Ele nao busca nada.** A capa, o titulo, a letra sincronizada e a fila
// **ja existem no app** — a vitrine e um segundo LUGAR para mostrar o que ja
// chegou.
//
// > *Escrever um segundo buscador de letra seria o defeito que o cofre ja
// > avisou: "nao criar segundo buscador paralelo".*
//
// Por isso ele recebe TUDO por parametro: os elementos, a letra, a fila e as
// acoes. **Sem isso ele nao seria testavel sem navegador** — e o modulo que
// manipula o DOM inteiro seria o unico sem testemunha.
//
// ===========================================================================
// A DECISAO DE ARQUITETURA: POR CIMA, E NAO UMA ROTA
// ===========================================================================
// A vitrine abre como um `dialog` modal por cima — **o `#/` continua o mesmo.**
//
// A alternativa era uma rota `#/now`, e ela foi descartada com motivo: **mexer
// no roteador custaria refazer os testes de navegacao**, que ja custaram tres
// defeitos (o skip-link, o `hashchange` tirando o foco, e o botao voltar saindo
// do app).
//
// > *Uma tela bonita nao vale tres defeitos de navegacao de volta.*
//
// ===========================================================================
// O FOCO, QUE E O PONTO DELICADO
// ===========================================================================
// Abrir uma tela cheia **esconde o resto da pagina de quem usa leitor de tela.**
// Entao:
//
//   1. `aria-modal="true"` no container;
//   2. o FOCO VAI para o botao de fechar ao abrir;
//   3. o foco FICA PRESO dentro (Tab e Shift+Tab circulam);
//   4. ao fechar, o foco VOLTA para o botao que abriu.
//
// **O item 4 e o que o app ja errou duas vezes** — o skip-link e o `hashchange`
// perderam o foco, e as duas custaram uma correcao.

/** O que pode receber foco dentro da vitrine. */
const FOCAVEIS = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Monta a vitrine.
 *
 * @param {object} opcoes
 * @param {HTMLElement} opcoes.raiz          o `#vitrine`
 * @param {HTMLElement} opcoes.botao         o botao que abre e fecha
 * @param {HTMLElement} opcoes.fechar        o botao de fechar de dentro
 * @param {HTMLElement} opcoes.capa          o `<img>` da capa grande
 * @param {HTMLElement} opcoes.fundo         o `<img>` do fundo
 * @param {HTMLElement} opcoes.titulo        o `<h2>`
 * @param {HTMLElement} opcoes.artista       o `<p>`
 * @param {HTMLElement} opcoes.fonte         a linha da fonte
 * @param {HTMLElement} opcoes.letra         o container da letra
 * @param {HTMLElement} opcoes.fila          o container da fila
 * @param {() => object|null} opcoes.faixaAtual
 * @param {() => object[]} opcoes.proximas
 * @param {(item: object) => void} opcoes.tocar
 * @param {() => HTMLElement|null} opcoes.fonteDaLetra  o `#lyrics-content`
 * @param {() => string} [opcoes.nomeDaFonte]
 */
// ===========================================================================
// O `(6)` DO OPERADOR — «esse botao era para aparecer SOMENTE dentro da vitrine»
// ===========================================================================
// ***As palavras dele:***
//
// > ***"ESSE BOTAO ERA PARA APARECER SOMENTE DENTRO DA VITRINE"***
//
// ***E depois, com a razao:***
//
// > ***"o botao de mudar o disco para quadrado ou redondo so era para aparecer
// > dentro da vitrine ate porque fora dela nao da pra ver o disco"***
//
// ---------------------------------------------------------------------------
// E A MEDICAO CONFIRMOU-O, e mostrou que o defeito e so de VISIBILIDADE
// ---------------------------------------------------------------------------
// **MEDIDO em 22/10/2026, com `sondas/o-dock-e-a-capa.py`:**
//
//     #disco-toggle ...... 44x44  em x=1732  ** visivel SIM **
//     title .............. "Disco: quadrado — clique para alternar"
//     e a vitrine esta aberta? ** NAO **
//
// ---------------------------------------------------------------------------
// E O BOTAO NAO PODE SER APAGADO — porque ele e a FONTE DA LOGICA
// ---------------------------------------------------------------------------
// ***O `#vtr-disco`, dentro da vitrine, DELEGA nele:***
//
//     #vtr-disco  --clique-->  #disco-toggle     (o padrao provado do L5661)
//
// > ### ***"Apagar o botao do dock partiria o da vitrine. *O que falta nao e
// > ### apagar: e dizer QUEM MANDA."***
//
// ***E um `<button hidden>` continua a responder ao `.click()`*** — *por isso
// esconder o do dock nao parte a delegacao.*
//
// ---------------------------------------------------------------------------
// A CORRECCAO: um atributo no `body`, e o CSS decide
// ---------------------------------------------------------------------------
// ***O `body` ganha `data-vitrine="aberta"` / `"fechada"`*** — *e o CSS esconde
// o `#disco-toggle` quando esta fechada.*
//
//     body[data-vitrine="fechada"] #disco-toggle { display: none; }
//
// > ### ***"O estado ja existia (`raiz.hidden`); faltava escreve-lo onde o CSS
// > ### o pudesse ler."***
// ===========================================================================
function marcarOVitrineAberto(aberta) {
  const corpo = globalThis.document?.body;
  if (corpo) corpo.dataset.vitrine = aberta ? "aberta" : "fechada";
}

export function criarVitrine(opcoes) {  const {
    raiz, botao, fechar, capa, fundo, titulo, artista, fonte, letra, fila,
    faixaAtual, proximas, tocar, fonteDaLetra, nomeDaFonte, garantirLetra,
  } = opcoes;

  if (!raiz || !botao) throw new Error("A vitrine precisa da raiz e do botao.");

  let aberta = false;
  /** Quem tinha o foco antes de abrir — para devolver a ele. */
  let focoAnterior = null;

  // =========================================================================
  // O FUNDO — as duas camadas
  // =========================================================================
  // ***A CAPA DO FUNDO TROCA COM CROSSFADE — NAO A PIQUE.***
  // =========================================================================
  // *Fonte: `research-vitrine-ui.md` §2.4, lido do `mosesiscode/Bubble`
  // (`src/bubble/application.py`):*

  // > *"old/cur cover crossfade over **1800ms** + veil `rgba(0,0,0,150)`"*

  // ***MEDIDO no S8+ a 2026-11-11:*** *o `pintarFundo` fazia `fundo.src = …`
  // a seco. Entre duas faixas de capas de cores diferentes (o «Luxo No Baile»
  // roxo e o «Paredes WS» castanho), o ecra **piscava** — um salto de cor de
  // 100% num frame, quando o resto da vitrine anima em `180ms`.*

  // *A cura: `opacity: 0` no pico da troca, e volta a `1` com a transicao do
  // CSS (`styles.css` — `.vitrine-fundo img { transition: opacity 900ms }`).
  // O `1800` do Bubble e' o ciclo completo; aqui `900ms` em cada sentido da'
  // o mesmo tempo total e nunca deixa o fundo preto no meio.*

  // *Guarda contra troca dupla: se o utilizador salta rapidamente de faixa,
  // o `setTimeout` anterior e' cancelado — senao duas capas se cruzavam.*
  let trocaDeCapaAgendada = 0;
  /**
   * @param {object|null} item
   */
  function pintarFundo(item) {
    if (!fundo) return;
    const capa64 = item?.artworkUrl;
    // A cor da fonte entra como variavel — o CSS usa no gradiente.
    const cor = typeof item?.tone === "string" && /^#[0-9a-f]{3,8}$/i.test(item.tone)
      ? item.tone
      : "";
    if (cor) raiz.style.setProperty("--vitrine-tom", cor);
    else raiz.style.removeProperty("--vitrine-tom");

    if (!capa64) {
      if (trocaDeCapaAgendada) clearTimeout(trocaDeCapaAgendada);
      trocaDeCapaAgendada = 0;
      fundo.removeAttribute("src");
      fundo.hidden = true;
      return;
    }
    // *Ja' esta' esta capa: nao ha nada para cruzar.*
    if (fundo.src === capa64 && !fundo.hidden) return;
    if (trocaDeCapaAgendada) clearTimeout(trocaDeCapaAgendada);
    // *1. apaga (o CSS leva 900ms a chegar a `opacity: 0`)*
    fundo.style.opacity = "0";
    // *2. no fim do fade-out, troca a imagem e deixa o CSS acender de novo*
    trocaDeCapaAgendada = setTimeout(() => {
      trocaDeCapaAgendada = 0;
      fundo.src = capa64;
      fundo.alt = "";
      fundo.hidden = false;
      // *`rAF` para garantir que o browser pinta o `opacity: 0` antes de subir.*
      requestAnimationFrame(() => { fundo.style.opacity = "1"; });
    }, 900);
  }

  // =========================================================================
  // A LETRA — a MESMA que o painel ja renderizou
  // =========================================================================
  // **Nao buscamos de novo.** Copiamos os `<p class="lyrics-line">` do painel,
  // com os ouvintes de clique junto: clicar numa linha continua pulando para
  // aquele trecho, igual ao painel.
  //
  // A sincronia usa a classe `is-active`, que o `syncLyrics` do app ja troca
  // **no elemento do painel**. Entao a vitrine precisa espelhar a cada troca.
  function copiarLetra() {
    if (!letra) return;
    const origem = fonteDaLetra?.();
    if (!origem) return;

    // O status ("Procurando letra...", "Esta faixa e instrumental.") tambem
    // viaja — **senao a vitrine ficaria vazia sem dizer por que.**
    const status = origem.parentElement?.querySelector(".lyrics-status");
    const linhas = [...origem.querySelectorAll(".lyrics-line")];

    if (!linhas.length) {
      let vazio = letra.querySelector(".lyrics-status");
      if (!vazio) {
        vazio = document.createElement("p");
        vazio.className = "lyrics-status";
        letra.replaceChildren(vazio);
      }
      vazio.textContent = status?.textContent ?? "Escolha uma faixa para procurar a letra.";
      return;
    }

    const clones = linhas.map((linha) => {
      const p = document.createElement("p");
      p.className = linha.className; // preserva `is-active` se ja houver
      p.textContent = linha.textContent;
      // O clique pula para o trecho, como no painel.
      p.addEventListener("click", () => linha.click());
      return p;
    });
    letra.replaceChildren(...clones);
  }

  /** Espelha a linha ativa do painel. Chamado a cada quadro de sincronia. */
  function espelharLinhaAtiva() {
    if (!aberta || !letra) return;
    const origem = fonteDaLetra?.();
    if (!origem) return;
    const origemLinhas = [...origem.querySelectorAll(".lyrics-line")];
    const minhas = [...letra.querySelectorAll(".lyrics-line")];
    if (origemLinhas.length !== minhas.length) {
      // A letra mudou de tamanho: e outra faixa, ou outro provedor.
      copiarLetra();
      return;
    }
    for (let i = 0; i < origemLinhas.length; i += 1) {
      const ativa = origemLinhas[i].classList.contains("is-active");
      minhas[i].classList.toggle("is-active", ativa);
      if (ativa) {
        // `scrollIntoView` com `smooth` e o que faz a letra ACOMPANHAR.
        const semMovimento = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
        minhas[i].scrollIntoView({ block: "center", behavior: semMovimento ? "auto" : "smooth" });
      }
    }
  }

  // =========================================================================
  // A FILA
  // =========================================================================
  function montarFila() {
    if (!fila) return;
    const itens = proximas?.() ?? [];
    if (!itens.length) {
      const vazio = document.createElement("p");
      vazio.className = "vitrine-faixa";
      vazio.textContent = "A fila está vazia.";
      vazio.style.cursor = "default";
      fila.replaceChildren(vazio);
      return;
    }
    fila.replaceChildren(...itens.map((item) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "vitrine-faixa";
      b.setAttribute("aria-label", `Tocar ${item.name} de ${item.creator}`);
      const img = document.createElement("img");
      // 2026-10-27 - A MINIATURA DA FILA TAMBEM HERDA A ARTE.
      // A capa da vitrine ja herdava a arte de uma faixa IGUAL (mesmo nome e
      // artista); a fila continuava a mostrar o icone na mesma entrada.
      // MEDIDO: 24 faixas, 23 com arte, e a unica sem arte era a que tocava.
      const igualNaFila = itens.find((x) => x?.artworkUrl
        && x.name === item.name && x.creator === item.creator);
      img.src = item.artworkUrl || igualNaFila?.artworkUrl
        || "./icons/roquetify.svg";
      img.alt = "";
      const nome = document.createElement("strong");
      nome.textContent = item.name;
      const quem = document.createElement("span");
      quem.textContent = item.creator;
      b.append(img, nome, quem);
      b.addEventListener("click", () => tocar?.(item));
      return b;
    }));
  }

  // =========================================================================
  // ABRIR E FECHAR
  // =========================================================================
  function atualizar() {
    const item = faixaAtual?.() ?? null;
    if (titulo) titulo.textContent = item?.name ?? "Nenhuma faixa";
    if (artista) artista.textContent = item ? `${item.creator}` : "";
    if (fonte) {
      const nome = nomeDaFonte?.(item) ?? "";
      fonte.textContent = item && nome ? nome : "";
    }
    if (capa) {
      // =====================================================================
      // 2026-10-27 - A CAPA QUE FALTA HERDA A DE UMA FAIXA IGUAL
      // =====================================================================
      // *MEDIDO (a-faixa-atual-tem-capa.mjs): a fila tinha 24 faixas, 23 com
      // arte, e a unica sem arte era a «Eu» que estava a tocar.*
      //
      //     [arte]  Eu  https://cdn-images.dzcdn.net/images/cover/4df1597...
      //     [SEM ]  Eu  ./icons/roquetify.svg      <- a que tocava
      //
      // ***Sao DUAS entradas do catalogo com o mesmo nome — e a que tocou e a
      // que nao tem artworkUrl.***
      //
      // *E o app.js JA faz isto em dois sitios (L3722 e L3976):*
      // lista.artworkUrl || faixas.find((f) => f?.artworkUrl)?.artworkUrl.
      // *Faltava aqui.*
      //
      // *A procura e pelo NOME e ARTISTA — *a mesma faixa, nao uma parecida.*
      // =====================================================================
      const irmas = proximas?.() ?? [];
      const igual = irmas.find((f) => f?.artworkUrl
        && f.name === item?.name && f.creator === item?.creator);
      capa.src = item?.artworkUrl || igual?.artworkUrl || "./icons/roquetify.svg";
      capa.alt = item ? `Capa de ${item.name}` : "";
    }
    pintarFundo(item);
    copiarLetra();
    montarFila();
  }

  function abrir() {
    if (aberta) return;
    aberta = true;
    // =======================================================================
    // QUEM TINHA O FOCO, PARA DEVOLVER DEPOIS
    // =======================================================================
    // **E o `body` NAO SERVE como "quem tinha o foco".** MEDIDO: ao fechar, o
    // foco voltava para `BODY` em vez do botao — porque o clique no botao ja
    // tinha movido o foco, e o `document.activeElement` no momento da abertura
    // pode ser o `body` (o Chrome nao foca todo `<button>` no clique por
    // mouse).
    //
    // > *Guardar "quem tinha o foco" e guardar o `body` quando ninguem tinha.*
    //
    // A regra certa: **guardar quem tinha o foco SE for um elemento de
    // verdade** — e cair no botao quando for `body` ou `null`.
    const ativo = globalThis.document?.activeElement ?? null;
    focoAnterior = ativo && ativo !== globalThis.document?.body ? ativo : null;
    atualizar();
    // =======================================================================
    // A ABERTURA E UM MOMENTO PROPRIO PARA BUSCAR A LETRA
    // =======================================================================
    // MEDIDO: abrir a vitrine numa faixa que ja toca deixava **0 linhas por 26
    // segundos** — porque o `loadLyrics` so rodava na troca de faixa.
    //
    // **A vitrine nao busca nada sozinha** (ela nao conhece a rota de letra);
    // ela PEDE, e o app decide se busca. *A guarda de "ja tenho esta letra"
    // fica no app, que e quem sabe.*
    garantirLetra?.();
    raiz.hidden = false;
    botao.setAttribute("aria-expanded", "true");
    botao.setAttribute("aria-pressed", "true");
    marcarOVitrineAberto(true);
    fechar?.focus?.();
  }

  function fecharVitrine() {
    if (!aberta) return;
    aberta = false;
    raiz.hidden = true;
    botao.setAttribute("aria-expanded", "false");
    botao.setAttribute("aria-pressed", "false");
    // **O foco volta para quem abriu.** Se nao havia ninguem (ou era o
    // `body`), cai no BOTAO — que e o caminho de volta que faz sentido.
    const alvo = focoAnterior?.isConnected ? focoAnterior : botao;
    alvo?.focus?.();
    focoAnterior = null;
    marcarOVitrineAberto(false);
  }

  // =========================================================================
  // OS EVENTOS
  // =========================================================================
  // =========================================================================
  // O `(11)` DO OPERADOR — «ao apertar pause na vitrine ela sai automaticamente»
  // =========================================================================
  // ***Aqui esteve, e era o defeito:***
  //
  //     botao.addEventListener("click", () => (aberta ? fecharVitrine() : abrir()));
  //
  // ---------------------------------------------------------------------------
  // E O `app.js` TEM O MESMO LISTENER NO MESMO BOTAO
  // ---------------------------------------------------------------------------
  //     app.js L6691   vitrineToggle.addEventListener("click", alternarAVitrine);
  //
  // ***Dois handlers no mesmo clique, e os dois ALTERNAM:***
  //
  //     clique -> este:            aberta=false -> abre    (aberta = true)
  //            -> alternarAVitrine: ve aberta -> FECHA    (aberta = false)
  //
  // **MEDIDO em 22/10/2026, com os dois a correr:**
  //
  //     cliquei no `#vitrine-toggle`:
  //       hidden: true -> ** true **     <<< NAO ABRIU
  //       aria-expanded: **"false"**     <<< o `abrir()` correu, e o `fechar()` logo a seguir
  //
  // > ### ***"Abrir e fechar no mesmo clique: *o resultado e nada."***
  //
  // ---------------------------------------------------------------------------
  // E A REGRA ESTAVA ESCRITA NO `app.js`, sobre o `alternarAVitrine`
  // ---------------------------------------------------------------------------
  // > ***"Uma funcao so, usada pelo atalho E pelo clique — *para os dois nao
  // > divergirem, que e o defeito classico de ter dois caminhos."***
  //
  // ***O dono do clique e o `app.js`*** — *e ele e o unico que sabe do resto:*
  //
  //     `alternarAVitrine` ... abre/fecha, alinha os controles, e liga o CAMPO FLUIDO
  //
  // > ### ***"O `vitrine.mjs` nao sabe do campo fluido. *Quem abre a vitrine tem de
  // > saber — e por isso o clique nao e dele."***
  //
  // ---------------------------------------------------------------------------
  // E O QUE ESTE MODULO CONTINUA A FAZER COM O BOTAO
  // ---------------------------------------------------------------------------
  // ***Tres coisas legitimas, e todas ficam:***
  //
  //     o `aria-expanded` e o `aria-pressed`    <<< o leitor de ecra
  //     e o FOCO a voltar ao botao ao fechar    <<< quem abriu, volta
  //
  // ***So o clique sai.***
  // =========================================================================
  fechar?.addEventListener("click", fecharVitrine);

  // =========================================================================
  // `Esc` FECHA — e o `Tab` NAO ESCAPA
  // =========================================================================
  // O `keydown` entra no DOCUMENTO, e nao na raiz: **enquanto a vitrine esta
  // aberta o foco pode estar em qualquer lugar dela**, e um ouvinte preso na
  // raiz perderia as teclas quando o foco saisse dela.
  function aoTeclar(evento) {
    if (!aberta) return;

    if (evento.key === "Escape") {
      // -----------------------------------------------------------------
      // 2026-10-25 — O `Esc` fecha o PAINEL antes de fechar a vitrine
      // -----------------------------------------------------------------
      // ***O operador:*** *«aquela guia aberta ali em baixo deveria abrir
      // somente se apertassemos algum botao (ou atalho)».*
      //
      // **E ao testar o atalho `A`, MEDIDO:** *com o painel «Ajustar» aberto,
      // um `Esc` fechava **a vitrine inteira** — `{vitrineAberta: false,
      // painelAberto: false}` — *em vez de fechar o painel e deixar a vitrine.*
      //
      // ***A causa esta' aqui:*** *este `aoTeclar` corre no `document` e fecha a
      // vitrine sem perguntar nada. O handler do `app.js` (`L8215`) tem a
      // intencao certa, mas **este ganha** — e a ordem de registo nao e' obvia
      // para quem le.*
      //
      // > ***"Quem sabe que existe um painel aberto e' a VITRINE — o painel
      // > vive DENTRO dela. Logo e' ela que tem de perguntar primeiro."***
      //
      // **A delegacao e' pelo BOTAO** (`#vtr-visual-painel`), que e' o dono do
      // `hidden` e do `aria-expanded` (`qol-ui.mjs:540-553`) — *uma regra, uma
      // porta, como o `#1383` deste ficheiro ja' pede.*
      // -----------------------------------------------------------------
      const painel = raiz?.querySelector("#vtr-visual-ajustes");
      if (painel && !painel.hidden) {
        evento.preventDefault();
        raiz.querySelector("#vtr-visual-painel")?.click();
        return;
      }
      evento.preventDefault();
      fecharVitrine();
      return;
    }

    if (evento.key !== "Tab") return;

    // **A armadilha do foco.** Sem ela, o `Tab` sai da vitrine e vai para a
    // pagina de tras — que esta visivelmente coberta. Quem usa leitor de tela
    // passa a navegar em algo que nao consegue ver.
    const focaveis = [...raiz.querySelectorAll(FOCAVEIS)]
      .filter((el) => !el.disabled && el.offsetParent !== null);
    if (!focaveis.length) return;

    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    const ativo = globalThis.document?.activeElement;

    if (evento.shiftKey && ativo === primeiro) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && ativo === ultimo) {
      evento.preventDefault();
      primeiro.focus();
    }
  }
  globalThis.document?.addEventListener("keydown", aoTeclar);

  /* =========================================================================
   * `mostrarLetra` — a preferencia da letra chega na VITRINE
   * =========================================================================
   * **O DEFEITO, e ele e o mesmo de hoje:** *o `app.js` chamava*
   *
   *     vitrine?.mostrarLetra?.(false);
   *
   * ***com `?.` nos DOIS — e o metodo nao existia.*** *O `?.` impediu o crash
   * e **escondeu** que a preferencia nunca chegava aqui.*
   *
   * > ***E a mesma forma do `window.roquetifyDesktop?.setMiniPlayer?.()` que
   * > causou o "nem vira mini": a chamada opcional que nao faz nada e nao
   * > avisa.***
   *
   * **O operador disse:** *"nem sempre a pessoa vai querer as letras as vezes
   * pode querer as vezes nao"* — *e a vitrine mostra letra **sempre**, sem
   * botao nenhum.*
   *
   * **Agora ela obedece** — *e o `nunca` esconde a letra, deixando a capa e a
   * fila com o espaco.*
   */
  function mostrarLetra(quer) {
    // **`hidden` no elemento da letra** — *e nao `display: none` por CSS de
    // fora: quem manda aqui e a preferencia, e ela tem de vencer.*
    if (letra) letra.hidden = quer === false;
    // **E o corpo ganha um sinal**, para o CSS poder dar mais espaco a capa.
    raiz?.classList.toggle("sem-letra", quer === false);
  }

  return {
    abrir,
    fechar: fecharVitrine,
    atualizar,
    espelharLinhaAtiva,
    mostrarLetra,
    estaAberta: () => aberta,
    /** So para teste: solta o ouvinte de teclado. */
    desmontar: () => globalThis.document?.removeEventListener("keydown", aoTeclar),
  };
}
