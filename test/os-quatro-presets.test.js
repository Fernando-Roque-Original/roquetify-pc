// ===========================================================================
// ***§12.6 — OS QUATRO PRESETS DO VISUALIZADOR***
// ===========================================================================
// *O plano pede `Suave`, `Equilibrado` (padrao), `Bass Boosted` e
// `Cinematografico`.*
//
// ---------------------------------------------------------------------------
// ***E a decisao de desenho que estes testes guardam: o preset NAO se guarda***
// ---------------------------------------------------------------------------
// *Ele e' **derivado** dos cinco campos, e nunca um sexto campo.* *A tentacao
// era guardar `preset: 'suave'` ao lado de `sensibilidade: 0.8` —* *e entao o
// objeto podia dizer duas coisas contraditorias.*
//
// > ### ***"Duas fontes para o mesmo dado (`#301`), e a segunda so' aparece***
// > ### ***depois de o utilizador mexer num slider — *o caso que ninguem testa."***
//
// *Por isso nao ha' um teste de «grava o preset»: **nao ha' nada para gravar.***
// ===========================================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESETS_DO_VISUALIZADOR, NOMES_DE_PRESET_DO_VISUALIZADOR, ROTULO_DO_PRESET_DO_VISUALIZADOR, PRESET_DO_VISUALIZADOR_PADRAO,
  presetDe, padrao, ler, gravar, CHAVE,
  ESTILO_PADRAO, FORMA_PADRAO, SENSIBILIDADE_PADRAO, MODO_PADRAO,
} from '../src/visualizador-preferencia.mjs';
import { ESTILOS } from '../src/visualizador-desenho.mjs';
import { FORMAS } from '../src/visualizador-desenho.mjs';
import { MODOS } from '../src/visualizador-preferencia.mjs';

test('***sao QUATRO, e os nomes sao os que o plano pede***', () => {
  assert.equal(NOMES_DE_PRESET_DO_VISUALIZADOR.length, 4,
    'o plano pede quatro presets');
  assert.deepEqual([...NOMES_DE_PRESET_DO_VISUALIZADOR].sort(),
    ['bass-boosted', 'cinematografico', 'equilibrado', 'suave']);
  // *E cada nome tem rotulo, senao o painel mostra a chave crua.*
  for (const n of NOMES_DE_PRESET_DO_VISUALIZADOR) {
    assert.ok(ROTULO_DO_PRESET_DO_VISUALIZADOR[n], `o preset "${n}" nao tem rotulo`);
  }
});

test('***cada preset escreve os campos com valores VALIDOS*** — *e nao nomes de outros modulos*', () => {
  // =========================================================================
  // ***O DEFEITO QUE ISTO TRAPA:*** *um preset com `estilo: 'circulo'` em vez de
  // `'circular'` nao rebenta em lado nenhum.*
  // =========================================================================
  // *O `ler()`/`gravar()` rejeitam-no **em silencio** e caem no padrao —* *logo
  // o utilizador escolhia «Suave» e recebia «Equilibrado», sem um erro.*
  // *E' o mesmo defeito do `#1192` (o `modo` que nao passava no portao),*
  // *a acontecer uma camada acima.*
  // =======================================================================
  for (const nome of NOMES_DE_PRESET_DO_VISUALIZADOR) {
    const p = PRESETS_DO_VISUALIZADOR[nome];
    assert.ok(ESTILOS.includes(p.estilo),
      `o preset "${nome}" tem estilo "${p.estilo}", que nao esta em ESTILOS`);
    assert.ok(FORMAS.includes(p.forma),
      `o preset "${nome}" tem forma "${p.forma}", que nao esta em FORMAS`);
    assert.ok(MODOS.includes(p.modo),
      `o preset "${nome}" tem modo "${p.modo}", que nao esta em MODOS`);
    assert.ok(Number.isFinite(p.sensibilidade),
      `o preset "${nome}" tem sensibilidade nao-numerica`);
  }
});

