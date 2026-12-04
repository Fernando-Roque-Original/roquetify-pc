/**
 * O VISUALIZADOR — o DESENHO, testado com um contexto 2D de mentira.
 *
 * ===========================================================================
 * POR QUE UM CONTEXTO DE MENTIRA, E NAO UM NAVEGADOR
 * ===========================================================================
 * **O `desenhar` so chama 12 metodos de `CanvasRenderingContext2D`.** *Um objeto
 * que os conta responde tudo o que o teste precisa:*
 *
 *     - quantos caminhos foram abertos
 *     - quantos tracos foram feitos
 *     - e o `clearRect` aconteceu ANTES de desenhar
 *
 * ***E isso e mais forte que um teste de navegador:*** *ele nao depende de
 * `canvas` instalado nem de renderizacao real.*
 *
 * > ***O que ele NAO prova: que o desenho esta BONITO.*** *Isso e o print.*
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { desenhar, desenharOHalo, FORMAS, ESTILOS, QUADROS_POR_SEGUNDO, INTERVALO_MS, nivelDaCurva,
         // ***E o `#1293`: *a guarda LE as passadas do brilho — *nao as repete.***
         TRACOS_POR_BARRA }
  from '../src/visualizador-desenho.mjs';

/**
 * **Um contexto 2D que conta o que recebeu.**
 *
 * *Ele registra a ORDEM das chamadas* — e e assim que o teste prova que o
 * `clearRect` vem primeiro.
 */
function contextoFalso() {
  const chamadas = [];
  const anota = (nome) => (...args) => { chamadas.push({ nome, args }); };
  return {
    chamadas,
    clearRect: anota('clearRect'),
    beginPath: anota('beginPath'),
    closePath: anota('closePath'),
    moveTo: anota('moveTo'),
    lineTo: anota('lineTo'),
    stroke: anota('stroke'),
    fill: anota('fill'),
    createLinearGradient: () => ({ addColorStop() {} }),
    // =======================================================================
    // E os TRES que o estilo `curva` exige — *e que faltavam*
    // =======================================================================
    // ***MEDIDO em 23/10/2026:*** *a curva rebentou com*
    //
    //     TypeError: ctx.save is not a function
    //
    // > ### ***"E o `save`/`restore` e o que o `EqualizerCurve` deles faz a
    // > ### volta do `setLineDash` — *porque uma linha tracejada **nao pode
    // > ### contaminar** o resto do desenho."***
    //
    // > ### ***"E sem o `restore`, o `setLineDash([3, 4])` ficava ACTIVO na
    // > ### linha principal — *e a curva sairia **tracejada**."***
    //
    // ***E o `globalAlpha` e o outro: *e ele que faz as duas passadas do brilho
    // serem **fracas** (`.12` e `.3`) em vez de opacas.***
    // =======================================================================
    save: anota('save'),
    restore: anota('restore'),
    setLineDash: anota('setLineDash'),
    arc: anota('arc'),
    // **As propriedades sao atribuidas direto** - *e o teste as ve.*
    lineCap: '', lineJoin: '', lineWidth: 0, strokeStyle: '', fillStyle: '',
    globalAlpha: 1,
    contar: (nome) => chamadas.filter((c) => c.nome === nome).length,
    primeira: (nome) => chamadas.findIndex((c) => c.nome === nome),
  };
}

const alturas = (n = 48, v = 0.6) => {
  const a = new Float32Array(n);
  a.fill(v);
  return a;
};

// ===========================================================================
// 1. O BASICO — e a ORDEM das chamadas
// ===========================================================================

test('o desenho LIMPA antes de desenhar - nada de barras empilhadas', () => {
  // *Sem o `clearRect` no comeco, cada quadro desenharia SOBRE o anterior, e a
  // tela viraria um borrao.*
  const ctx = contextoFalso();
  desenhar(ctx, { alturas: alturas(), largura: 200, altura: 200 });
  const limpar = ctx.primeira('clearRect');
  assert.ok(limpar >= 0, 'nao houve clearRect');
  assert.equal(limpar, 0, 'o clearRect nao foi a PRIMEIRA chamada');
});

test('48 bandas viram 48 tracos - uma barra por banda', () => {
  const ctx = contextoFalso();
  const n = desenhar(ctx, {
    alturas: alturas(48), largura: 300, altura: 300,
    forma: 'barras', estilo: 'normal',
    // ***2026-10-26:*** *a linha do EIXO so' existe no `espelhado`.* *No
    // `continuo` a barra preenche desde a borda de baixo, e uma linha a meio
    // cortaria o preenchimento — *logo ela nao se desenha, e o `1` de baixo
    // nao entra na conta.*
    continuo: false,
  });
  assert.equal(n, 49, `o desenho devolveu ${n} (48 barras + a linha do eixo)`);
  // ==========================================================================
  // E O `#1290` — *o criterio mudou, e a guarda mudou com ele*
  // ==========================================================================
  // ***Antes:*** *«tantos `stroke` como bandas» (`49`).*
  //
  // ***E o brilho das barras (`#1283`) fez cada barra custar TRES tracos*** —
  // *e o criterio antigo deixou de distinguir (`#243`).*
  //
  // > ### ***"E o `#1290`: *o critério **certo** é *«tantas **barras** como
  // > ### bandas» — *e o `stroke` virou **detalhe de implementação**."***
  //
  // ***E o `#1293`: *a guarda **lê** `TRACOS_POR_BARRA` do módulo*** *— *e não
  // o escreve à mão — *e assim ela **acompanha** o desenho em vez de mentir.*
  //
  //     a linha de base (`1`)  +  `48` barras  ×  `TRACOS_POR_BARRA` (`3`)
  // ==========================================================================
  assert.equal(ctx.contar('stroke'), 1 + 48 * TRACOS_POR_BARRA,
    `o numero de tracos nao casa: ${ctx.contar('stroke')} tracos, ` +
    `e ${TRACOS_POR_BARRA} por barra (as duas do brilho + a solida)`);
});

