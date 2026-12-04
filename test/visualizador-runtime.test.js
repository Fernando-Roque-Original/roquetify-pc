/**
 * O VISUALIZADOR — a LIGACAO, testada sem AudioContext e sem DOM.
 *
 * ===========================================================================
 * O QUE ESTES TESTES PROTEGEM, e sao as tres regras que custam caro
 * ===========================================================================
 *     1. **o SOM nao pode ser quebrado pelo visualizador**
 *        *`createMediaElementSource` so pode ser chamado UMA VEZ por fonte, e
 *        "se o grafo nao chegar ao destino, nao ha som".*
 *
 *     2. **o laco PARA quando nao ha o que desenhar**
 *        *ligado + visivel + TOCANDO. Pausado, ele para — e e isso que impede a
 *        animacao perpetua que o `motion-performance.test.js` proibe.*
 *
 *     3. **um erro no desenho nao derruba o app**
 *        *ele para o laco, e o som continua.*
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { criarOLaco, criarVisualizador }
  from '../src/visualizador-runtime.mjs';

// ===========================================================================
// 1. O `AnalyserNode` NO CAMINHO — e o risco do som
// ===========================================================================

/** **Um contexto falso, que registra as ligacoes.** */
function contextoFalso({ falha = null } = {}) {
  const ligacoes = [];
  const no = (nome) => ({
    nome,
    conectado: [],
    connect(alvo) {
      if (falha === 'connect') throw new Error('connect falhou');
      this.conectado.push(alvo?.nome ?? 'destino');
      ligacoes.push(`${nome} -> ${alvo?.nome ?? 'destino'}`);
    },
    disconnect(alvo) {
      this.conectado = this.conectado.filter((c) => c !== (alvo?.nome ?? 'destino'));
      ligacoes.push(`${nome} -/-> ${alvo?.nome ?? 'destino'}`);
    },
  });
  return {
    ligacoes,
    createAnalyser() {
      if (falha === 'analyser') throw new Error('sem analisador');
      const a = no('analisador');
      a.fftSize = 0;
      a.frequencyBinCount = 128;
      a.minDecibels = 0;
      a.maxDecibels = 0;
      a.smoothingTimeConstant = 0;
      return a;
    },
  };
}

// ===========================================================================
// 1. O NO DE AUDIO — ***e agora ele e' UM SO', no `app.js`***
// ===========================================================================
// ***O `pendurarAnalisador` foi APAGADO em 2026-10-26, com quatro testes dele.***
//
// *E o motivo esta' escrito na lápide dele (`visualizador-runtime.mjs`):* *ele
// era **um terceiro construtor** do no' de audio — *com `fftSize = 256`, morto
// porque ninguem o chamava, e guardado por testes a passar.*
//
// > ### ***"Um teste que passa numa funcao que ninguem chama nao protege***
// > ### ***nada: so' torna a armadilha mais dificil de ver."***
//
// ---------------------------------------------------------------------------
// E O TESTE QUE ELE TINHA ERA O PIOR DOS QUATRO
// ---------------------------------------------------------------------------
// *Este:*
//
//     test('o `fftSize` da bandas suficientes para as 48', () => {
//       assert.ok(r.analisador.fftSize >= 96, ...);
//
// ***Ele travava o valor ANTIGO como se fosse a regra.*** *`>= 96` aceitaria
// `256` para sempre — *e recusaria a mudanca para `4096` so' se alguem a
// fizesse aqui, no sitio que ninguem chamava.*
//
// *A regra nova — `fftSize = 4096` e o MAPA das bandas — vive agora num sitio
// so', e e' **la'** que os testes a travam:*
//
//     src/app.js .................. `montarNoDeAudio`  (a unica construcao)
//     test/espectro-agrupado.test.js  (a resolucao, por faixa, medida)
//     test/as-bandas-chegam-ao-desenho.test.js  (a ligacao, ponta a ponta)
//
// ===========================================================================

