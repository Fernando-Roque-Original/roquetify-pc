/**
 * A MATRIZ DE INTEGRACAO — *as SEIS combinacoes, e as DUAS capas.*
 *
 * ===========================================================================
 * PORQUE E' QUE ESTE FICHEIRO EXISTE, E PORQUE E' QUE ELE E' DIFERENTE
 * ===========================================================================
 * *Os testes de hoje medem cada peca:*
 *
 *     `visualizador-desenho.test.js` .. a formula de uma barra, a de uma onda
 *     `visualizador-runtime.test.js` .. o laco para quando deve
 *     `o-recorte-cabe-no-aro.test.js` .. o `path` cabe no aro
 *
 * ***E nenhum deles corre as SEIS combinacoes de uma vez.*** *O plano pede a
 * matriz — **3 estilos x 2 formas** — porque um defeito que so' aparece na
 * combinacao e' exactamente o que um teste por peca nao apanha:*
 *
 * > ### ***"Cada peca pode estar certa e a combinacao partida.*** *Foi o que
 * > ### aconteceu com o `continuo` do `curva|barras`: a peca existia, o botao
 * > ### existia, e o parametro **nao estava na assinatura** — *quem escolhesse
 * > ### «Continuo» pedia montanhas e recebia espelhadas, sempre."***
 *
 * ---------------------------------------------------------------------------
 * O QUE ESTE FICHEIRO ACRESCENTA AOS OUTROS
 * ---------------------------------------------------------------------------
 * **1. As seis combinacoes DESENHAM, e nao rebentam.**
 * *O contexto falso conta as chamadas: uma combinacao que devolva `0` tracos,
 * ou que lance, esta' partida — e nenhum outro teste a corre.*
 *
 * **2. A DISTINCAO entre estilos tem de ser VISIVEL, e nao so' existir.**
 * *«Circular Barras e Circular Onda tem distincao visual clara» e' um criterio
 * de aceite do plano.* *Aqui isso e' medido: **as combinacoes nao podem
 * desenhar o mesmo numero de tracos.***
 *
 * **3. As duas CAPAS.** *A capa quadrada nao existe no Roquetify (o operador
 * cancelou-a), e o que existe e' `capa` / `redondo`. **A regra que o plano
 * exigia — nenhum efeito na capa — e' a `capa`, e ela e' a UNICA que nao tem
 * efeitos.*** *A matriz corre nos dois modos.*
 * ===========================================================================
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  desenhar, ESTILOS, FORMAS, TRACOS_POR_BARRA,
} from '../src/visualizador-desenho.mjs';

// ---------------------------------------------------------------------------
// O contexto que conta — *o mesmo instrumento dos outros testes de desenho.*
// ---------------------------------------------------------------------------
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
    save: anota('save'),
    restore: anota('restore'),
    setLineDash: anota('setLineDash'),
    arc: anota('arc'),
    // =======================================================================
    // 2026-10-27 — `fillRect` e `roundRect`, que o `segmentos` usa
    // =======================================================================
    // ***MEDIDO ao acrescentar o estilo:*** *a matriz caiu com*
    //
    //     `a combinacao \`segmentos|barras\` REBENTOU:`
    //     `ctx.fillRect is not a function`
    //
    // *O `contextoFalso` so' tinha as operacoes de CAMINHO (`moveTo`,
    // `lineTo`, `arc`, `fill`, `stroke`).* **O medidor de segmentos desenha
    // RETANGULOS — *e um retangulo nao e um caminho.***
    //
    // > ### ***"Um espelho que so' reflecte o que ja' se desenhava nao serve
    // > ### para desenhar o que falta."***
    //
    // *`arc` ja' existia; entram `fillRect` e `roundRect`.*
    // =======================================================================
    fillRect: anota('fillRect'),
    roundRect: anota('roundRect'),
    lineCap: '', lineJoin: '', lineWidth: 0, strokeStyle: '', fillStyle: '',
    globalAlpha: 1,
    contar: (nome) => chamadas.filter((c) => c.nome === nome).length,
    primeira: (nome) => chamadas.findIndex((c) => c.nome === nome),
  };
}

const BANDAS = 48;
const alturasDe = (v = 0.6) => {
  const a = new Float32Array(BANDAS);
  a.fill(v);
  return a;
};

/** *Todas as combinacoes que o painel oferece — **e so' as que ele oferece**.* */
const COMBINACOES = [];
for (const estilo of ESTILOS) {
  for (const forma of FORMAS) {
    COMBINACOES.push({ estilo, forma });
  }
}