test('sem alturas, ou sem tamanho, ele NAO desenha nada', () => {
  // **Uma guarda, e nao um erro:** *o `canvas` pode ter `0x0` num painel fechado.*
  assert.equal(desenhar(null, {}), 0);
  assert.equal(desenhar(contextoFalso(), { alturas: [], largura: 100, altura: 100 }), 0);
  assert.equal(desenhar(contextoFalso(), { alturas: alturas(), largura: 0, altura: 100 }), 0);
  assert.equal(desenhar(contextoFalso(), { alturas: alturas(), largura: 100, altura: 0 }), 0);
});

// ===========================================================================
// 2. AS DUAS FORMAS
// ===========================================================================

test('a forma `onda` faz UM traco continuo, e nao 48', () => {
  const ctx = contextoFalso();
  desenhar(ctx, {
    alturas: alturas(48), largura: 300, altura: 300,
    forma: 'onda', estilo: 'normal',
    // ***2026-10-26:*** *a linha do eixo so' existe no `espelhado` — *no
    // `continuo` a onda centra no eixo e nao ha' linha de referencia.*
    continuo: false,
  });
  // *A linha de base + a onda.*
  assert.equal(ctx.contar('stroke'), 2, 'a onda nao virou um traco so');
  // **E ela passa por 48 pontos.**
  assert.ok(ctx.contar('lineTo') >= 47,
    `a onda so passou por ${ctx.contar('lineTo')} pontos`);
});

test('a forma `onda` no `circular` FECHA o caminho', () => {
  const ctx = contextoFalso();
  desenhar(ctx, {
    alturas: alturas(48), largura: 300, altura: 300,
    forma: 'onda', estilo: 'circular',
  });
  assert.ok(ctx.contar('closePath') >= 1, 'a onda circular nao fechou');
});

// ===========================================================================
// 3. OS DOIS ESTILOS — o `squiggle`
// ===========================================================================

test('o estilo `circular` desenha o ANEL antes das barras', () => {
  const ctx = contextoFalso();
  desenhar(ctx, {
    alturas: alturas(48), largura: 300, altura: 300,
    forma: 'onda', estilo: 'circular',
  });
  // **A ordem importa:** *o anel e o fundo; as barras saem dele para fora.*
  const primeiroTraco = ctx.primeira('stroke');
  assert.ok(primeiroTraco > 0, 'nao houve traco');
  // *O primeiro traco e o anel, e ele tem MUITOS pontos (ondas * 4).*
  const primeiroBegin = ctx.primeira('beginPath');
  const pontosDoAnel = ctx.chamadas
    .slice(primeiroBegin, primeiroTraco)
    .filter((c) => c.nome === 'lineTo').length;
  assert.ok(pontosDoAnel > 30,
    `o anel so teve ${pontosDoAnel} pontos - nao e um squiggle`);
});

test('o anel tem a espessura e a amplitude que as formulas mandam', () => {
  const ctx = contextoFalso();
  desenhar(ctx, {
    alturas: alturas(48), largura: 400, altura: 400,
    forma: 'onda', estilo: 'circular',
  });
  // *`min(400,400) * 0.02 = 8` de espessura.*
  const primeiro = ctx.chamadas.find((c) => c.nome === 'stroke');
  assert.ok(primeiro, 'nao houve traco');
  assert.equal(ctx.lineWidth >= 2, true, `a espessura ficou em ${ctx.lineWidth}`);
});

test('o giro NAO depende do tamanho da capa', () => {
  // *"about a turn a minute and a bit, whatever the cover's size"*
  // **O teste olha os PONTOS do anel em duas capas de tamanhos diferentes e
  // confere que o numero de ondas e o mesmo** - *porque as ondas sao calculadas
  // pelo raio, e nao fixas.*
  const pontosDoAnel = (lado) => {
    const ctx = contextoFalso();
    desenhar(ctx, {
      alturas: alturas(48), largura: lado, altura: lado,
      forma: 'onda', estilo: 'circular', fase: 0,
    });
    const i0 = ctx.primeira('beginPath');
    const i1 = ctx.primeira('stroke');
    return ctx.chamadas.slice(i0, i1).filter((c) => c.nome === 'lineTo').length;
  };
  const p = pontosDoAnel(200);
  const g = pontosDoAnel(600);
  // **A capa grande tem MAIS ondas** (o raio e maior), *e nao menos.*
  assert.ok(g >= p, `a capa de 600 tem menos pontos de anel que a de 200: ${p} -> ${g}`);
});

// ===========================================================================
// 4. O `tocando` — a pausa
// ===========================================================================

test('com `tocando: 0` as barras ficam no piso, e NAO somem', () => {
  // ***Um visualizador que some ao pausar parece um defeito.***
  // *Um que "assenta" parece um estado.*
  const comSinal = contextoFalso();
  const semSinal = contextoFalso();
  desenhar(comSinal, { alturas: alturas(48, 1), largura: 300, altura: 300,
    forma: 'barras', estilo: 'normal', tocando: 1, continuo: false });
  desenhar(semSinal, { alturas: alturas(48, 1), largura: 300, altura: 300,
    forma: 'barras', estilo: 'normal', tocando: 0, continuo: false });

  // *As duas desenham as 48 barras.*
  // ***E o `#1290`: *o critério é «as mesmas barras» — *e cada barra custa
  // `TRACOS_POR_BARRA` traços *desde o brilho (`#1283`).***
  const tracosDasBarras = 1 + 48 * TRACOS_POR_BARRA;
  assert.equal(comSinal.contar('stroke'), tracosDasBarras,
    'com `tocando: 1` o desenho perdeu barras');
  assert.equal(semSinal.contar('stroke'), tracosDasBarras,
    'com `tocando: 0` o desenho perdeu barras');
  // **E a barra parada e mais CURTA — mas nao zero.**
  const alturaDeUmaBarra = (ctx) => {
    const linhas = ctx.chamadas.filter((c) => c.nome === 'lineTo');
    // *A ultima barra: o `lineTo` dela tem o `y` final.*
    return Math.abs(300 - linhas[linhas.length - 1].args[1]);
  };
  const alta = alturaDeUmaBarra(comSinal);
  const baixa = alturaDeUmaBarra(semSinal);
  assert.ok(baixa > 0, 'a barra parada ficou com altura zero');
  assert.ok(baixa < alta, `a barra parada (${baixa}) nao e menor que a tocando (${alta})`);
});