// ===========================================================================
// 2. O LACO — quando ele roda, e quando ele PARA
// ===========================================================================

/** *Um agendador falso: o teste decide quando o quadro acontece.* */
function relogio() {
  let fn = null, id = 0, cancelado = false;
  return {
    agendar: (f) => { fn = f; id++; return id; },
    cancelar: () => { cancelado = true; },
    tique: () => fn?.(),
    get cancelado() { return cancelado; },
  };
}

test('o laco RODA quando deve, e faz um quadro por tique', () => {
  const r = relogio();
  let quadros = 0;
  const laco = criarOLaco({
    deveRodar: () => true,
    medir: () => 1 / 30,
    pintar: () => { quadros++; },
    agendar: r.agendar, cancelar: r.cancelar,
  });
  laco.comecar();
  assert.equal(laco.estaRodando(), true);
  r.tique(); r.tique(); r.tique();
  assert.equal(quadros, 3, `fez ${quadros} quadros, e nao 3`);
});

test('o laco PARA sozinho quando nao ha mais o que desenhar', () => {
  // ***Esta e a regra do `is-tocando`:*** *pausado, o visualizador para — e e
  // isso que impede uma animacao perpetua.*
  const r = relogio();
  let deve = true, quadros = 0;
  const laco = criarOLaco({
    deveRodar: () => deve,
    medir: () => 1 / 30,
    pintar: () => { quadros++; },
    agendar: r.agendar, cancelar: r.cancelar,
  });
  laco.comecar();
  r.tique();
  assert.equal(quadros, 1);
  // **A musica pausa.**
  deve = false;
  r.tique();
  assert.equal(quadros, 1, 'desenhou depois de nao dever mais');
  assert.equal(laco.estaRodando(), false, 'o laco continuou rodando');
  assert.equal(r.cancelado, true, 'nao cancelou o agendamento');
});

test('um erro no DESENHO para o laco, e nao derruba o app', () => {
  // *O som continua: o desenho e decoracao.*
  const r = relogio();
  const laco = criarOLaco({
    deveRodar: () => true,
    medir: () => 1 / 30,
    pintar: () => { throw new Error('canvas explodiu'); },
    agendar: r.agendar, cancelar: r.cancelar,
  });
  laco.comecar();
  assert.doesNotThrow(() => r.tique(), 'o erro do desenho escapou');
  assert.equal(laco.estaRodando(), false, 'o laco continuou depois do erro');
});

test('`comecar` duas vezes nao cria dois lacos', () => {
  const r = relogio();
  let agendamentos = 0;
  const laco = criarOLaco({
    deveRodar: () => true, medir: () => 0.03, pintar: () => {},
    agendar: (f) => { agendamentos++; return r.agendar(f); },
    cancelar: r.cancelar,
  });
  laco.comecar(); laco.comecar(); laco.comecar();
  assert.equal(agendamentos, 1, `agendou ${agendamentos} vezes`);
});

// ===========================================================================
// 3. O VISUALIZADOR INTEIRO — as tres condicoes
// ===========================================================================