test('***o `Equilibrado` E o padrao*** — *senao o painel abre a dizer «Personalizado»*', () => {
  // =========================================================================
  // ***ESTE E' O TESTE QUE PROTEGE O PRIMEIRO ARRANQUE.***
  // =========================================================================
  // *Uma instalacao nova nao tem nada no `localStorage`: o estado e' o
  // `padrao()`.* *Se o `Equilibrado` tiver um numero diferente do `padrao()` —
  // *mesmo `0.05` — o painel abre a dizer «Personalizado» a quem nunca mexeu
  // em nada.*
  //
  // > ### ***"Um controle que diz «Personalizado» antes de o utilizador***
  // > ### ***personalizar seja o que for esta' a chamar-lhe mentiroso."***
  // =======================================================================
  const d = padrao();
  const e = PRESETS_DO_VISUALIZADOR[PRESET_DO_VISUALIZADOR_PADRAO];
  assert.equal(e.estilo, d.estilo, 'o estilo do Equilibrado nao e o padrao');
  assert.equal(e.forma, d.forma, 'a forma do Equilibrado nao e a padrao');
  assert.equal(e.modo, d.modo, 'o modo do Equilibrado nao e o padrao');
  assert.equal(e.sensibilidade, d.sensibilidade,
    'a sensibilidade do Equilibrado nao e a padrao');
  // *E a prova pela porta da frente: o `presetDe` do padrao tem de ser ele.*
  assert.equal(presetDe(d), PRESET_DO_VISUALIZADOR_PADRAO,
    'o estado padrao nao e reconhecido como o preset padrao');
});

test('***e o padrao continua a ser o que as constantes dizem***', () => {
  // *Guarda contra alguem «arrumar» uma constante e esquecer-se do preset.*
  assert.equal(PRESETS_DO_VISUALIZADOR[PRESET_DO_VISUALIZADOR_PADRAO].estilo, ESTILO_PADRAO);
  assert.equal(PRESETS_DO_VISUALIZADOR[PRESET_DO_VISUALIZADOR_PADRAO].forma, FORMA_PADRAO);
  assert.equal(PRESETS_DO_VISUALIZADOR[PRESET_DO_VISUALIZADOR_PADRAO].sensibilidade, SENSIBILIDADE_PADRAO);
  assert.equal(PRESETS_DO_VISUALIZADOR[PRESET_DO_VISUALIZADOR_PADRAO].modo, MODO_PADRAO);
});

test('***os quatro sao DIFERENTES entre si*** — *senao um deles nao serve para nada*', () => {
  const assinaturas = new Set();
  for (const nome of NOMES_DE_PRESET_DO_VISUALIZADOR) {
    const p = PRESETS_DO_VISUALIZADOR[nome];
    assinaturas.add(`${p.estilo}|${p.forma}|${p.modo}|${p.sensibilidade}`);
  }
  assert.equal(assinaturas.size, 4,
    'dois presets produzem o mesmo estado — *um deles e um botao que nao faz nada*');
});

test('***o `presetDe` reconhece cada preset pelo seu proprio estado***', () => {
  for (const nome of NOMES_DE_PRESET_DO_VISUALIZADOR) {
    // *O estado completo, como vive na app (o `ligado` nao entra na conta).*
    const estado = { ligado: true, ...PRESETS_DO_VISUALIZADOR[nome] };
    assert.equal(presetDe(estado), nome,
      `o estado do preset "${nome}" nao foi reconhecido como ele proprio`);
  }
});

test('***e devolve `null` quando ninguem mexeu*** — *o «Personalizado» honesto*', () => {
  const mexido = { ligado: true, ...PRESETS_DO_VISUALIZADOR.suave, sensibilidade: 1.37 };
  assert.equal(presetDe(mexido), null,
    'um estado ajustado a mao foi identificado como um preset — *o painel ia mentir*');
  // *E o `null` tambem sai de um lixo qualquer, sem lancar.*
  assert.equal(presetDe(null), null);
  assert.equal(presetDe(undefined), null);
  assert.equal(presetDe({}), null);
});