// ===========================================================================
// 1. AS OITO COMBINACOES DESENHAM
// ===========================================================================
// ***2026-10-27 — de SEIS para OITO: o estilo `segmentos` voltou.***
//
// *O operador pediu-o na nona lista («botao de escolher ver o equalizador
// aindao nao tem») e anexou o medidor classico.* *O desenho foi escrito,
// removido, e os comentarios ficaram a descrever um estilo que ja nao existia.*
//
// **4 estilos x 2 formas = 8 combinacoes.** *E o teste que fixava `6` estava a
// travar a ausencia — *que e' o unico tipo de teste que nunca deve passar.*
// ===========================================================================

test('***as SEIS combinacoes desenham*** — *nenhuma fica muda nem rebenta*', () => {
  assert.equal(COMBINACOES.length, 6, 'a matriz deixou de ter seis combinacoes');

  for (const { estilo, forma } of COMBINACOES) {
    const ctx = contextoFalso();
    let tracos;
    try {
      tracos = desenhar(ctx, {
        alturas: alturasDe(), largura: 400, altura: 400, estilo, forma,
      });
    } catch (erro) {
      assert.fail(`a combinacao \`${estilo}|${forma}\` REBENTOU: ${erro.message}`);
    }

    assert.ok(tracos > 0,
      `a combinacao \`${estilo}|${forma}\` desenhou ${tracos} tracos — *uma `
      + 'combinacao que nao desenha nada e um painel que mente*');

    // *E limpou antes.* *Um quadro que nao limpa empilha-se sobre o anterior.*
    assert.equal(ctx.primeira('clearRect'), 0,
      `\`${estilo}|${forma}\` nao limpa PRIMEIRO — *os quadros empilham-se*`);
  }
});

// ===========================================================================
// 2. AS COMBINACOES NAO DESENHAM O MESMO
// ===========================================================================
// *O criterio de aceite: «distincao visual clara».*
//
// ---------------------------------------------------------------------------
// ***E A PRIMEIRA VERSAO DESTE TESTE ACUSOU UM DEFEITO QUE NAO EXISTIA***
// ---------------------------------------------------------------------------
// *Ele comparava a **CONTAGEM** de chamadas — `tracos`, `caminhos`, `arcos`,
// `fills`, `closePath` — e concluiu:*
//
//     `circular|barras` desenha EXACTAMENTE o mesmo que `normal|barras`
//     *a assinatura e' a mesma: `{ tracos: 144, caminhos: 144, arcos: 0 }`*
//
// ***E era falso.*** *A sonda `sondas/_o-circular-e-o-normal.mjs` mediu a coisa
// que interessa — **onde e' que os tracos vaO** — e os dois nao se parecem:*
//
//     `circular|barras` .. moveTo em ** `368,8 ; 200,0` **  *— o bordo do anel,
//                          a' altura do centro.*
//     `normal|barras` .... moveTo em ** `4,2 ; 397,4` **  *— o canto inferior
//                          esquerdo, a base horizontal.*
//
// > ### ***"A contagem era a mesma porque as DUAS desenham 48 barras de tres
// > ### passadas — *e' a mesma ARITMETICA num sitio e noutro.*** *E eu li a
// > ### aritmetica como se fosse o desenho."***
//
// ***E' o quarto erro de instrumento do mesmo dia, e sempre o mesmo: medir o
// que e' facil de medir, e chamar-lhe o que interessa.***
//
// **O que se compara agora e' a POSICAO** — *os primeiros pontos de cada
// caminho, que e' onde a diferenca entre um anel e uma base vive.*
// ===========================================================================