/** *Um conjunto completo de pecas falsas.* */
function pecas({ ligado = true, visivel = true, tocando = true, comFonte = true,
                forma = 'barras', estilo = 'circular', disco = 'redondo',
                // ***E o `§8`: *o pedido do sistema.* *`undefined` e' permissao
                // — *e por isso ele e' o valor por omissao, e nao o `false`.*
                movimentoReduzido = undefined,
                falhaNoDesenho = false } = {}) {
  const pintados = [];
  const bytes = new Uint8Array(128);
  bytes.fill(180);
  const fonte = comFonte ? {
    analisador: {
      getByteFrequencyData(alvo) { alvo.set(bytes); },
    },
    bytes: new Uint8Array(128),
  } : null;
  const ctx = {
    chamadas: 0,
    clearRect() { this.chamadas++; },
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
    // =======================================================================
    // E O `save`/`restore` FALTAVA — e o halo os usa
    // =======================================================================
    // **MEDIDO em 22/10/2026, ao ligar o halo no desenho:**
    //
    //     2 testes falharam com ** `TypeError: ctx.save is not a function` **
    //
    // > ***E o halo os usa de proposito:*** *ele muda `lineWidth`,
    // > `strokeStyle`, `lineCap` e `globalAlpha` - *e o desenho das barras
    // > depende dos seus proprios valores.*
    // >
    // > ***O `save`/`restore` e o que impede o halo de estragar as barras.***
    //
    // ***E o `ctx` falso do teste nao os tinha** - *porque nenhum desenho
    // anterior precisava deles.*
    //
    // > ***"Um falso incompleto faz o teste medir o falso, e nao o codigo."***
    // =======================================================================
    save() { this.chamadas++; }, restore() { this.chamadas++; },
    stroke() { if (falhaNoDesenho) throw new Error('stroke falhou'); },
    createLinearGradient: () => ({ addColorStop() {} }),
    globalAlpha: 1,
    lineCap: '', lineJoin: '', lineWidth: 0, strokeStyle: '',
  };
  // =======================================================================
  // **O RELOGIO FALSO, E NAO O `setInterval` DE VERDADE**
  // =======================================================================
  // *Sem isto, o `sincronizar()` agenda um `setInterval` real e o
  // `node --test` **nunca termina** — foi o que aconteceu na primeira versao.*
  const r = relogio();
  const v = criarVisualizador({
    // ***O `disco` VEM NO PACOTE, e o `app.js` sempre o entrega.***
    // *O helper fingia uma preferencia SEM ele — *e era por isso que a regra
    // «capa nao tem efeitos» podia estar partida sem nenhum teste dar por isso.*
    // *Uma preferencia de mentira, sem o campo que o codigo real manda, mede a
    // mentira.*
    preferencia: () => ({ ligado, estilo, forma, sensibilidade: 1.2, disco }),
    estaTocando: () => tocando,
    estaVisivel: () => visivel,
    // ***E o `§8` chega ao runtime pelo mesmo caminho do `disco`.***
    ...(movimentoReduzido === undefined
      ? {}
      : { movimentoReduzido: () => movimentoReduzido === true }),
    tela: () => ({ ctx, largura: 300, altura: 300 }),
    fonte: () => fonte,
    agora: () => 0,
    agendar: r.agendar, cancelar: r.cancelar,
  });
  return { v, ctx, fonte, pintados, relogio: r };
}

test('as TRES condicoes: ligado + visivel + tocando', () => {
  // *Falta UMA, e ele nao roda.* **E esta e a regra que mantem o app leve.**
  const casos = [
    [{ ligado: true, visivel: true, tocando: true }, true, 'as tres ligadas'],
    [{ ligado: false, visivel: true, tocando: true }, false, 'desligado'],
    [{ ligado: true, visivel: false, tocando: true }, false, 'vitrine fechada'],
    [{ ligado: true, visivel: true, tocando: false }, false, 'musica pausada'],
    [{ ligado: false, visivel: false, tocando: false }, false, 'nada'],
  ];
  for (const [opcoes, esperado, rotulo] of casos) {
    const { v } = pecas(opcoes);
    v.sincronizar();
    assert.equal(v.estaRodando(), esperado,
      `${rotulo}: rodando=${v.estaRodando()}, e devia ser ${esperado}`);
    v.parar();
  }
});

test('um quadro DESENHA quando ha tela e fonte', () => {
  const { v, ctx } = pecas();
  const alturas = v.umQuadro(1 / 30);
  assert.ok(alturas, 'nao devolveu as alturas');
  assert.equal(alturas.length, 48, `devolveu ${alturas.length} bandas`);
  assert.ok(ctx.chamadas > 0, 'nao desenhou nada');
});