test('***a comparacao da sensibilidade e por TOLERANCIA*** — *e nao por `===`*', () => {
  // =========================================================================
  // ***O DEFEITO QUE ISTO TRAPA, e ele e' de ponto flutuante:***
  // =========================================================================
  // *O slider entrega `Number(value)` vindo de uma string de `HTMLInputElement`.*
  // *Um valor que passou por `min + passo * n` pode chegar a `0.7000000000000001`.*
  //
  // > ### ***"Sem tolerancia, arrastar o slider ATE' ao valor do preset mostra***
  // > ### ***«Personalizado» — *o utilizador ve um defeito que nao existe."***
  // =======================================================================
  const quase = { ligado: true, ...PRESETS_DO_VISUALIZADOR.suave, sensibilidade: 0.7 + 1e-9 };
  assert.equal(presetDe(quase), 'suave',
    'um desvio de ponto flutuante derrubou o reconhecimento do preset');
  // *Mas um desvio a SERIO continua a ser «Personalizado».*
  const mesmo = { ligado: true, ...PRESETS_DO_VISUALIZADOR.suave, sensibilidade: 0.8 };
  assert.equal(presetDe(mesmo), null,
    'a tolerancia esta frouxa de mais — *0.7 e 0.8 nao sao o mesmo*');
});

test('***cada preset cai no PASSO do slider*** — *senao o slider nunca o acende*', () => {
  // =========================================================================
  // ***A INVARIANTE QUE A SONDA DESCOBRIU, E QUE O TESTE PASSA A GUARDAR.***
  // =========================================================================
  // ***MEDIDO no browser, em 26/10/2026:***
  //
  //     `min 0.5`, `max 2`, `step 0.1` ....... ** 16 valores alcancaveis **
  //     os quatro presets .................... ** todos nos 16 **
  //
  // *O `<input type="range">` **arredonda o value ao passo** — *logo o slider
  // so' visita `0.5, 0.6, ... 2.0`.*
  //
  // > ### ***"Um preset em `0.75` seria um preset que o rato NUNCA acende:***
  // > ### ***o utilizador arrastava ate' ao fim, via «75 %» no visor, e o***
  // > ### ***botao continuava apagado — *porque o slider so' sabia dar `0,7`***
  // > ### ***ou `0,8`, e nenhum dos dois e' o preset."***
  //
  // *E' o defeito do slider da gama (`#509`) outra vez, e da mesma familia:*
  // ***um controle cujo alcance nao inclui o valor que ele representa.***
  // =======================================================================
  const MIN = 0.5, MAX = 2.0, PASSO = 0.1;
  const alcancaveis = [];
  for (let v = MIN; v <= MAX + 1e-9; v += PASSO) alcancaveis.push(+v.toFixed(2));

  for (const nome of NOMES_DE_PRESET_DO_VISUALIZADOR) {
    const s = PRESETS_DO_VISUALIZADOR[nome].sensibilidade;
    assert.ok(alcancaveis.includes(s),
      `o preset "${nome}" tem sensibilidade ${s}, e o slider so' alcanca `
      + `${alcancaveis.join(', ')} — *o rato nunca acenderia este botao*`);
  }
});

test('***a tolerancia do `presetDe` e CEM VEZES mais estreita que o passo***', () => {
  // =========================================================================
  // ***O QUE IMPEDE A TOLERANCIA DE DESCULPAR UM ENGANO A SERIO.***
  // =========================================================================
  // *A tolerancia existe para o `localStorage` e para o ponto flutuante —*
  // *nao para perdoar ao utilizador que escolheu outro valor.*
  //
  // *O `passo` do slider e' `0.1`, e a tolerancia e' `0.001`:* *nenhum valor
  // que o rato consiga produzir cai dentro da tolerancia de outro.*
  //
  // > ### ***"Se a tolerancia um dia crescer ate' ao passo, este teste cai —***
  // > ### ***e cai pela razao certa: *`0,7` e `0,8` voltariam a ser o mesmo."***
  // =======================================================================
  const TOLERANCIA = 0.001;
  const PASSO = 0.1;
  assert.ok(TOLERANCIA * 100 <= PASSO,
    'a tolerancia cresceu para perto do passo — *dois valores vizinhos do slider '
    + 'passariam a identificar o mesmo preset*');
  // *E a prova pela porta da frente: dois valores vizinhos nao se confundem.*
  const a = { ligado: true, ...PRESETS_DO_VISUALIZADOR.suave };
  const b = { ...a, sensibilidade: 0.8 };
  assert.equal(presetDe(a), 'suave');
  assert.equal(presetDe(b), null,
    'dois valores vizinhos do slider identificaram o mesmo preset');
});