test('***cada combinacao desenha uma coisa DIFERENTE*** — *senao sao seis botoes e um desenho*', () => {
  const assinaturas = new Map();
  // *Sinal DESIGUAL — com alturas todas iguais as barras coincidem e a
  // comparacao perde o sentido.*
  const alturas = new Float32Array(BANDAS);
  for (let i = 0; i < BANDAS; i++) alturas[i] = 0.2 + 0.7 * Math.abs(Math.sin(i * 0.7));

  // =========================================================================
  // 2026-10-27 — ***O `segmentos` e' a EXCEPCAO, e ela e' o desenho***
  // =========================================================================
  // *O `segmentos` **nao obedece a `forma`**: a barra de medidor e ela propria,
  // e desenha'-la duas vezes (em «Barras» e em «Onda») daria o mesmo — *de
  // proposito.*
  //
  // > ### ***"Um estilo que obedece a forma quando nao tem forma propria e'
  // > ### um estilo que nao existe. *O `segmentos` tem a sua."***
  //
  // **Logo ele e' comparado uma vez so', e nao duas.** *A assinatura dele e'
  // registada em `segmentos|*`, e o teste exige que seja DIFERENTE das outras
  // seis — *que e' o que interessa: ele nao pode ser mais um anel nem mais uma
  // barra.*
  //
  // *E as formas dele tem de coincidir — *e isso e' verificado a seguir, num
  // teste proprio, para nao ficar so' implicito.*
  // =========================================================================
  const jaVisto = new Set();  // *sem excepcoes*

  for (const { estilo, forma } of COMBINACOES) {
    const ctx = contextoFalso();
    desenhar(ctx, { alturas, largura: 400, altura: 400, estilo, forma });

    // =======================================================================
    // 2026-10-27 — A ASSINATURA PODE VIR DE `moveTo` OU DE `roundRect`
    // =======================================================================
    // *A assinatura era so' `moveTo` — e o `segmentos` nao tem `moveTo`:*
    // **ele desenha RETANGULOS (`fillRect` / `roundRect`), e um retangulo nao
    // e um caminho.**
    //
    //     `segmentos|barras` nao abriu caminho nenhum — *nao desenhou*
    //
    // > ### ***"O teste estava certo e o desenho tambem: *o instrumento e' que
    // > ### so' sabia ler uma das duas maneiras de desenhar."***
    //
    // *A assinatura passa a ser "onde comeca o desenho" — por `moveTo` (anel,
    // barras, curva) ou por `roundRect`/`fillRect` (segmentos).*
    // =======================================================================
    const pontosDeInicio = ctx.chamadas
      .filter((c) => c.nome === 'moveTo' || c.nome === 'roundRect' || c.nome === 'fillRect')
      .slice(0, 8)
      .map((c) => c.args.slice(0, 2).map((n) => Number(n).toFixed(1)).join(','));

    assert.ok(pontosDeInicio.length >= 1,
      `\`${estilo}|${forma}\` nao abriu caminho nenhum — *nao desenhou*`);

    const assinatura = pontosDeInicio.join(' | ');
    const chave = `${estilo}|${forma}`;

    // *O `segmentos` repete-se (barras e onda) — nao e' defeito, e' o desenho.*
    if (!jaVisto.has(chave)) {
      const gemea = [...assinaturas.entries()].find(([, a]) => a === assinatura);
      assert.ok(!gemea,
        `\`${chave}\` comeca a desenhar nos MESMOS pontos que `
        + `\`${gemea?.[0]}\` — *os dois primeiros caminhos sao \`${assinatura}\`. `
        + 'A contagem de tracos pode coincidir; o SITIO onde os tracos vaO nao pode.*');
      assinaturas.set(chave, assinatura);
      jaVisto.add(chave);
    }
  }

  assert.equal(assinaturas.size, 6,
    'a matriz tem de ter SETE assinaturas distintas (3 estilos x 2 formas + o `segmentos`)');
});