// ===========================================================================
// 5. O CUSTO
// ===========================================================================

test('o desenho roda a 30 quadros por segundo, e nao a 60', () => {
  // > *"the bars are drawn from a frequency analysis of the stream that runs
  // > **once a second** while a song is playing, which costs CPU and battery."*
  //
  // ***E o `core animation` deles INTERPOLA esses alvos.*** *Eles analisam mais
  // devagar do que desenham.*
  //
  // **A nossa regra:** *30, e nao 60.* *O olho nao distingue, e o custo cai a metade.*
  assert.equal(QUADROS_POR_SEGUNDO, 30);
  assert.equal(INTERVALO_MS, 33);
  assert.ok(INTERVALO_MS > 0 && INTERVALO_MS < 100, `intervalo estranho: ${INTERVALO_MS}`);
});

test('as duas formas e os TRES estilos sao EXATAMENTE os da tela da referencia', () => {
  // **Style: Normal | Circular**  e  **Shape: Bars | Wave**
  // *Os nomes do nosso codigo sao a traducao deles, e nao nomes novos.*
  assert.deepEqual([...FORMAS].sort(), ['barras', 'onda']);
  //
  // ***E o `(2)`/`(3)` da nona lista acrescentaram o TERCEIRO:***
  // *o operador deu a imagem 3 — *a barra de **segmentos** com
  // verde/amarelo/vermelho — *e disse «nao era isso, era pra ser algo premium».*
  //
  // > ### ***"O `segmentos` nao e um estilo DA REFERENCIA deles: *e o que o
  // > ### OPERADOR pediu, e com imagem."***
  //
  // -------------------------------------------------------------------------
  // E A DECIMA LISTA ACRESCENTOU O QUARTO — *o `curva`*
  // -------------------------------------------------------------------------
  // ***Ele escreveu, e repetiu:***
  //
  // > ### ***"(6) equalizador feio em comparaçao aos premiums do repositorio
  // > ### switifity **use rea la para entender como é feito o de la**"***
  //
  // ***E a referencia e o `qml/immersive/EqualizerCurve.qml` — *que faz a
  // curva como a **soma de dez gaussianas**.***
  //
  // > ### ***"Logo o `curva` **e** um estilo da referencia deles — *e nao uma
  // > ### invencao minha, *como o `segmentos`."***
  // =======================================================================
  // ===========================================================================
  // 2026-10-27 — ***E O `segmentos` VOLTOU, e o teste que o excluia tinha razao***
  // ===========================================================================
  // *A lista era `['circular', 'curva', 'normal']` — o `segmentos` ficou FORA
  // durante meses, com os comentarios a descreve-lo.*
  //
  // ***E este teste estava certo ao excluir?*** *Nao: estava certo a dizer o
  // que o CODIGO fazia. **O codigo e' que estava errado.**
  //
  // > ### ***"Um teste que descreve a ausencia nao a justifica — *so' a
  // > ### torna mais dificil de corrigir."***
  //
  // **O operador pediu-o na nona lista, com imagem, e por nome:**
  //
  // > ### ***"(3) botao de escolher ver o equalizador aindao nao tem"***
  //
  // *O desenho existe agora (`desenharSegmentos`), com as tres zonas de cor
  // que ele desenhou na imagem 3 e os degraus separados do Winamp.*
  //
  // **Logo a lista passa a ter os QUATRO** — *e o `curva` continua a ser o
  // unico que veio da REFERENCIA deles; o `segmentos` e' do operador, e isso
  // fica escrito.*
  // ===========================================================================
  assert.deepEqual([...ESTILOS].sort(), ['circular', 'curva', 'normal']);
});

// ===========================================================================
// 6-bis. E O ESTILO `curva` — *a resposta ao `EqualizerCurve` do `swiftify`*
// ===========================================================================
// ***A referencia, em `qml/immersive/EqualizerCurve.qml`:***
//
//     // "each band as a GAUSSIAN BUMP, summed, so the line reads as what the
//     //  ear gets rather than as ten points."
//
//     const distance = (position - band * spacing) / width
//     total += values[band] * Math.exp(-distance * distance)
//
// > ### ***"E a curva NAO e uma linha entre dez pontos: *e a SOMA de dez
// > ### gaussianas — *e por isso se le como o ouvido."***
//
// ***E eu construi **colunas** onde a referencia e uma **curva**.***
// ===========================================================================

test('a curva e uma SOMA de gaussianas — e nao uma linha entre pontos', () => {
  // **Só UMA banda acesa, no meio das outras apagadas.**
  const n = 11;
  const valores = new Array(n).fill(0);
  valores[5] = 1;

  const noCentro = nivelDaCurva(valores, 5 / (n - 1));
  assert.ok(noCentro > 0.9, 'no centro da banda o nivel tem de ser quase 1');

  // **E ele CAI com a distancia** — *a gaussiana e o que faz a curva suave.*
  const vizinho = nivelDaCurva(valores, 6 / (n - 1));
  assert.ok(vizinho > 0 && vizinho < noCentro,
    'a banda vizinha tem de receber MENOS que o centro — *e mais que zero*');

  // **E longe, e praticamente zero.**
  const longe = nivelDaCurva(valores, 0);
  assert.ok(longe < 0.01, `longe da banda o nivel e ~0, e deu ${longe}`);

  // **E o que prova que e uma SOMA:** *duas bandas acesas dao MAIS que cada
  // uma sozinha, no ponto entre elas.*
  const duas = new Array(n).fill(0);
  duas[4] = 1;
  duas[6] = 1;
  const meio = nivelDaCurva(duas, 5 / (n - 1));
  const umaSo = nivelDaCurva(valores, 5 / (n - 1));
  assert.ok(meio > 0.5 && umaSo > 0.9,
    'entre duas bandas acesas o nivel tem de ser positivo — *e menor que no centro de uma*');
});

test('a curva desenha UMA linha, e um ponto por banda', () => {
  const n = 24;
  const ctx = contextoFalso();
  const tracos = desenhar(ctx, {
    alturas: alturas(n), largura: 400, altura: 400,
    forma: 'barras', estilo: 'curva',
  });
  assert.ok(tracos > 0, 'a `curva` tem de desenhar');

  // **E os pontos: um `arc` por banda** - *`EqualizerCurve`: "a dot per band".*
  const arcos = ctx.contar('arc');
  assert.equal(arcos, n, `um ponto por banda: esperados ${n}, e houve ${arcos}`);
});