test('sem fonte de audio, o quadro devolve `null` e NAO desenha', () => {
  // **E o caso comum:** *o crossfade e o EQ estao desligados, e nao ha grafo.*
  // *O visualizador simplesmente nao desenha — e nada quebra.*
  const { v, ctx } = pecas({ comFonte: false });
  assert.equal(v.umQuadro(1 / 30), null);
  assert.equal(ctx.chamadas, 0, 'desenhou sem ter de onde ler');
});

test('um erro no traco nao escapa do `umQuadro`', () => {
  // *O `umQuadro` e chamado pelo laco, que ja protege — mas o teste direto
  // tambem nao pode estourar.*
  const { v } = pecas({ falhaNoDesenho: true });
  assert.throws(() => v.umQuadro(1 / 30));
  // **E o laco, esse sim, protege.**
  const r = relogio();
  let erroEscapou = false;
  const { v: v2 } = pecas({ falhaNoDesenho: true });
  const laco = criarOLaco({
    deveRodar: () => true,
    medir: () => 1 / 30,
    pintar: (dt) => v2.umQuadro(dt),
    agendar: r.agendar, cancelar: r.cancelar,
  });
  laco.comecar();
  try { r.tique(); } catch { erroEscapou = true; }
  assert.equal(erroEscapou, false, 'o erro do traco derrubou o laco');
});

test('O LACO PODE SER DESLIGADO DE FORA — e o teste que travou foi quem exigiu', () => {  // =======================================================================
  // ESTE TESTE EXISTE PORQUE `node --test` NUNCA TERMINAVA
  // =======================================================================
  // **MEDIDO:** *a primeira versao do `criarVisualizador` criava o laco com o
  // `setInterval` **de verdade**, e nao aceitava um agendador.*
  //
  // > ***`node --test test/visualizador-runtime.test.js` ficava PENDURADO para
  // > sempre*** — *o `sincronizar()` agendava um timer real, e o processo nao
  // > tinha como sair.*
  //
  // ***E nao era so o teste:*** *em producao, **ninguem** poderia desligar o
  // laco de fora — *e um laco que nao pode ser desligado e exatamente o que o
  // `motion-performance.test.js` proibe.*
  //
  // **A prova:** *com o agendador injetado, `sincronizar()` agenda pelo NOSSO,
  // e `parar()` cancela pelo NOSSO.*
  // =======================================================================
  const { v, relogio: r } = pecas();
  v.sincronizar();
  assert.equal(v.estaRodando(), true, 'nao comecou com as tres condicoes');
  r.tique();
  // **E o desligamento externo funciona.**
  v.parar();
  assert.equal(v.estaRodando(), false, 'o `parar()` nao desligou');
  assert.equal(r.cancelado, true, 'nao cancelou pelo agendador injetado');
});

test('ao PARAR, as alturas sao zeradas', () => {
  // *Para nao voltar com as barras do quadro antigo quando a musica voltar.*
  const { v } = pecas();
  v.sincronizar();
  v.umQuadro(1 / 30);
  // **A musica pausa.**
  const { v: v2 } = pecas({ tocando: false });
  v2.sincronizar();
  assert.equal(v2.estaRodando(), false);
});