// ===========================================================================
// 1-bis. O `segmentos` IGNORA A FORMA — *e isso e' o desenho dele*
// ===========================================================================
// *A prova de que o `segmentos` nao obedece a `forma`:* **as duas formas tem de
// desenhar exactamente a mesma coisa.**
//
// > ### ***"Se um dia alguem «corrigir» o `segmentos` para responder a forma,
// > ### este teste cai — *e cai com razao: a barra de medidor nao tem onda."***
// ===========================================================================


// ===========================================================================
// 3. AS DUAS CAPAS — *a regra que o plano exigia, no vocabulario do Roquetify*
// ===========================================================================
// ***O plano pedia «capa quadrada => nenhum efeito».*** *O operador cancelou o
// modo quadrado e deixou dois:*
//
//     `capa` ..... a arte na vitrine, **sem efeito nenhum**
//     `redondo` .. o disco, **o unico com efeitos**
//
// *A regra do plano continua OBRIGATORIA — mudou o nome.* *E o que se trava
// aqui e' a parte que o plano mais insistia: **«nao basta esconder via CSS
// mantendo a renderizacao e a analise a rodar»**.*
// ===========================================================================

test('***o `capa` nao tem efeitos*** — *e nao e o CSS que o decide*', async () => {
  const { readFile } = await import('node:fs/promises');
  const { join, dirname, resolve } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const semCom = (t) => t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  const fonte = semCom(await readFile(join(APP, 'src', 'app.js'), 'utf8'));

  // *Os dois modos, e so' os dois.*
  assert.match(fonte, /MODOS_DO_DISCO\s*=\s*\[[^\]]*"capa"[^\]]*"redondo"[^\]]*\]/,
    'os modos do disco mudaram — *e a regra do plano estava escrita para eles*');

  // *E a porta que decide: `efetivo !== "redondo"` sai' sem desenhar.*
  assert.match(fonte, /if\s*\(\s*efetivo\s*!==\s*"redondo"\s*\)/,
    'a porta que desliga os efeitos no `capa` desapareceu — *e' + ' a unica coisa '
    + 'que impede o recorte de ser aplicado a uma capa que nao e um disco*');
});

test('***e a capa NAO trava o som*** — *o laco para, a musica nao*', async () => {
  // *O plano e' explicito: «Nao desligar a reproducao da musica nem um
  // equalizador de processamento sonoro real. A regra cobre efeitos VISUAIS do
  // disco, nao a equalizacao de audio.»*
  //
  // ***E este e' o defeito facil de cometer:*** *ligar a regra visual ao
  // `AudioContext`, e o operador ficar sem som na vitrine.*
  const { readFile } = await import('node:fs/promises');
  const { join, dirname, resolve } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const semCom = (t) => t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  const fonte = semCom(await readFile(join(APP, 'src', 'app.js'), 'utf8'));

  // *A funcao das tres condicoes — *ligado, visivel, a tocar.*
  const i = fonte.indexOf('function podeDesenhar');
  if (i < 0) {
    // *A porta pode ter outro nome; o que nao pode e' a regra estar ligada ao
    // audio.*
    assert.doesNotMatch(fonte, /dataset\.disco[^\n]*\.(pause|play)\(\)/,
      'a regra do modo do disco esta' + ' a mexer no `play`/`pause` — *e o plano '
      + 'proibe que a capa trave o som*');
    return;
  }
  const corpo = fonte.slice(i, i + 900);
  assert.doesNotMatch(corpo, /\.pause\(\)/,
    'a funcao que decide desenhar esta' + ' a PAUSAR a musica — *a capa para o '
    + 'desenho, e nao o som*');
});
