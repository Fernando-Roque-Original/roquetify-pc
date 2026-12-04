// Os testes do CONTROLE do crossfade — e o defeito que eles existem para pegar.
//
// ===========================================================================
// O DEFEITO: O FADE QUE NAO FECHA
// ===========================================================================
// O usuario pausa no meio de uma transicao de 8 s. A rampa ja foi agendada no
// `AudioContext` — **e ela vence o `pause()`**, porque o `linearRampToValueAtTime`
// congela o alvo no instante do agendamento, nao no instante da execucao.
//
// Resultado: o volume **continua mudando depois de pausado**. Ao retomar, o
// usuario ouve outro volume, e nao entende por que.
//
// A analise apontou SEIS pontos em `app.js` que precisam cancelar:
//   L2375, L2452 `audio.pause()` · L2513 `pauseActive`
//   L2540 `seekActive` · L2573 `playTrack` · L2782 `audio.src = `
//
// Estes testes provam que o controle sabe cancelar. **Ligar os seis pontos e o
// passo seguinte** — e so depois de existir o controle e que a ligacao faz
// sentido.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  criarControleDeCrossfade, deveIniciarCrossfade, MOTIVOS, TICK_MS,
} from '../src/crossfade-controle.mjs';
import { CURVAS } from '../src/crossfade.mjs';

/** Um fade de 8 s entre duas faixas, comecando no instante 0. */
function fadeDe8s(controle, extra = {}) {
  return controle.iniciar({ saindo: 'A', entrando: 'B', duracaoSegundos: 8, agoraMs: 0, ...extra });
}

// ---------------------------------------------------------------------------
// 1. O TICK — 27 ms, do Gapless-5
// ---------------------------------------------------------------------------
test('o intervalo de rampa e 27 ms, o mesmo do Gapless-5', () => {
  // Fonte: `gapless5.js:919` — `this.tickMS = 27`.
  // O valor importa: 27 ms e ~37 quadros por segundo, fino o bastante para a
  // rampa nao ter degrau e grosso o bastante para nao pesar.
  const c = criarControleDeCrossfade();
  assert.equal(TICK_MS, 27);
  assert.ok(Math.abs(c.intervaloDaRampa - 0.027) < 1e-9, 'o intervalo em segundos e 0,027');
  // E o intervalo tem de ser MUITO menor que o fade: uma rampa agendada ate o
  // fim e exatamente o defeito que o Gapless-5 documenta.
  assert.ok(c.intervaloDaRampa < 8 / 10, 'o tick e uma fracao pequena do fade');
});

// ---------------------------------------------------------------------------
// 2. O FADE COMEÇA E AVANÇA
// ---------------------------------------------------------------------------
test('iniciar devolve uma geracao e o fade fica ativo', () => {
  const c = criarControleDeCrossfade();
  const g = fadeDe8s(c);
  assert.ok(Number.isInteger(g) && g > 0, 'a geracao e um inteiro positivo');
  assert.equal(c.ativo, true);
  assert.equal(c.estado.saindo, 'A');
  assert.equal(c.estado.entrando, 'B');
});

test('o estado no instante zero ja esta certo — sem esperar o primeiro tick', () => {
  // Sem isto, haveria UM quadro com os ganhos errados: quem entra soaria cheio
  // e quem sai tambem, e o volume daria um pulo antes do fade comecar.
  const c = criarControleDeCrossfade();
  fadeDe8s(c);
  const g = c.avancar(0);
  assert.equal(g.saindo, 1, 'quem sai comeca cheio');
  assert.equal(g.entrando, 0, 'quem entra comeca mudo');
  assert.equal(g.terminou, false);
});

test('o fade avanca em direcao ao fim e termina no tempo certo', () => {
  const c = criarControleDeCrossfade();
  fadeDe8s(c);

  const meio = c.avancar(4000);
  assert.ok(meio.fracao > 0.49 && meio.fracao < 0.51, 'na metade do tempo, na metade do fade');

  const fim = c.avancar(8000);
  assert.equal(fim.terminou, true, 'aos 8 s, terminou');
  assert.ok(fim.saindo < 1e-9, 'quem sai chega a zero');
  assert.equal(fim.entrando, 1, 'quem entra chega a um');
  assert.equal(c.concluido, true, 'e o controle sabe que concluiu');
});

test('avancar depois do fim nao extrapola', () => {
  // Extrapolar daria ganho > 1 (distorcao) ou negativo (fase invertida).
  const c = criarControleDeCrossfade();
  fadeDe8s(c);
  c.avancar(8000);
  const tarde = c.avancar(20000);
  assert.equal(tarde.entrando, 1, 'quem entra fica em 1, nao mais');
  assert.ok(tarde.saindo >= 0, 'quem sai fica em 0, nao negativo');
});