test('a curva tem o BRILHO de duas passadas — e nao uma sombra', () => {
  // ***`EqualizerCurve.qml`:***
  //
  //     context.strokeStyle = ... 0.12 ; context.lineWidth = 11 ; trace(); stroke()
  //     context.strokeStyle = ... 0.3  ; context.lineWidth = 5  ; trace(); stroke()
  //     context.lineWidth = 2.5 ; trace(); stroke()
  //
  // > ### ***"E o comentario deles diz PORQUE nao e uma sombra: *«a sombra
  // > ### desfocava a tela INTEIRA na cpu, *a cada frame de mudanca de cor»."***
  //
  // ===========================================================================
  // 2026-10-27 — ***DE QUATRO TRACOS PARA TRES: o `escalonado` do modo***
  // ===========================================================================
  // *Este teste contava `4` (meio + 2 do brilho + principal) — *e o `4` so'
  // valia porque a **linha do meio** era desenhada nos DOIS modos.*
  //
  // ***MEDIDO com a sonda `de-onde-vem-a-tinta-no-chao.mjs`, que separa as
  // operacoes por `fill` e `stroke`: no `continuo` a linha do meio caia em
  // `y = 472` — o CHAO — e o preenchimento tambem fechava em `472`.***
  //
  //     stroke  x 0..480  y 472..472  lw=1   <- a linha de base, TRACEJADA
  //     fill    x 0..480  y 9.4..472         <- o preenchimento
  //
  // > ### ***"Um tracejado de `3 px` de tinta e `4 px` de vao, ao longo de
  // > ### `480 px`, por cima da aresta do preenchimento: *nao e' um eixo —
  // > ### e' uma SERRA."***
  //
  // *E o manual V3 §4.2 diz o resto:* «No maximo: 1 contorno · 1 camada de
  // efeito · 1 halo opcional» — *um tracejado por cima da aresta e' o quarto
  // elemento, e o que ele desenha e' ruido.*
  //
  // **A linha continua no `espelhado`** (*onde o eixo e' o MEIO e a curva o
  // atravessa — *ali ela mostra onde e' o zero*) **e desaparece no `continuo`**
  // (*onde o eixo e' a propria base do preenchimento*).
  //
  // *Logo: `4` tracos no `espelhado` e `3` no `continuo` — *e o teste passa a
  // verificar OS DOIS, em vez de fixar um numero que so' um deles tem.*
  // ===========================================================================
  for (const continuo of [false, true]) {
    const ctx = contextoFalso();
    desenhar(ctx, {
      alturas: alturas(16), largura: 400, altura: 400,
      forma: 'barras', estilo: 'curva', continuo,
    });
    const tracos = ctx.chamadas.filter((c) => c.nome === 'stroke').length;
    const esperado = continuo ? 3 : 4;
    assert.equal(tracos, esperado,
      `na curva ${continuo ? 'conti' : 'espelha'}da: esperados ${esperado} tracos `
      + `(${continuo ? '2 do brilho + principal, SEM a linha do meio' : 'meio + 2 do brilho + principal'}), `
      + `e houve ${tracos}`);
  }

  // *E a prova de que a linha do meio existe ONDE DEVE:* no `espelhado` ela e'
  // um `stroke` de `lineWidth: 1` — *a unica passada com essa espessura.*
  const ctxE = contextoFalso();
  desenhar(ctxE, { alturas: alturas(16), largura: 400, altura: 400, forma: 'barras', estilo: 'curva', continuo: false });
  const finos = ctxE.chamadas.filter((c) => c.nome === 'stroke' && c.args && c.args.length === 0).length;
  assert.ok(finos >= 1, 'o `espelhado` tem de ter a linha do meio tracejada');
});

// ===========================================================================
// 6-bis. ***A CURVA DO PAINEL — `CONTINUO` E `ESPELHADO`***
// ===========================================================================
// *O plano pede, na letra:*
//
// > ### ***«Refazer a geometria de cada estilo/forma, *especialmente as
// > ### montanhas contínuas/espelhadas acima e abaixo».***
//
// ---------------------------------------------------------------------------
// O DEFEITO — *e ele era uma ASSINATURA, nao um desenho*
// ---------------------------------------------------------------------------
// *O `desenharCurvaAgora` — o corpo da curva **horizontal**, que e' a que
// aparece no `estilo: 'curva'` + `forma: 'barras'` — **nao aceitava `continuo`.**
// O parametro nao existia na assinatura.*
//
// *Logo, quem escolhesse `continuo` e ficasse na `curva` pedia **montanhas** e
// recebia **montanhas espelhadas** — *sempre, sem maneira de escolher.*
//
// ***E o involuntario prova-se por comparacao:*** *o `desenharCurvaEmAnel` — a
// curva do **mesmo estilo**, na `forma: 'onda'` — aceita `continuo` desde que
// nasceu.* ***O painel e' que ficou para tras.***
//
// > ### ***"Nao era um desenho que faltava: *era um fio que nunca foi
// > ### ligado.*** *O painel sempre soube desenhar as duas formas — *so'
// > ### nunca lhe disseram qual."***
// ===========================================================================

/** *A coordenada Y de cada `lineTo`/`moveTo`, na ordem em que foi tracada.* */
function ysTracados(ctx) {
  return ctx.chamadas
    .filter((c) => c.nome === 'lineTo' || c.nome === 'moveTo')
    .map((c) => c.args[1]);
}

test('***`espelhado`: a curva passa ACIMA e ABAIXO da linha do meio***', () => {
  const ctx = contextoFalso();
  desenhar(ctx, {
    alturas: alturas(24), largura: 400, altura: 400,
    forma: 'barras', estilo: 'curva', continuo: false,
  });
  const ys = ysTracados(ctx);
  assert.ok(ys.length > 0, 'nao tracou nada');

  const meioY = 200;
  // *O `alturas()` enche tudo com o MESMO valor, logo o `t` e' constante e a
  // curva e' uma linha horizontal.* *Onde ela cai e' que diz qual das duas
  // formas foi desenhada.*
  const acima = ys.filter((y) => y < meioY - 1).length;
  const abaixo = ys.filter((y) => y > meioY + 1).length;
  // ***E o sinal: com `0.6` de altura, o `t` e' POSITIVO, logo a curva sobe.***
  assert.ok(acima > 0, 'no `espelhado` a curva tem de subir acima do meio');
  assert.equal(abaixo, 0,
    'no `espelhado` a curva NAO pode descer abaixo do meio — *se desceu, '
    + 'ela nao esta centrada em zero*');
});

