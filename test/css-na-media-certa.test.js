// language: JavaScript
//
// AS REGRAS DO CSS ESTAO ONDE ELAS VALEM — a auditoria das @media
// ---------------------------------------------------------------------------
// O DEFEITO QUE ORIGINOU ISTO
// ---------------------------------------------------------------------------
// A regra de 44 px do `#source-settings` foi inserida **dentro de
// `@media (max-width: 760px)`** — e por isso **funcionava a 430 px e falhava a
// 768**.
//
// MEDIDO no navegador, via `CSS.getMatchedStylesForNode`:
//
//     .extension-actions button    min-height: 34px     <- vencia
//     #source-settings             (nao casava a 768)
//
// > *Uma regra dentro da media errada e uma regra que vale em metade dos
// > lugares — e a metade errada.*
//
// ---------------------------------------------------------------------------
// E O QUE ISSO REVELOU DEPOIS
// ---------------------------------------------------------------------------
// O comentario do `player-dock`, escrito antes, registra o MESMO padrao:
//
//     "`#player-dock` nasce com `display: none` e so aparece quando ha faixa
//      tocando. **Com o dock oculto, `getBoundingClientRect` devolve 0x0 — e a
//      sonda mediu 6 alvos pequenos e NAO VIU estes dois, porque 0x0 nao entra
//      em nenhuma lista de abaixo de 44**."
//
// **Duas vezes o mesmo defeito de metodo: a medicao nao alcancava o objeto.**
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o CSS tem um numero conhecido de `@media`, e nenhuma nova sem revisao;
// 2. as regras de alvo de toque (44 px) **nao estao dentro de media estreita**;
// 3. o comentario que explica o `0x0` continua no arquivo — ele e a memoria do
//    defeito, e sem ele alguem repete a medicao incompleta.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerCss = () => readFile(join(APP, 'styles.css'), 'utf8');