test('um tick ANTERIOR no tempo de parede nao volta o fade', () => {
  // O `AudioContext.currentTime` e monotonico, mas o `setInterval` do motor
  // pode entregar um `agoraMs` menor que o do tick anterior (agendamento,
  // throttling de janela em segundo plano).
  //
  // NOTA DE CORRECAO: a primeira versao deste teste chamava `avancar(1000)`
  // depois de `avancar(4000)` e esperava o valor ANTERIOR. **Estava errado.**
  // O fade comeca em `agoraMs: 0`, entao `1000` nao e "tempo para tras" — e
  // simplesmente 1 segundo depois do inicio, um instante VALIDO e mais cedo.
  //
  // O que o codigo garante e outra coisa: um `agoraMs` que produza decorrido
  // NEGATIVO nao extrapola para tras. E isso que se testa aqui.
  const c = criarControleDeCrossfade();
  fadeDe8s(c);
  c.avancar(4000);

  // `agoraMs` antes do inicio do fade: decorrido negativo.
  const antes = c.avancar(-1000);
  assert.equal(antes.fracao, 0.5, 'mantem o ultimo estado, nao extrapola para tras');
  assert.ok(antes.entrando >= 0 && antes.entrando <= 1, 'e o ganho continua no intervalo valido');
});

test('um tick anterior no tempo de parede e simplesmente um estado mais cedo', () => {
  // O complemento do teste acima: `1000` depois de `4000` e valido, e o
  // estado correspondente a 1 s. O tick seguinte volta ao presente.
  // Isto e o comportamento CERTO — o fade segue o relogio que o motor informa.
  const c = criarControleDeCrossfade();
  fadeDe8s(c);
  c.avancar(4000);
  const maisCedo = c.avancar(1000);
  assert.equal(maisCedo.fracao, 0.125, 'corresponde a 1 s de 8 s');

  const volta = c.avancar(4000);
  assert.equal(volta.fracao, 0.5, 'e volta ao presente sem problema');
});

// ---------------------------------------------------------------------------
// 3. O CANCELAMENTO — o metodo que faltava
// ---------------------------------------------------------------------------
test('cancelar para o fade e devolve true quando havia o que cancelar', () => {
  const c = criarControleDeCrossfade();
  fadeDe8s(c);
  assert.equal(c.cancelar(MOTIVOS.PAUSA), true, 'havia um fade ativo');
  assert.equal(c.ativo, false, 'e ele parou');
  assert.equal(c.motivoDoUltimoCancelamento, MOTIVOS.PAUSA, 'o motivo fica registrado');
});

test('cancelar sem fade ativo devolve false e nao marca motivo', () => {
  // Distinguir "cancelei algo" de "nao havia nada" importa: o motor so pode
  // limpar o intervalo se havia mesmo um fade.
  const c = criarControleDeCrossfade();
  assert.equal(c.cancelar(MOTIVOS.PAUSA), false, 'nao havia nada');
  assert.equal(c.ativo, false);
});

test('depois de cancelar, avancar nao devolve mais nada — o fade parou de verdade', () => {
  // ESTE E O TESTE DO DEFEITO. Sem o cancelamento, o tick continuaria
  // aplicando passos de ganho de um fade que ja morreu.
  const c = criarControleDeCrossfade();
  fadeDe8s(c);
  c.avancar(2000);
  c.cancelar(MOTIVOS.PAUSA);

  assert.equal(c.avancar(3000), null, 'nao ha mais estado a aplicar');
  assert.equal(c.avancar(8000), null, 'nem depois do tempo original');
  assert.equal(c.emTransicao, false, 'nao esta mais em transicao');
});

test('cada motivo de cancelamento e distinguivel', () => {
  // O motivo existe porque o tratamento difere: pausar preserva a posicao;
  // seek recalcula; troca de faixa descarta tudo.
  for (const motivo of Object.values(MOTIVOS)) {
    const c = criarControleDeCrossfade();
    fadeDe8s(c);
    c.cancelar(motivo);
    assert.equal(c.motivoDoUltimoCancelamento, motivo, `o motivo "${motivo}" foi registrado`);
  }
});

// ---------------------------------------------------------------------------
// 4. A GERACAO — o callback obsoleto
// ---------------------------------------------------------------------------
test('cada fade tem uma geracao diferente — o callback antigo e descartavel', () => {
  // Este e o padrao do `queue-continuation.mjs:64-65`: um `setInterval` que
  // ainda nao foi limpo nao pode aplicar um passo de ganho de um fade morto.
  const c = criarControleDeCrossfade();
  const g1 = fadeDe8s(c);
  c.cancelar(MOTIVOS.TROCA_DE_FAIXA);
  const g2 = fadeDe8s(c);

  assert.notEqual(g1, g2, 'a geracao avancou');
  assert.ok(g2 > g1, 'e avanca para frente');
});

test('cancelar tambem avanca a geracao', () => {
  // O motor pode ja ter agendado um tick. A geracao nova faz esse tick ser
  // reconhecido como obsoleto quando ele chegar.
  const c = criarControleDeCrossfade();
  const antes = c.geracao;
  fadeDe8s(c);
  c.cancelar(MOTIVOS.SEEK);
  assert.ok(c.geracao > antes, 'a geracao subiu no cancelamento');
});