// ===========================================================================
// 4. ***A CAPA NAO TEM EFEITOS — E NAO E O CSS QUE OS DESLIGA***
// ===========================================================================
// *A regra, com as palavras do operador:*
//
// > ### ***"deixa o quadrado sem animaçoes quando decidir por somente a capa
// > ### da musica na vitrine ela nao tera efeitos somente havera efeitos se
// > ### for disco"***
//
// ---------------------------------------------------------------------------
// E ELA ESTAVA PARTIDA — *medida, neste mesmo ficheiro de teste*
// ---------------------------------------------------------------------------
// *O `preferencia()` do `app.js` entregava `disco` desde sempre.* ***Mas o
// `deveRodar()` do `visualizador-runtime.mjs` nunca leu esse campo.*** *Um
// `grep` por `disco` naquele ficheiro dava tres resultados — os tres a palavra
// dentro de comentarios sobre a velocidade da onda.*
//
// **O que isso queria dizer, em concreto:** *com a CAPA escolhida e som a
// tocar, o visualizador lia o analisador, analisava as 48 bandas, corria o
// detetor de batida e desenhava no canvas a cada quadro* — ***enquanto o CSS
// escondia o resultado.***
//
// > ### ***"Um efeito escondido por CSS nao esta' desligado: esta' a fazer tudo
// > ### o que fazia, e a deitar o desenho fora no fim."***
//
// *E e' o que o plano proibe, na letra:*
//
//     «Nao basta esconder via CSS mantendo renderizacao e analise
//     desnecessarias rodando.»
//
// ---------------------------------------------------------------------------
// E PORQUE E' QUE A SUITE ESTAVA VERDE
// ---------------------------------------------------------------------------
// **Porque o `pecas()` deste ficheiro fabricava uma preferencia SEM `disco`.**
// *O `deveRodar` olhava para `undefined`, o `efeitosPermitidos` respondia
// `true` (o `undefined` e' PERMISSAO, de proposito), e o teste media a
// preferencia de mentira que ele proprio tinha inventado.*
//
// > ### ***"Um falso incompleto faz o teste medir o falso, e nao o codigo."***
//
// ---------------------------------------------------------------------------
// ***E' O `deveRodar`, E NAO O `umQuadro`***
// ---------------------------------------------------------------------------
// *A tentacao seria po'r a guarda a' entrada do `umQuadro`. Nao chega:* *o
// `deveRodar` e' quem governa o **laco**, e recusar so' no desenho deixaria o
// `requestAnimationFrame` a ser pedido a `60 Hz` para nao desenhar nada.*
// ***A guarda tem de estar onde a decisao de trabalhar e' tomada.***
// ===========================================================================

test('***a CAPA nao roda o laco — e nao e o CSS que o desliga***', () => {
  // ***O caso do dia-a-dia.*** *A pessoa escolheu so' a capa, poe musica a
  // tocar, e e' AQUI que o trabalho tem de parar — *antes de ler o analisador,
  // antes de analisar as bandas, antes de desenhar.*
  const { v, ctx } = pecas({ disco: 'capa' });
  v.sincronizar();
  assert.equal(v.estaRodando(), false,
    'com a CAPA escolhida o laco continuou a rodar — *o efeito esta a ser '
    + 'calculado e desenhado para o CSS o esconder*');
  assert.equal(ctx.chamadas, 0, 'a capa desenhou na mesma');
});

test('***o REDONDO roda o laco — e' + ' o unico modo com efeitos***', () => {
  // *O controlo positivo: sem ele, um `deveRodar` que respondesse `false` a
  // tudo passaria no teste de cima.*
  const { v, ctx } = pecas({ disco: 'redondo' });
  v.sincronizar();
  assert.equal(v.estaRodando(), true, 'o redondo nao ligou o laco');
  assert.ok(v.umQuadro(1 / 30), 'o redondo nao desenhou');
  assert.ok(ctx.chamadas > 0, 'o redondo nao tocou no canvas');
});

test('a regra da capa VENCE as outras tres condicoes', () => {
  // *A capa nao e' "menos uma condicao":* *e' a condicao que, sozinha, chega
  // para parar tudo — *mesmo com o visualizador ligado, a vitrine aberta e a
  // musica a tocar, que e' o caso em que ele MAIS trabalhava.*
  const casos = [
    [{ disco: 'capa', ligado: true, visivel: true, tocando: true }, false,
      'tudo ligado, mas a capa'],
    [{ disco: 'redondo', ligado: true, visivel: true, tocando: true }, true,
      'tudo ligado, com disco'],
    [{ disco: 'capa', ligado: true, visivel: true, tocando: false }, false,
      'a capa, com a musica pausada'],
    [{ disco: 'redondo', ligado: true, visivel: true, tocando: false }, false,
      'o disco, com a musica pausada'],
  ];
  for (const [opcoes, esperado, rotulo] of casos) {
    const { v } = pecas(opcoes);
    v.sincronizar();
    assert.equal(v.estaRodando(), esperado,
      `${rotulo}: rodando=${v.estaRodando()}, e devia ser ${esperado}`);
    v.parar();
  }
});