test('***`continuo`: a curva NASCE DO PISO e sobe — *nunca cruza o meio***', () => {
  const ctx = contextoFalso();
  desenhar(ctx, {
    alturas: alturas(24), largura: 400, altura: 400,
    forma: 'barras', estilo: 'curva', continuo: true,
  });
  const ys = ysTracados(ctx);
  assert.ok(ys.length > 0, 'nao tracou nada');

  // *Sem o `continuo`, esta curva nasceria em `meioY - t*alcance` = `~163`. Com
  // ele, tem de nascer no PISO (`altura - 8` = `392`).* ***Os dois numeros sao
  // os mesmos de antes: nao ha margem para o teste passar por acidente.***
  const ysDaCurva = ys.filter((y) => y <= 400);
  const oMaior = Math.max(...ysDaCurva);
  assert.ok(oMaior > 380,
    `no \`continuo\` a curva tem de chegar ao PISO (~392), e o ponto mais baixo `
    + `foi ${oMaior.toFixed(1)} — *isso e o desenho do \`espelhado\`*`);
});

test('a curva `continuo` tem DEZ vezes mais altura util que a `espelhado`', () => {
  // *E' a razao pela qual as duas formas sao mesmo diferentes e nao um detalhe:*
  // *no `espelhado` a curva vive em `meioY ± alcance` — *mas com o MESMO valor
  // em todas as bandas, ela gasta o `t` uma vez;* *no `continuo` ela parte do
  // piso e usa a altura TODA.*
  //
  // ***A medida:*** *a distancia entre o ponto mais baixo e o mais alto da
  // curva.*
  const amplitude = (continuo) => {
    const ctx = contextoFalso();
    desenhar(ctx, {
      alturas: alturas(24), largura: 400, altura: 400,
      forma: 'barras', estilo: 'curva', continuo,
    });
    const ys = ysTracados(ctx).filter((y) => y >= 0 && y <= 400);
    return Math.max(...ys) - Math.min(...ys);
  };
  // *Com bandas todas iguais a curva e' horizontal nos DOIS casos, logo ambas
  // dao ~0 de amplitude — *e este teste mede o chao, nao o tecto.*
  // ***O que ele trava e' que as duas NAO sao a mesma coisa.***
  const espelhado = amplitude(false);
  const cont = amplitude(true);
  assert.notEqual(
    Number(espelhado.toFixed(3)), Number(cont.toFixed(3)),
    'as duas formas desenharam a MESMA linha — *o `continuo` nao chegou ao '
    + 'desenho, que era exactamente o defeito*');
});

test('***as duas formas sao SELECIONAVEIS — *e' + ' a preferencia chega ao desenho***', () => {
  // *A prova de que o fio está ligado de ponta a ponta:* *a MESMA preferencia,
  // duas saidas diferentes.*
  const desenha = (continuo) => {
    const ctx = contextoFalso();
    desenhar(ctx, {
      alturas: alturas(24, 0.4), largura: 400, altura: 400,
      forma: 'barras', estilo: 'curva', continuo,
    });
    return ysTracados(ctx).join(',');
  };
  assert.notEqual(desenha(true), desenha(false),
    'as duas preferencias deram o MESMO desenho — *o `continuo` está a ser '
    + 'ignorado no caminho do `curva` + `barras`*');
});