// ---------------------------------------------------------------------------
// 5. CONCLUIR — a diferenca entre "acabou" e "cancelado"
// ---------------------------------------------------------------------------
test('concluir limpa o fade depois da troca de fontes', () => {
  // O motor precisa do estado "concluido" para saber que e hora de trocar as
  // fontes. So DEPOIS da troca ele limpa.
  const c = criarControleDeCrossfade();
  fadeDe8s(c);
  c.avancar(8000);
  assert.equal(c.concluido, true, 'terminou, mas ainda esta retido');
  assert.equal(c.ativo, true, 'o motor ainda pode ler o estado final');

  c.concluir();
  assert.equal(c.ativo, false, 'e so entao e limpo');
  assert.equal(c.motivoDoUltimoCancelamento, null, 'concluir nao e cancelamento');
});

test('cancelar um fade JA concluido devolve false', () => {
  // Depois que o fade terminou, nao ha rampa para cancelar — o ganho ja esta
  // no destino final. Tratar isso como cancelamento faria o motor limpar um
  // intervalo que ja parou.
  const c = criarControleDeCrossfade();
  fadeDe8s(c);
  c.avancar(8000);
  assert.equal(c.cancelar(MOTIVOS.PAUSA), false, 'nao havia rampa em curso');
});

// ---------------------------------------------------------------------------
// 6. ENTRADAS INVALIDAS
// ---------------------------------------------------------------------------
test('iniciar com duracao invalida nao cria fade', () => {
  // Um fade de duracao 0 ou NaN faria o motor montar dois ganhos e as duas
  // faixas tocarem juntas — o oposto do que "crossfade" significa.
  for (const ruim of [0, -1, NaN, undefined, null, 'abc']) {
    const c = criarControleDeCrossfade();
    assert.equal(c.iniciar({ saindo: 'A', entrando: 'B', duracaoSegundos: ruim, agoraMs: 0 }), null,
      `duracao ${ruim} nao pode criar fade`);
    assert.equal(c.ativo, false, `duracao ${ruim}: nada ficou ativo`);
  }
});

// ---------------------------------------------------------------------------
// 7. QUANDO COMECAR — as quatro condicoes
// ---------------------------------------------------------------------------
test('deveIniciarCrossfade recusa quando falta qualquer condicao', () => {
  const base = { temProxima: true, duracaoSegundos: 200, crossfadeSegundos: 8, isLive: false, posicao: 195 };

  assert.equal(deveIniciarCrossfade(base), true, 'o caso bom comeca');
  assert.equal(deveIniciarCrossfade({ ...base, temProxima: false }), false, 'sem proxima faixa, nao');
  assert.equal(deveIniciarCrossfade({ ...base, isLive: true }), false, 'ao vivo nao tem fim');
  assert.equal(deveIniciarCrossfade({ ...base, crossfadeSegundos: 0 }), false, 'desligado');
  assert.equal(deveIniciarCrossfade({ ...base, crossfadeSegundos: -1 }), false, 'negativo e desligado');
  assert.equal(deveIniciarCrossfade({ ...base, duracaoSegundos: NaN }), false, 'sem duracao, nao');
  assert.equal(deveIniciarCrossfade({ ...base, posicao: 100 }), false, 'longe do fim, ainda nao');
});

test('sem proxima faixa nada acontece — a ultima faixa nao afunda', () => {
  // MOTIVO: sem proxima faixa, atenuar a atual e caminhar para o nada. A
  // ultima faixa da fila terminaria mais baixa que todas as outras.
  assert.equal(deveIniciarCrossfade({
    temProxima: false, duracaoSegundos: 200, crossfadeSegundos: 8, isLive: false, posicao: 199,
  }), false);
});

test('faixa CURTA usa o crossfade efetivo (metade dela), nao o pedido', () => {
  // Se a faixa tem 10 s e o usuario pediu 12 s de crossfade, a janela abre aos
  // 5 s. Usar os 12 s pedidos abriria a janela ANTES de a faixa comecar.
  const base = { temProxima: true, duracaoSegundos: 10, crossfadeSegundos: 12, isLive: false };

  assert.equal(deveIniciarCrossfade({ ...base, posicao: 6 }), true,
    'faltando 4 s e janela efetiva de 5 s: ja comecou');
  assert.equal(deveIniciarCrossfade({ ...base, posicao: 2 }), false,
    'faltando 8 s, ainda nao — a janela efetiva e 5 s, nao 12 s');
});

test('a curva do fade e a mesma do modulo de matematica', () => {
  // O controle aceita uma curva, e a padrao tem de ser a equal-power. Se
  // alguem trocar por linear, o teste da potencia (em crossfade.test.js) ja
  // acusaria — mas aqui fica explicito que a escolha chega ate o controle.
  const controle = criarControleDeCrossfade({ curva: CURVAS.LINEAR });
  controle.iniciar({ saindo: 'A', entrando: 'B', duracaoSegundos: 8, agoraMs: 0 });
  const g = controle.avancar(4000);
  // No linear, o ganho no meio e exatamente 0,5; no equal-power seria ~0,707.
  assert.ok(Math.abs(g.entrando - 0.5) < 1e-9, 'a curva escolhida foi respeitada');
});