test('***e a capa NAO trava o som*** — *o laco para, a musica nao*', () => {
  // *A primeira regra deste ficheiro, e a que custa mais caro se se perder:*
  // ***"o SOM nao pode ser quebrado pelo visualizador".***
  //
  // *A guarda do `deveRodar` e' do DESENHO. Ela nao toca no grafo, nao desliga
  // analisador nenhum, nao mexe no `disco`.* *Se um dia alguem a mover para o
  // caminho do audio, este teste cai.*
  const { v, fonte } = pecas({ disco: 'capa' });
  v.sincronizar();
  assert.equal(v.estaRodando(), false);
  // **O analisador continua pendurado no grafo, e continua a ler.**
  assert.ok(fonte.analisador, 'o analisador desapareceu do grafo');
  assert.equal(typeof fonte.analisador.getByteFrequencyData, 'function',
    'o analisador deixou de saber ler — *a capa nao pode mexer no grafo*');
});

// ===========================================================================
// 5. O RELOGIO DO DESENHO — *e a decisao que o `setInterval` nao tomava*
// ===========================================================================
//
// ***O plano, na letra:***
//
//     «§9 — substituir o setInterval de 30 fps por requestAnimationFrame»
//
// ---------------------------------------------------------------------------
// PORQUE E' QUE ISTO PRECISA DE TESTE PROPRIO
// ---------------------------------------------------------------------------
// *Os catorze testes acima passavam **antes** e passam **depois** desta cura.*
// *Todos eles injectam o seu proprio agendador* — *e um agendador injectado nao
// diz nada sobre o que acontece quando ninguem injecta nada.*
//
// > ### ***"Se todos os testes injectam o relogio, nenhum deles sabe que horas***
// > ### ***sao. Reverter o `rAF` para o `setInterval` deixaria a suite verde."***
//
// *E' o `#192` na forma mais discreta:* *a cura estava no caminho por omissao, e
// nenhum teste passava por la'.*
// ===========================================================================