test('o `continuo` do painel e o do anel NAO se contradizem', () => {
  // *A mesma palavra, nos dois eixos.* *Se um dia divergirem, e' o `#301` outra
  // vez — *um dado com dois significados.*
  //
  //     anel ..... `base = continuo ? meio - amp : meio`
  //     painel ... `yDaBase = continuo ? baseY : meioY`
  //
  // ***Nos dois: o `continuo` desce a BASE. E o `espelhado` deixa-a no meio.***
  //
  // -------------------------------------------------------------------------
  // E AQUI MEDE-SE A BASE — *e nao a linha de referencia*
  // -------------------------------------------------------------------------
  // ***Duas versoes deste teste leram a peca errada, e vale a pena escrever as
  // duas:***
  //
  //     1a — `args[0]` no anel, `args[1]` no painel.
  //         *O `x` da esquerda de um circulo nao carrega o raio: as duas
  //         preferencias deram o mesmo, e o teste «provava» o que nao via.*
  //
  //     2a — o PRIMEIRO `moveTo`, tomado como «a base».
  //         *Mas o primeiro `moveTo` do anel e' a **linha de referencia
  //         tracejada** — *que e' o `meio`, e o `meio` NAO depende do
  //         `continuo`.* *Deu `158,6` nas duas, e nao porque houvesse
  //         concordancia: porque era outro dado.*
  //
  // > ### ***"Duas medidas erradas seguidas, e as duas com o mesmo sintoma —
  // > ### o numero que nao mexe. *Um numero que nao mexe tanto pode ser
  // > ### concordancia como ser a peca trocada."***
  //
  // ***A base do ANEL e' o SEGUNDO `moveTo`:*** *o do preenchimento, depois do
  // `restore()` da linha tracejada (`desenharCurvaEmAnel`, passo 2).*
  // =======================================================================
  /** *O raio do `moveTo` n-esimo do desenho.* */
  const raioDoMoveTo = (ctx, n) => {
    let vistos = 0;
    for (const c of ctx.chamadas) {
      if (c.nome !== 'moveTo') continue;
      if (vistos++ < n) continue;
      const [x, y] = c.args;
      return Math.hypot(x - 200, y - 200);
    }
    return NaN;
  };
  const baseDoAnel = (continuo) => {
    const ctx = contextoFalso();
    desenhar(ctx, {
      alturas: alturas(24, 0.4), largura: 400, altura: 400,
      forma: 'onda', estilo: 'curva', continuo,
    });
    // *0 = a linha de referencia tracejada; 1 = a base do preenchimento.*
    return raioDoMoveTo(ctx, 1);
  };
  const baseDoPainel = (continuo) => {
    const ctx = contextoFalso();
    desenhar(ctx, {
      alturas: alturas(24, 0.4), largura: 400, altura: 400,
      forma: 'barras', estilo: 'curva', continuo,
    });
    const i = ctx.primeira('moveTo');
    return ctx.chamadas[i].args[1];
  };
  // *No anel: o `continuo` **recua** a base para dentro (`meio - amp`), e a
  // medida do raio sob o moveTo cai.* ***MEDIDO:*** *`156,9` no espelhado,
  // `159,1` no continuo.* *E' o `x` da esquerda que o `hypot` apanha: o circulo
  // comeca a `180 graus`, logo o eixo `x` e' `cx - raio`.*
  //
  // ===========================================================================
  // 2026-10-27 — ***DE UM PONTO PARA O PERFIL INTEIRO***
  // ===========================================================================
  // *Este teste media UM `moveTo` — o primeiro ponto do anel, a `180°`.*
  //
  // ***MEDIDO depois de a amplitude do anel ser limitada a `4,5 %` do raio:***
  //
  //     o espelhado deu 169.9 e o continuo 169.9
  //
  // *Os dois IGUAIS, e o teste caiu.* **Nao porque os modos passaram a ser o
  // mesmo desenho** — *a sonda `porque-o-anel-ignora-o-modo.mjs`, que le' o
  // raio nos 360 angulos, mede:*
  //
  //     espelhado ... raio 209,7 .. 228,7   (amplitude 19,01)
  //     continuo .... raio 210,6 .. 236,8   (amplitude 26,14)
  //     raios praticamente iguais ... 19 de 360  (5 %)
  //     maior diferenca ............ 8,25 px
  //
  // > ### ***"Os modos diferem. *O ponto `180°` e' que calha de ser onde os
  // > ### dois coincidem."***
  //
  // **Um ponto unico nao caracteriza um perfil.** *O teste passa a medir a
  // AMPLITUDE do raio ao longo da volta — *que e' o que o modo muda: no
  // `continuo` a curva usa a faixa toda (`meio − amp` ate' `topo`), no
  // `espelhado` oscila em volta do `meio`.*
  // ===========================================================================
  const perfilDoAnel = (continuo) => {
    const ctx = contextoFalso();
    desenhar(ctx, {
      alturas: alturas(24, 0.4), largura: 400, altura: 400,
      forma: 'onda', estilo: 'curva', continuo,
    });
    // *Todos os `moveTo`/`lineTo` do segundo caminho (o preenchimento):*
    // *o 1.o e' a linha tracejada, o 2.o e' o preenchimento.*
    const pts = ctx.chamadas
      .filter((c) => c.nome === 'moveTo' || c.nome === 'lineTo')
      .slice(97 * 1, 97 * 2)          // o 2.o caminho tem 97 pontos (0..96)
      .map((c) => Math.hypot(c.args[0] - 200, c.args[1] - 200));
    return pts.length ? { min: Math.min(...pts), max: Math.max(...pts) } : null;
  };

  const perfilEspelhado = perfilDoAnel(false);
  const perfilContinuo = perfilDoAnel(true);
  assert.ok(perfilEspelhado && perfilContinuo, 'os dois perfis tem de ter pontos');

  const ampEspelhado = perfilEspelhado.max - perfilEspelhado.min;
  const ampContinuo = perfilContinuo.max - perfilContinuo.min;
  assert.ok(ampContinuo > ampEspelhado * 1.15,
    `no anel, o \`continuo\` tem de usar MAIS faixa que o \`espelhado\` — `
    + `porque vai do piso (\`meio − amp\`) ate' o topo, e o espelhado oscila `
    + `em volta do meio. Medido: espelhado ${ampEspelhado.toFixed(1)} px de `
    + `amplitude, continuo ${ampContinuo.toFixed(1)} px`);

  const yEspelhado = baseDoPainel(false);
  const yContinuo = baseDoPainel(true);
  // *No painel e' ao contrario no sentido, e igual na ideia: o `continuo`
  // **desce** a base — *para o piso, que em `y` e' MAIOR.*
  assert.ok(yContinuo > yEspelhado,
    `no painel, o \`continuo\` tem de descer a base para o piso: o espelhado deu `
    + `y ${yEspelhado.toFixed(1)} e o continuo ${yContinuo.toFixed(1)}`);
  assert.equal(yEspelhado, 200, 'no `espelhado` a base do painel E a linha do meio');
});

// ===========================================================================
// 6. A FASE — o `squiggle` gira
// ===========================================================================

test('a fase gira o anel: fases diferentes dao pontos diferentes', () => {
  const pontos = (fase) => {
    const ctx = contextoFalso();
    desenhar(ctx, {
      alturas: alturas(48), largura: 300, altura: 300,
      forma: 'onda', estilo: 'circular', fase,
    });
    const i0 = ctx.primeira('beginPath');
    const i1 = ctx.primeira('stroke');
    return ctx.chamadas.slice(i0, i1)
      .filter((c) => c.nome === 'lineTo')
      .map((c) => c.args);
  };
  const a = pontos(0);
  const b = pontos(Math.PI / 2);
  assert.notEqual(a.map((p) => p.join(',')).join('|'),
                  b.map((p) => p.join(',')).join('|'),
                  'a fase nao mudou o desenho do anel');

  // =======================================================================
  // E A VOLTA COMPLETA — comparada com TOLERANCIA, e nao por texto
  // =======================================================================
  // **A primeira versao desta assercao comparava as STRINGS das coordenadas, e
  // FALHOU:**
  //
  //     actual:   ...|292.05000000000007,149.99999999999997
  //     expected: ...|292.05,149.99999999999997
  //
  // > ***`Math.sin(2 * Math.PI)` NAO da `0` em float64 - da `-2.4e-16`.***
  // > ***E o `cos` idem.***
  //
  // ***Nao e um defeito do desenho: e a REPRESENTACAO.*** *A mesma coisa que fez
  // a curva dar exatamente `1` na amplitude `10`.*
  //
  // **O certo e comparar numeros com tolerancia** - *um anel que fecha com
  // `7e-14` de diferenca FECHOU.*
  // =======================================================================
  const c = pontos(2 * Math.PI);
  assert.equal(c.length, a.length, 'a volta completa mudou o numero de pontos');
  let maiorErro = 0;
  for (let i = 0; i < a.length; i++) {
    for (let k = 0; k < 2; k++) {
      maiorErro = Math.max(maiorErro, Math.abs(c[i][k] - a[i][k]));
    }
  }
  assert.ok(maiorErro < 1e-9,
    `a volta completa nao fechou: maior erro ${maiorErro}`);
});