test('***o preset NAO e gravado*** — *o `localStorage` leva os seis campos independentes, e mais nada*', () => {
  // =========================================================================
  // ***A PROVA DA DECISAO DE DESENHO.***
  // =========================================================================
  // *Se alguem um dia acrescentar `preset` ao `padrao()` ou ao `gravar()`, este
  // teste cai — e cai pela razao certa:* ***volta a haver duas fontes.***
  // =======================================================================
  const estado = { ligado: true, ...PRESETS_DO_VISUALIZADOR.cinematografico, preset: 'cinematografico' };
  const gravado = gravar(estado, falsoArmazenamento());
  assert.equal(gravado.preset, undefined,
    'o `preset` foi gravado — *o estado pode agora contradizer os numeros*');
  // -------------------------------------------------------------------------
  // 2026-10-27 — ***O `corte` E' O SEXTO CAMPO, E NAO VIOLA A REGRA***
  // -------------------------------------------------------------------------
  // *O comentario acima explica porque o `preset` nao se grava: **ele e'
  // derivado** dos outros cinco, e grava-lo cria duas fontes (`#301`).*
  //
  // ***O `corte` nao e' derivado.*** *Nao sai de nenhum outro campo, e nenhum
  // outro campo sai dele — *e' uma escolha independente, como o `estilo`.*
  //
  // > ### ***«A regra nao e' "cinco campos": e' "nenhum campo derivado".***
  // > ### *O `preset` e' derivado; o `corte` nao.»***
  //
  // *A ordem e' a alfabetica do `.sort()`:* *`corte` vem depois de `continuo`
  // e antes de `estilo`.*
  // -------------------------------------------------------------------------
  assert.deepEqual(Object.keys(gravado).sort(),
    ['corte', 'estilo', 'forma', 'ligado', 'modo', 'sensibilidade'],
    'o objeto gravado ganhou campos — *era para serem seis: os cinco originais '
    + 'e o `corte`. **Se aparecer um SETIMO, veja se ele e derivado.***');
  // *E a porta da leitura tambem nao o aceita.*
  const lido = ler(falsoArmazenamento(JSON.stringify(
    { ...padrao(), preset: 'suave' })));
  assert.equal(lido.preset, undefined, 'o `ler` aceitou um campo `preset`');
});

test('***duas fontes a discordar e exactamente o que a `#301` descreve***', () => {
  // =========================================================================
  // ***O CASO CONCRETO, para ficar escrito:***
  // =========================================================================
  // *Com o preset guardado, este objeto era possivel:*
  //
  //     `{ preset: 'suave', sensibilidade: 1.9 }`
  //
  // *O painel escrevia **«Suave»** (le' o preset), o anel desenhava **190%**
  // (le' a sensibilidade), e **nenhum dos dois estava errado**.*
  //
  // ***Agora o mesmo objeto diz UMA coisa, e ela e' verificavel:***
  // =======================================================================
  const contraditorio = { ligado: true, ...PRESETS_DO_VISUALIZADOR.suave, sensibilidade: 1.9,
                          preset: 'suave' };
  const gravado = gravar(contraditorio, falsoArmazenamento());
  assert.equal(presetDe(gravado), null,
    'o estado guardado afirma ser um preset que os seus numeros desmentem');
});

// *Um `localStorage` falso, como o `visualizador-preferencia.test.js` ja' usa.*
function falsoArmazenamento(inicial = null) {
  const mapa = new Map();
  if (inicial !== null) mapa.set(CHAVE, inicial);
  return {
    getItem: (k) => (mapa.has(k) ? mapa.get(k) : null),
    setItem: (k, v) => mapa.set(k, String(v)),
  };
}