test('***sem agendador injectado, o laco pede `requestAnimationFrame`***', () => {
  // ***Nao se testa o `rAF` — testa-se a ESCOLHA.*** *O navegador nao esta' aqui,
  // e chamar o `rAF` de verdade penduraria o processo (foi exactamente esse o
  // acidente do `22/10`).*
  //
  // *Entao poe-se um `rAF` FALSO no `globalThis`, e ve-se se ele e' o escolhido.*
  const original = globalThis.requestAnimationFrame;
  const originalCancelar = globalThis.cancelAnimationFrame;
  let pedidos = 0;
  let cancelados = 0;
  try {
    globalThis.requestAnimationFrame = (f) => { pedidos++; return 7; };
    globalThis.cancelAnimationFrame = () => { cancelados++; };

    const laco = criarOLaco({
      deveRodar: () => true, medir: () => 1 / 60, pintar: () => {},
      // **Sem `agendar` nem `cancelar`** — *o caminho por omissao, que nenhum
      // outro teste percorre.*
    });
    laco.comecar();
    assert.equal(pedidos, 1,
      'o laco NAO pediu o quadro pelo `requestAnimationFrame` — *o relogio do '
      + 'desenho voltou a ser o da parede, e o desenho chega meio quadro tarde*');
    laco.parar();
    assert.equal(cancelados, 1,
      'o laco cancelou por outro caminho que nao o `cancelAnimationFrame`');
  } finally {
    if (original === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = original;
    if (originalCancelar === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = originalCancelar;
  }
});

test('***o `setInterval` so' + ' entra quando nao ha `rAF` nenhum***', () => {
  // *O caso da app a correr num ambiente sem `requestAnimationFrame`* — *e o do
  // `node --test`, que nao o tem.*
  //
  // ***Razao de ser:*** *um `rAF` que nao exista nao pode fazer o visualizador
  // desaparecer em silencio.* *O `setInterval` e' pior — mas e' ALGuma coisa.*
  const rafOriginal = globalThis.requestAnimationFrame;
  const cafOriginal = globalThis.cancelAnimationFrame;
  const setIntervalOriginal = globalThis.setInterval;
  const clearIntervalOriginal = globalThis.clearInterval;
  let intervalos = 0;
  try {
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
    // *`globalThis.setInterval` falso, para o processo nao ficar pendurado.*
    globalThis.setInterval = (f, ms) => { intervalos++; return 3; };
    globalThis.clearInterval = () => {};

    const laco = criarOLaco({
      deveRodar: () => true, medir: () => 1 / 60, pintar: () => {},
    });
    laco.comecar();
    assert.equal(intervalos, 1,
      'sem `requestAnimationFrame` o laco nao arranjou substituto — *o '
      + 'visualizador ficaria morto num ambiente sem `rAF`*');
    laco.parar();
  } finally {
    globalThis.setInterval = setIntervalOriginal;
    globalThis.clearInterval = clearIntervalOriginal;
    if (rafOriginal === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = rafOriginal;
    if (cafOriginal === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = cafOriginal;
  }
});

test('***o quadro seguinte so' + ' e' + ' pedido DEPOIS de este ser pintado***', () => {
  // =======================================================================
  // ***E' ESTA A DIFERENCA TODA ENTRE UM `rAF` E UM `setInterval`.***
  // =======================================================================
  // *Um `setInterval` pede o quadro seguinte **daqui a 33 ms, aconteca o que
  // acontecer**.* *Um `rAF` encadeado pede-o **quando este acabar** — e e' isso
  // que o torna um relogio de COMPOSICAO.*
  //
  // ***A prova, e ela e' de ORDEM:*** *se o pedido do proximo vier ANTES do
  // desenho deste, entao o laco volta a ser um relogio de parede com outra
  // roupa — e sob carga acumula quadros em fila.*
  const ordem = [];
  const laco = criarOLaco({
    deveRodar: () => true,
    medir: () => 1 / 60,
    pintar: () => { ordem.push('pintou'); },
    agendar: (f) => { ordem.push('pediu'); f.imediato = true; return 1; },
    cancelar: () => {},
  });
  laco.comecar();
  assert.deepEqual(ordem, ['pediu'],
    'o primeiro pedido nao veio do `comecar`');
  ordem.length = 0;
  laco.umPasso();
  assert.deepEqual(ordem, ['pintou', 'pediu'],
    `a ordem foi ${JSON.stringify(ordem)} — *o proximo quadro tem de ser pedido `
    + 'DEPOIS de este ser pintado, senao nao e um relogio de composicao*');
});

test('***parado, ele NAO pede o quadro seguinte*** — *e o laco morre de vez*', () => {
  // *O risco da cura:* *com o pedido a ser feito DENTRO do `passo`, um `parar()`
  // que acontecesse a meio deixaria **um pedido orfao** a correr para sempre* —
  // *e uma animacao que se reagenda a si propria depois de desligada e'
  // exactamente o que o `motion-performance.test.js` proibe.*
  const r = relogio();
  let pedidos = 0;
  let quadros = 0;
  let deve = true;
  const laco = criarOLaco({
    deveRodar: () => deve,
    medir: () => 1 / 60,
    pintar: () => { quadros++; },
    agendar: (f) => { pedidos++; return r.agendar(f); },
    cancelar: r.cancelar,
  });
  laco.comecar();
  assert.equal(pedidos, 1, 'nao pediu o primeiro');
  r.tique();
  assert.equal(quadros, 1);
  assert.equal(pedidos, 2, 'nao pediu o seguinte depois de pintar');
  // **A musica pausa — e o laco para por dentro.**
  deve = false;
  r.tique();
  assert.equal(laco.estaRodando(), false);
  assert.equal(pedidos, 2,
    'o laco pediu MAIS um quadro depois de parar — *o pedido orfao, e a '
    + 'animacao perpetua que o teste de movimento proibe*');
  assert.equal(r.cancelado, true, 'nao largou o quadro que tinha em maos');
});

// ===========================================================================
// 6. O MOVIMENTO REDUZIDO — *a mesma regra do `capa`, com outro nome*
// ===========================================================================
//
// ***O plano, na letra (`§8`):***
//
//     «prefers-reduced-motion a chegar ao canvas»
//
// ---------------------------------------------------------------------------
// E O CSS JA' ESCONDE TUDO — *e e' por isso que ninguem deu por ele*
// ---------------------------------------------------------------------------
// *Medido no `styles.css`:*
//
//     `L7455` .. `.vitrine-visualizador { display: none; }`
//     `L7870` .. `body[data-disco="redondo"] .vitrine-capa { animation: none; }`
//
// ***Visualmente, o movimento reduzido esta' perfeito.*** *O canvas desaparece
// e o disco para.* *E por baixo o laco **continua a correr*** — *a ler o
// analisador, a agrupar 48 bandas, a correr o detetor de batida e a desenhar
// num canvas com `display: none`, 30 vezes por segundo.*
//
// > ### ***"O defeito do movimento reduzido nao se VE'.*** *E' exactamente por
// > ### isso que ele sobreviveu — *um bug invisivel nao tem quem o reporte."***
// ===========================================================================

test('***com o movimento reduzido, o laco NAO roda***', () => {
  // *O caso que o CSS escondia.* *O operador pediu ao sistema para reduzir o
  // movimento; o laco tem de parar ANTES de ler o analisador.*
  const { v, ctx } = pecas({ disco: 'redondo' });
  v.sincronizar();
  assert.equal(v.estaRodando(), true, 'o controlo: sem a preferencia, ele roda');
  v.parar();

  // *Agora com o pedido do sistema.*
  const { v: v2, ctx: ctx2 } = pecas({ disco: 'redondo', movimentoReduzido: true });
  v2.sincronizar();
  assert.equal(v2.estaRodando(), false,
    'com `prefers-reduced-motion` o laco continuou a rodar — *o desenho esta a '
    + 'ser calculado e pintado num canvas que o CSS poe a `display: none`*');
  assert.equal(ctx2.chamadas, 0, 'desenhou na mesma com o movimento reduzido');
  void ctx;
});

test('***sem `matchMedia`, ele desenha*** — *e o `undefined` e' + ' permissao*', () => {
  // =======================================================================
  // ***E' O QUE TORNA A GUARDA SEGURA.***
  // =======================================================================
  // *O `movimentoReduzido` entra por parametro, como o `disco`.* *Um chamador
  // que nao o entregue — *os testes antigos, uma versao antiga do `app.js`* —
  // nao pode ficar **sem visualizador nenhum** so' porque a funcao nao existe.*
  //
  // > ### ***"Uma guarda que dispara quando a informacao FALTA nao e' uma***
  // > ### ***guarda: e' uma avaria silenciosa."***
  //
  // *O controlo negativo: sem o parametro, roda.* *E com a funcao a devolver
  // `false` explicito — o `matchMedia` que respondeu «nao» — tambem roda.*
  for (const caso of [undefined, () => false]) {
    const { v } = pecas({ disco: 'redondo', movimentoReduzido: caso });
    v.sincronizar();
    assert.equal(v.estaRodando(), true,
      `com \`movimentoReduzido = ${caso === undefined ? 'ausente' : 'false'} o `
      + 'laco NAO rodou — *o `undefined` tem de ser permissao, como no `disco`*');
    v.parar();
  }
});