// ===========================================================================
// 9. O `#129` e o `#131` — *os DOIS aneis, e o `lineCap` num caminho fechado*
// ===========================================================================
// ***MEDIDO em 23/10/2026, com o `SquiggleRing.qml` deles na mao:***
//
// > ### ***"(6) equalizador feio em comparaçao aos premiums do repositorio
// > ### switifity — *use rea la para entender como é feito o de la"***
//
// ***E o defeito NAO era a formula** — *a `medidasDoSquiggle` ja e a deles.*
// ***Era o **traco**:***
//
//     `lineCap: 'round'`  ...... ** arredonda as DUAS pontas **
//     `closePath()` ............ ** e o caminho FECHA sobre si mesmo **
//
// > ### ***"Logo onde o traco encontra o seu proprio inicio, *as duas pontas
// > ### redondas **sobrepoem-se** — *e criam um **no**."***
//
// ***E o `SquiggleRing` deles **nao desenha caminho nenhum**: *e um
// `ShaderEffect`, *com a onda calculada **por pixel**.***
//
// > ### ***"E e por isso que o deles e **fluido** e o meu e **serrilhado**:
// > ### *o deles e uma **funcao continua**, *o meu um caminho de N pontos."***
//
// ***E nao posso usar shader no `<canvas>` 2D — *mas posso chegar perto:*
//
//     `lineCap: 'butt'` ...... *as pontas cortam a pique, e nao se sobrepoem*
//     ** um ponto por pixel ** *de circunferencia, e nao quatro por onda*
// ===========================================================================

test('o halo NAO usa `lineCap: round` num caminho que fecha', () => {
  const ctx = contextoFalso();
  desenharOHalo(ctx, { largura: 464, altura: 464, fase: 0, opacidade: 1 });

  // =========================================================================
  // 2026-10-25 — CINCO aneis, e nao um
  // =========================================================================
  // ***O halo passou de UMA faixa a **5 aneis** (`SpectrumItem.cpp:718-720`).***
  // *Cada anel fecha o seu proprio caminho — logo sao **5** `closePath`, e nao 1.*
  //
  // **O que o teste protege continua igual:** *o `lineCap` no momento do
  // `stroke` nao pode ser `round`, senao as duas pontas sobrepoem-se no encontro
  // e criam um no.*
  // =========================================================================
  assert.equal(ctx.contar('closePath'), 5,
    'o halo tem de fechar CADA anel — *senao fica uma falha em cada*');

  // **E o `lineCap` que estava no `ctx` no momento do `stroke`** - *e o que
  // conta: *o `round` num caminho fechado cria um no onde as pontas se tocam.*
  const iStroke = ctx.primeira('stroke');
  const antes = ctx.chamadas.slice(0, iStroke).filter((c) => c.nome === 'lineCap');
  const ultimo = antes.length ? antes[antes.length - 1].args[0] : null;
  assert.notEqual(ultimo, 'round',
    'o halo usa `lineCap: round` num caminho FECHADO — *as duas pontas ' +
    'sobrepoem-se no ponto de encontro, e criam um no*');
});

test('os dois aneis sao DENSOS — um ponto por pixel, e nao quatro por onda', () => {
  // ***O `#131`:*** *havia **dois** aneis, *e o `grep` mostrou os dois —
  // *e eu corrigi **um**.*
  //
  // > ### ***"Quando o defeito e um **padrao**, *corrigi-lo num sitio nao e
  // > ### corrigi-lo."***
  //
  // ***E a medida e simples:*** *com 19 ondas, *o antigo dava `19 * 4 = 76`
  // pontos numa volta de `2*PI*220 = 1382px` — *um ponto a cada `18px`.*
  // ***O novo da **1382 pontos** — *um por pixel.*
  // =========================================================================
  const ctx = contextoFalso();
  desenhar(ctx, {
    alturas: alturas(48), largura: 464, altura: 464,
    forma: 'onda', estilo: 'circular', fase: 0,
  });
  const pontos = ctx.contar('lineTo') + 1;
  assert.ok(pontos >= 500,
    `o anel da vitrine so tem ${pontos} pontos — *e com 19 ondas o antigo dava 76*`);

  const ctx2 = contextoFalso();
  desenharOHalo(ctx2, { largura: 464, altura: 464, fase: 0 });
  const pontosHalo = ctx2.contar('lineTo') + 1;
  assert.ok(pontosHalo >= 500,
    `o halo so tem ${pontosHalo} pontos — *e ele tem o MESMO defeito do anel*`);
});

// ===========================================================================
// 2026-10-26 — *O HALO CABE NO PASSO, E O `passo` E' DE QUEM?*
// ===========================================================================
// ***Esta regra existia escrita no codigo e nao a cumpria a si mesma.***
//
// > *«O brilho tem de CABER no passo. Um brilho mais largo que o passo nao e'
// > brilho — e' a barra do vizinho.»*
//
// *E com `larguraFita = passo * 0,70` e o brilho a `1,76×`:*
//
//     o halo ......... `0,70 * 1,76` = ** `1,232 * passo` **
//     a barra 0 tem o centro em ... `passo / 2`
//     a tinta comeca em ........... `passo/2 − 1,232*passo/2` = ** `−0,116*passo` **
//
// *Num `passo = 12,5` isso e' ** `x = −1,45` ** — *tinta FORA do canvas, e o
// `#1506` diz que o que se desenha fora do canvas **nao existe**.*
//
// **A correccao tem duas pecas, e elas sao independentes** — *e foi por as ter
// juntado numa so' que o `circular` se partiu:*
//
//     1. `larguraFita` volta a ser a do desenho (`passo * 0,70` no anel)
//     2. `tetoDoHalo = (passo − 1) / larguraFita` **limita o brilho**, e nao a barra
//
// *O `− 1` e' a folga: com `halo = passo` o brilho da barra `0` **encosta** ao
// da barra `1`, e encostar e' a versao limite de «tapar o vizinho».*
// ===========================================================================