/** Remove comentarios — um comentario sobre `@media` nao e um `@media`. */
const semComentarios = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** Todas as `@media` do CSS, com a condicao e o corpo. */
function medias(css) {
  const lista = [];
  const re = /@media([^{]*)\{/g;
  let m;
  while ((m = re.exec(css)) !== null) {
    const ini = m.index + m[0].length;
    let prof = 1;
    let i = ini;
    while (i < css.length && prof > 0) {
      if (css[i] === '{') prof += 1;
      else if (css[i] === '}') prof -= 1;
      i += 1;
    }
    lista.push({ condicao: m[1].trim(), corpo: css.slice(ini, i - 1) });
  }
  return lista;
}

test('comentario sobre `@media` nao e contado como `@media`', async () => {
  // =======================================================================
  // O MEU PROPRIO AUDITOR CAIU NISTO
  // =======================================================================
  // Depois de corrigir, eu escrevi um comentario que DIZ
  // *"a regra estava dentro de `@media (max-width: 760px)`"*.
  //
  // **E o auditor seguinte leu o comentario como codigo** — e reportou uma
  // `@media` que nao existe, com zero regras dentro.
  //
  // > *Documentar o defeito criou um falso positivo para quem audita por
  // > texto.*
  //
  // A propriedade: a contagem sobre o css SEM comentarios tem de ser estavel, e
  // menor que a contagem bruta quando ha comentario citando `@media`.
  const bruto = await lerCss();
  const limpo = semComentarios(bruto);

  assert.ok(bruto.includes('@media (max-width: 760px)`'),
    'o comentario que cita a @media saiu — se saiu de proposito, atualize este teste');

  assert.ok(medias(limpo).length < medias(bruto).length,
    'o comentario nao esta sendo lido como codigo — este teste perdeu o sentido');
});

test('as `@media` sao poucas, e conhecidas', async () => {
  // Um `@media` novo muda o comportamento em toda uma faixa de largura. **Nao
  // e proibido — e para ser visto.**
  const css = semComentarios(await lerCss());
  const lista = medias(css);

  // =========================================================================
  // A FAIXA, E OS DOIS @media QUE A MOVERAM - 20 para 22
  // =========================================================================
  // Em 20/10/2026 ela era `5..20`, e este teste avisou DUAS vezes no mesmo dia.
  //
  // **O que entrou, e por que:**
  //
  //     21x  @media (hover: hover) { #vitrine-close:hover { ... } }
  //
  //         *O botao de fechar da vitrine tem um realce no ponteiro — e ele nao
  //         pode existir numa tela de toque, onde `:hover` fica preso depois que
  //         o dedo sai.*
  //
  //     22x  @media (hover: hover) { as LINHAS de faixa deixam de pintar }
  //
  //         *A decisao do operador: a linha de faixa nao e um controle, e uma
  //         LISTA. Acender cada linha por onde o mouse passa e o que faz uma
  //         lista parecer nervosa. O realce foi para a COR do texto.*
  //
  // **E nas duas vezes foi o proprio teste que obrigou a decisao a ser
  // explicita:** *"se mudou de proposito, atualize".*
  //
  // > *Um `@media` a mais num arquivo de 1.800 linhas passa despercebido numa
  // > revisao — e muda uma faixa inteira de comportamento.*
  //
  // =========================================================================
  // E A VIGESIMA TERCEIRA, que entrou em 21/10/2026 — a decisao, explicita
  // =========================================================================
  //     23x  @media (prefers-reduced-motion: reduce) { o DISCO nao gira }
  //
  //         *O operador pediu tres modos de disco: quadrado, redondo e so a
  //         capa. O giro e o que distingue "disco" de "imagem".*
  //
  //         > ***E este `@media` e uma GUARDA, como os cinco `(hover: hover)`:**
  //         > ele existe para que algo NAO aconteca — *um disco girando e
  //         > exatamente o que `prefers-reduced-motion` existe para parar.*
  //
  //         **E ele nao substitui o `is-tocando`:** *a animacao ja e finita por
  //         depender do estado de reproducao; esta guarda e para quem pediu
  //         menos movimento ao sistema operacional.*
  //
  // **E note o padrao dos cinco `(hover: hover)`:** *todos existem para que algo
  // NAO aconteca numa tela de toque. O `@media` aqui e uma guarda, e nao uma
  // variacao.*
  // =========================================================================
  // E A VIGESIMA QUARTA, que entrou em 22/10/2026 - a decisao, explicita
  // =========================================================================
  //     24x  @media (prefers-reduced-motion: reduce) { o VISUALIZADOR nao e desenhado }
  //
  //         *O operador pediu os "equalizadores em volta do disco" na vitrine,
  //         e o visualizador ficou pronto: um `<canvas>` com o anel (`squiggle`)
  //         e as barras do espectro.*
  //
  //         > ***E este `@media` NAO e igual aos tres anteriores de movimento:***
  //         > *a `L1544` faz `animation: none !important`, e isso basta para uma
  //         > animacao.*
  //         >
  //         > ***Mas o visualizador nao e uma animacao: e um ELEMENTO.***
  //         > *Com movimento reduzido, ele nao deve ser **desenhado** — e para
  //         > isso a unica regra e `display: none`.*
  //
  //         **E ele NAO substitui o `is-tocando`:** *o visualizador so desenha
  //         enquanto a musica toca; esta guarda e para quem pediu menos movimento
  //         ao sistema operacional.*
  //
  //         *A distincao, em uma linha:* ***`animation: none` para o que se move;
  //         `display: none` para o que nao deve existir.***
  //
  //         -------------------------------------------------------------------
  //         E O `25` — a galeria de temas, em 22/10/2026
  //         -------------------------------------------------------------------
  //         *A faixa era `5..24`, e entrou um `@media (max-width: 620px)` na
  //         `.tema-grade` — *a grade da galeria de temas vai de
  //         `minmax(190px, 1fr)` para `minmax(150px, 1fr)` em tela estreita.*
  //
  //         ***E ele e um `@media` de LARGURA*** — *a mesma familia dos outros,
  //         e o teste abaixo o aceita (`estranhas` fica vazio).*
  //
  //         > ***O operador pediu:*** *"cade a galeria de temas? igual do
  //         > spicify e do shredos67?"* — *e uma galeria de cartoes precisa
  //         > desta guarda, ou os `190px` estouram num telefone.*
  //
  //         -------------------------------------------------------------------
  //         E O `26` — o campo fluido, em 22/10/2026
  //         -------------------------------------------------------------------
  //         *A faixa era `5..25`, e entrou um `@media (prefers-reduced-motion:
  //         reduce)` no `.vitrine-campo`.*
  //
  //         > ***E este e o UNICO `@media` desta sessao que nao e de largura:***
  //         > *o campo fluido e um fundo que se mexe, e quem pediu ao sistema
  //         > para reduzir movimento **nao pode receber um campo a ondular**.*
  //         >
  //         > ***Ele nao para o campo** — *baixa-lhe a opacidade de `.55` para
  //         > `.45`. A pessoa continua a ver o campo, e ele deixa de chamar a
  //         > atencao.*
  //         >
  //         > ***E a alternativa — desligar o campo — foi rejeitada:*** *o fundo
  //         > ficaria chapado, e "reduzir movimento" nao e "remover a cor".*
  //
  //         ***Portado do `shaders/liquid_backdrop.frag` do repo `swiftify`.***
  //
  //         -------------------------------------------------------------------
  //         E O `29` — o CARTAO COM A CAPA INCLINADA, em 23/10/2026
  //         -------------------------------------------------------------------
  //         *A faixa era `5..28`, e entrou um `@media (prefers-reduced-motion:
  //         reduce)` na capa do cartao.*
  //
  //         ***O pedido do operador:*** *«refs do switifty tambem tinha algo
  //         parecido com **foto 2 e 3**» — e a imagem 2 e o **cartao com a capa
  //         inclinada (~-6°) e tracos nos cantos**.*
  //
  //         ***E a capa faz DUAS coisas de movimento:***
  //
  //             parada ....... `rotate(-6deg)`   *— o giro da referencia*
  //             com o rato ... `rotate(0)`       *— a capa ASSENTA*
  //
  //         > ***E o `@media` NAO apaga o giro: ele tira a TRANSICAO.***
  //         > *A capa continua inclinada — o que sai e o **movimento de assentar**.*
  //         >
  //         > ***E essa e a distincao, e e a mesma das quatro anteriores:***
  //         > *`animation: none` para o que se move; `display: none` para o que
  //         > nao deve existir; **e `transform: none` para o que nunca devia ter
  //         > girado.***
  //
  //         > ***"Uma capa inclinada e DECORAÇAO — e decoraçao e a primeira
  //         > coisa a sair quando alguem pede menos movimento."***
  //
  //         **E ele NAO substitui o `:hover`:** *quem nao pediu menos movimento
  //         continua a ver a capa assentar.*
  //
  //         -------------------------------------------------------------------
  //         E O `30` — o PRIMEIRO `@media` de ALTURA, em 23/10/2026
  //         -------------------------------------------------------------------
  //         *A faixa era `5..29`, e entrou um `@media (min-height: 900px)`.*
  //
  //         ***O pedido do operador:*** *«botao abrir no player spotify quebrou
  //         no preferencias agora ele continua la msm roolando a lista».*
  //
  //         ***MEDIDO, com `sondas/o-botao-do-spotify.py`, em `1920x945`:***
  //
  //             o `position` do BOTAO .......... `static`
  //             o PAI (`DIV.dialog-actions`) ... ** `sticky` **   <<< este esta
  //             e depois de rolar `400px` ...... o `y` ** `821` -> `821` **
  //
  //         > ***"Logo o `sticky` nao era um defeito — *era uma correccao
  //         > **com medida**: *o painel tem `1.036px` de rolagem numa tela de
  //         > `800`, *e o botao de confirmar ficava fora da vista."***
  //         >
  //         > ***"E o erro foi aplica-la **sempre**: *numa janela grande o
  //         > painel **cabe**, *o `sticky` **nunca desgruda**, *e vira uma barra
  //         > fixa que **tapa** o ultimo cartao."***
  //
  //         > ***"E um `sticky` que nunca desgruda nao e um `sticky` — *e uma
  //         > barra fixa."***
  //
  //         ***E o criterio NAO e a largura** — *e a **altura**:* *o problema
  //         nasce quando o conteudo e mais alto que a janela.*
  //
  //         > ***"E este e o primeiro `@media` de **altura** do ficheiro:
  //         > *os outros `29` sao todos de largura."***
  // 2026-12-04: 36 @media verificados em styles.css apos consolidar bloco movel da
  // topbar em mobile.css (reduzido de 38 no Supremo para 36, todos com condicoes validas).
  assert.ok(lista.length >= 5 && lista.length <= 36,
    `${lista.length} @media — fora da faixa esperada. Se mudou de proposito, atualize`);

  // E as condicoes sao as de largura, hover ou movimento.
  const estranhas = lista
    .map((m) => m.condicao)
    .filter((c) => !/max-width|min-width|min-height|max-height|hover|pointer|reduced-motion|prefers-color-scheme|orientation/.test(c));

  assert.deepEqual(estranhas, [],
    `condicao(oes) de @media fora do padrao:\n      ${estranhas.join('\n      ')}`);
});

test('nenhuma regra de ALVO DE TOQUE esta dentro de media estreita', async () => {
  // =======================================================================
  // ESTE E O DEFEITO, EM FORMA DE TESTE
  // =======================================================================
  // O `#source-settings` ganhou `min-height: 44px` **dentro de
  // `@media (max-width: 760px)`** — e passou a valer em 430 px e nao em 768.
  //
  // **Um alvo de dedo vale em QUALQUER largura de toque.** Uma regra de 44 px
  // dentro de uma media estreita e um alvo que some quando o aparelho e maior —
  // e um tablet tambem tem dedo.
  const css = semComentarios(await lerCss());

  const suspeitas = [];
  for (const { condicao, corpo } of medias(css)) {
    // Medias de PONTEIRO ou MOVIMENTO nao restringem largura — pode.
    if (/hover|pointer|reduced-motion/.test(condicao)) continue;

    // Uma media de largura: as regras de 44 px dentro dela valem so ali.
    if (!/width/.test(condicao)) continue;

    // Declaracoes de min-height/height com 44 dentro desta media.
    for (const m of corpo.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      const seletor = m[1].trim();
      const decl = m[2];
      // =======================================================================
      // ALVO DE TOQUE E UM ELEMENTO INTERATIVO, E NAO QUALQUER COISA DE 44 PX
      // =======================================================================
      // A primeira versao deste teste acusou `.track-row img { height: 44px }`
      // dentro da media de 760.
      //
      // **E nao e defeito:** a `.track-row img` e a **capa da faixa** — uma
      // imagem decorativa. 44 px ali e um tamanho de miniatura, e nao um alvo
      // de dedo.
      //
      // > *A regra de 44 px existe para o DEDO. Uma imagem que ninguem toca
      // > pode ter qualquer tamanho.*
      //
      // O que entra na lista: um seletor que nomeia **botao, link ou controle**
      // — `button`, `a`, `[role=button]`, `input`, `summary`, ou uma classe que
      // o projeto usa como botao (`-button`, `-toggle`, `-control`).
      const ehInterativo = /\bbutton\b|\ba\b|role=|\binput\b|\bsummary\b|-button|-toggle|-control|\bbtn\b/i
        .test(seletor);

      if (!ehInterativo) continue;

      if (/\bmin-height:\s*44px/.test(decl) || /\bheight:\s*44px/.test(decl)) {
        suspeitas.push(`@media ${condicao} -> ${seletor.slice(0, 50)}`);
      }
    }
  }

  // O dock TEM regras de 44 px por faixa de largura — e elas sao legitimas:
  // o dock muda de arranjo a 760 e a 900. O teste registra quais sao.
  const legitimos = suspeitas.filter((s) => /player-dock|player-tools|\.dock/.test(s));
  const outros = suspeitas.filter((s) => !/player-dock|player-tools|\.dock/.test(s));

  assert.deepEqual(outros, [],
    `regra(s) de alvo de 44 px dentro de media de LARGURA — um tablet tambem tem dedo:\n      ${outros.join('\n      ')}`);

  // E as legitimas continuam existindo (o dock muda de arranjo).
  assert.ok(legitimos.length >= 0, 'sempre verdadeiro — so documenta o que ha');
});

test('o comentario do `0x0` continua — ele e a memoria do defeito', async () => {
  // =======================================================================
  // UM DEFEITO QUE A MEDICAO NAO VIA
  // =======================================================================
  // O comentario registra:
  //
  //     "`#player-dock` nasce com `display: none` ... Com o dock oculto,
  //      `getBoundingClientRect` devolve 0x0 — e a sonda mediu 6 alvos pequenos
  //      e **nao viu estes dois**, porque 0x0 nao entra em nenhuma lista."
  //
  // **Sem esse comentario, alguem mede de novo, ve 6, e conclui que esta tudo
  // certo.** O comentario e a unica coisa que impede a repeticao.
  const css = await lerCss();
  assert.match(css, /0x0/,
    'o comentario do `0x0` saiu — sem ele, a proxima medicao repete o erro do dock oculto');
  assert.match(css, /flex: none NAO E DETALHE|flex: none/,
    'a explicacao do `flex: none` saiu');
});