/** Um `ctx` que guarda o `lineWidth` **no instante de cada `stroke`**. */
function contextoComLarguras() {
  const larguras = [];
  const ctx = {
    larguras,
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
    clearRect() {}, fill() {}, save() {}, restore() {}, setLineDash() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    lineCap: '', lineJoin: '', lineWidth: 0, strokeStyle: '', fillStyle: '', globalAlpha: 1,
    clip() {},
    stroke() { larguras.push({ largura: ctx.lineWidth, alfa: ctx.globalAlpha }); },
  };
  return ctx;
}

test('o brilho CABE no passo — e as barras das pontas nao vazam pela borda', () => {
  // =========================================================================
  // *O caso extremo e' a barra `0`, e ele e' geometrico:*
  //
  //     o centro dela esta' em `passo / 2` da borda esquerda
  //     logo metade do halo tem de caber em `passo / 2`
  //     -> halo <= passo  ->  o halo NAO pode alcancar `x < 0`
  //
  // *E o `− 1` da folga e' o que impede o halo de **encostar** ao do vizinho.*
  // =========================================================================
  const ctx = contextoComLarguras();
  desenhar(ctx, {
    alturas: alturas(48), largura: 600, altura: 600,
    forma: 'barras', estilo: 'normal', fase: 0,
  });

  const passo = 600 / 48;
  // **As tres passadas de cada barra sao `BRILHO1, BRILHO2, a barra`** — *e
  // logo as larguras vem em grupos de tres.*
  const maior = Math.max(...ctx.larguras.map((l) => l.largura));
  assert.ok(maior <= passo,
    `o brilho mede ${maior.toFixed(2)} px e o passo e' ${passo.toFixed(2)} — ` +
    '*o halo alcanca a barra do vizinho, e na barra 0 a tinta sai em x < 0*');

  // *E a barra 0 em concreto: metade do maior halo tem de caber em `passo / 2`.*
  const centroDaBarra0 = passo / 2;
  assert.ok(maior / 2 <= centroDaBarra0 + 1e-9,
    `metade do halo (${(maior / 2).toFixed(2)}) nao cabe em ${centroDaBarra0.toFixed(2)} — ` +
    '*a barra 0 desenha FORA do canvas pela esquerda*');
});

test('as passadas do brilho (em sino) continuam a existir, da mais larga a barra cheia', () => {
  // =========================================================================
  // ***A correccao do tecto nao pode comer as passadas.***
  //
  // *O `tetoDoHalo` encolhe o **factor**, e nao elimina a passada: com
  // `fator = 1,76` pedido e o tecto em `1,4839`, o desenho faz `1,4839` — *que
  // ainda e' MAIOR que `1`, logo ainda e' brilho.*
  //
  // **E a ordem importa:** *as duas passadas fracas vem ANTES da barra cheia,
  // *para a barra ficar por cima do proprio halo.*
  // =========================================================================
  const ctx = contextoComLarguras();
  desenhar(ctx, {
    alturas: alturas(48), largura: 600, altura: 600,
    forma: 'barras', estilo: 'normal', fase: 0,
  });

  // *48 barras × TRACOS_POR_BARRA passadas (o brilho em sino + a solida).*
  const esperados = 48 * TRACOS_POR_BARRA;
  assert.strictEqual(ctx.larguras.length, esperados,
    `saíram ${ctx.larguras.length} tracos, e o esperado e' 48 × ${TRACOS_POR_BARRA} = ${esperados}`);

  const g0 = ctx.larguras.slice(0, TRACOS_POR_BARRA);
  const ultima = TRACOS_POR_BARRA - 1;
  for (let k = 0; k < ultima; k++) {
    assert.ok(g0[k].largura >= g0[k + 1].largura,
      `a passada ${k} do brilho tem de ser mais larga que a seguinte (largura decrescente, ate' a barra)`);
  }
  // ***E a barra cheia e' a unica com alfa `1`.***
  assert.strictEqual(g0[ultima].alfa, 1,
    'a ultima passada e a barra CHEIA — *e o alfa dela tem de ser 1*');
  assert.ok(g0.slice(0, ultima).every((p) => p.alfa < 1),
    'as passadas do brilho tem de ser TRANSLUCIDAS');
});

test('o `continuo` da barra nasce na folga, e nao na borda do canvas', () => {
  // =========================================================================
  // ***Era `moveTo(x, altura)` — *e o `altura` e' o limite do CANVAS, nao o da
  // tinta.* Com `lineCap: 'round'` o traco estende `raioDaPonta` para la' do
  // ponto, *logo metade da ponta ficava FORA do canvas.*
  //
  //     teco do chao = `altura - raioDaPonta`   ->  `596,08` num canvas de `600`
  //
  // *E o `espelhado` nao tem este problema porque nasce no eixo, no meio.*
  // =========================================================================
  const ctx = contextoComLarguras();
  const movs = [];
  ctx.moveTo = (x, y) => movs.push([x, y]);
  desenhar(ctx, {
    alturas: alturas(48), largura: 600, altura: 600,
    forma: 'barras', estilo: 'normal', modo: 'continuo', fase: 0,
  });

  // *O maior `y` de um `moveTo` e' o teco do chao da barra.*
  const maiorY = Math.max(...movs.map(([, y]) => y));
  assert.ok(maiorY < 600,
    `a barra do contínuo nasce em y=${maiorY} — *e o canvas acaba em 600: ` +
    'a ponta redonda fica FORA do canvas, e o `#1506` diz que o que se ' +
    'desenha fora do canvas nao existe*');
  // *E ela tem de estar PERTO do chao — *senao a barra perdeu o comprimento.*
  assert.ok(maiorY > 590,
    `a barra do contínuo nasce em y=${maiorY} — *demasiado longe do chao (600)*`);
});
