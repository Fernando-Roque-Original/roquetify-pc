// Os testes da matematica do crossfade e do gapless.
//
// ===========================================================================
// O QUE ESTES TESTES TRAVAM, e por que cada um existe
// ===========================================================================
// Nao sao testes de "a funcao devolve o que eu escrevi". Sao testes das
// PROPRIEDADES que fazem o crossfade soar certo — e cada um corresponde a um
// defeito real que aparece se a propriedade for violada.
//
// A fonte das decisoes esta nos comentarios de `src/crossfade.mjs`, com o
// arquivo e a linha de quem as provou.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURVAS, CURVA_PADRAO, SEGUNDOS_MAX, SEGUNDOS_MIN,
  deDbParaFator, deFatorParaDb, atenuacao,
  limitarCrossfade, normalizarSegundos,
  ganhosNaTransicao, potenciaCombinada,
  estadoDaTransicao, intervaloDaRampa, aproximarGanho,
} from '../src/crossfade.mjs';

// Tolerancia de comparacao para floats. 1e-9 e folgado para estas contas e
// apertado o bastante para pegar um erro de formula.
const perto = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

// ---------------------------------------------------------------------------
// dB -> fator, a formula do Spotify Web Player
// ---------------------------------------------------------------------------
test('deDbParaFator segue Math.pow(10, db/20), a formula do proprio Spotify', () => {
  // Controle: os tres valores exatos que qualquer tabela de audio confirma.
  assert.ok(perto(deDbParaFator(0), 1), '0 dB tem de ser ganho 1');
  assert.ok(perto(deDbParaFator(-6.020599913), 0.5, 1e-6), '-6,02 dB e metade da amplitude');
  assert.ok(perto(deDbParaFator(-20), 0.1), '-20 dB e um decimo');

  // E os valores do dia a dia, que a interface vai mostrar.
  assert.ok(perto(deDbParaFator(6), 1.9952623, 1e-6), '+6 dB dobra a amplitude');
});

test('a conversao dB<->fator volta ao ponto de partida', () => {
  // Se ida e volta nao fecham, a interface mostra um valor e o audio usa outro.
  for (const db of [-60, -12, -6, -3, 0, 3, 6, 12]) {
    assert.ok(perto(deFatorParaDb(deDbParaFator(db)), db, 1e-9), `${db} dB nao fechou`);
  }
});

test('dB invalido nao vira NaN nem silencio acidental', () => {
  // NaN chegando num GainNode ZERA o audio, e o usuario nao sabe por que.
  // Devolver 1 (sem atenuacao) mantem o som audivel — o defeito fica visivel
  // em vez de virar silencio.
  assert.equal(deDbParaFator(NaN), 1);
  assert.equal(deDbParaFator(Infinity), 1);
  assert.equal(deDbParaFator(-Infinity), 1);
  assert.equal(deDbParaFator(undefined), 1);
  assert.equal(deDbParaFator('nao e numero'), 1);
});

// ---------------------------------------------------------------------------
// A curva de atenuacao
// ---------------------------------------------------------------------------
test('as curvas que atenuam vao de 1 a 0, cada uma do seu lado', () => {
  // `NENHUMA` fica FORA deste laco de proposito: ela significa "nao atenuar",
  // entao exigir que ela chegue a 0 seria contradizer a propria definicao.
  // A primeira versao deste teste rodava sobre TODAS as curvas e reprovava
  // com "nenhuma: no fim o ganho e zero" — o teste estava errado, nao a curva.
  for (const curva of [CURVAS.LINEAR, CURVAS.EQUAL_POWER]) {
    assert.equal(atenuacao(0, curva), 0, `${curva}: no inicio da transicao, ganho zero`);
    assert.equal(atenuacao(1, curva), 1, `${curva}: no fim da transicao, ganho cheio`);
  }
});

test('atenuacao fora de 0..1 e limitada, nao extrapolada', () => {
  // Uma posicao negativa (seek para tras durante a transicao) ou maior que a
  // duracao produziria ganho > 1 (distorcao) ou negativo (fase invertida).
  for (const curva of [CURVAS.LINEAR, CURVAS.EQUAL_POWER]) {
    assert.equal(atenuacao(-5, curva), 0, `${curva}: fracao negativa satura em 0`);
    assert.equal(atenuacao(9, curva), 1, `${curva}: fracao acima de 1 satura em 1`);
  }
  assert.equal(atenuacao(NaN), 0, 'fracao invalida nao pode virar NaN no ganho');
});

test('EQUAL_POWER usa sqrt(x), a curva final do Gapless-5', () => {
  // O valor exato importa. O Gapless-5 tem DUAS pecas:
  //     calcFadeAmount(x) = 1 - sqrt(x)      <- o fator de atenuacao
  //     getVolume()       = 1 - calcFadeAmount(x) = sqrt(x)   <- a curva FINAL
  //
  // A primeira versao deste modulo implementou o `calcFadeAmount` como se
  // fosse a curva final. O teste da potencia combinada reprovou com
  // `0.9292926930933495`, e esse numero provou o erro.
  assert.ok(perto(atenuacao(0.25, CURVAS.EQUAL_POWER), 0.5), 'x=0,25 -> 0,5');
  assert.ok(perto(atenuacao(0.5, CURVAS.EQUAL_POWER), Math.SQRT1_2, 1e-12), 'x=0,5 -> raiz(0,5)');
  assert.ok(perto(atenuacao(0.75, CURVAS.EQUAL_POWER), Math.sqrt(0.75), 1e-12), 'x=0,75 -> raiz(0,75)');
});

test('LINEAR usa x, e e diferente da equal-power no meio', () => {
  assert.ok(perto(atenuacao(0.5, CURVAS.LINEAR), 0.5), 'linear no meio e exatamente metade');
  // A diferenca e o motivo de a equal-power existir: no meio da transicao as
  // duas curvas divergem, e e ali que o linear "afunda".
  // raiz(0,5) = 0,707 > 0,5.
  assert.ok(atenuacao(0.5, CURVAS.EQUAL_POWER) > atenuacao(0.5, CURVAS.LINEAR),
    'equal-power e MAIOR que linear no meio — e o que evita o buraco de volume');
});

test('NENHUMA nao atenua: as duas faixas ficam em volume cheio', () => {
  // E o "overlap puro" do Gapless-5 (CrossfadeShape.None), util para TESTAR se
  // a emenda funciona. Nao e recurso de usuario.
  assert.equal(atenuacao(0.5, CURVAS.NENHUMA), 1);
  assert.equal(atenuacao(1, CURVAS.NENHUMA), 1);
  // E o ponto que faz ela ser diferente das outras duas, nao um caso de borda.
  assert.equal(atenuacao(0, CURVAS.NENHUMA), 1, 'nem no inicio ela atenua');
});

// ---------------------------------------------------------------------------
// A PROPRIEDADE que faz o crossfade soar certo
// ---------------------------------------------------------------------------
test('equal-power mantem a potencia combinada em 1 durante toda a transicao', () => {
  // ESTE E O TESTE QUE IMPORTA. "Equal power" significa que a energia sonora
  // nao cai no meio da transicao — e e exatamente o defeito do linear.
  const duracao = 8;
  for (let i = 0; i <= 200; i += 1) {
    const posicao = (duracao * i) / 200;
    const p = potenciaCombinada(posicao, duracao, CURVAS.EQUAL_POWER);
    assert.ok(Math.abs(p - 1) < 1e-9,
      `potencia ${p} em ${posicao.toFixed(3)}s — devia ser 1 (a soma dos quadrados)`);
  }
});

test('linear AFUNDA no meio — o defeito que a equal-power corrige', () => {
  // Este teste documenta o DEFEITO, nao a correcao. Se um dia alguem trocar a
  // curva padrao por linear sem perceber, a potencia no meio cai para ~0,707
  // (queda de 3 dB), e o usuario ouve um "buraco" na passagem.
  const duracao = 8;
  const meio = potenciaCombinada(duracao / 2, duracao, CURVAS.LINEAR);
  assert.ok(perto(meio, Math.SQRT1_2, 1e-9), 'no meio, o linear entrega raiz(0,5) ~ 0,707');
  assert.ok(meio < 0.71, 'e isso e MENOS que 1 — a queda audivel');
});

test('no inicio e no fim da transicao, uma faixa esta cheia e a outra muda', () => {
  const duracao = 6;
  const inicio = ganhosNaTransicao(0, duracao);
  assert.equal(inicio.saindo, 1, 'quem sai comeca em volume cheio');
  assert.ok(perto(inicio.entrando, 0), 'quem entra comeca mudo');

  const fim = ganhosNaTransicao(duracao, duracao);
  assert.ok(perto(fim.saindo, 0), 'quem sai termina mudo');
  assert.equal(fim.entrando, 1, 'quem entra termina em volume cheio');
});

test('a transicao sinaliza quando terminou, para quem toca poder trocar', () => {
  assert.equal(ganhosNaTransicao(3, 6).terminou, false, 'no meio, ainda nao terminou');
  assert.equal(ganhosNaTransicao(6, 6).terminou, true, 'no fim, terminou');
  assert.equal(ganhosNaTransicao(7, 6).terminou, true, 'passou do fim, terminou');
});

test('sem duracao de crossfade, a que sai fica em 1 e a que entra em 0', () => {
  // Sem isto, um crossfade de duracao invalida (0, NaN) faria as DUAS faixas
  // tocarem juntas — que e o oposto do que "desligado" significa.
  for (const ruim of [0, -1, NaN, undefined, null]) {
    const g = ganhosNaTransicao(1, ruim);
    assert.equal(g.saindo, 1, `duracao ${ruim}: quem sai nao pode ser atenuado`);
    assert.equal(g.entrando, 0, `duracao ${ruim}: quem entra nao pode soar`);
    assert.equal(g.terminou, true, `duracao ${ruim}: nao ha transicao em curso`);
  }
});

// ---------------------------------------------------------------------------
// O clamp — o defeito que quebra a reproducao
// ---------------------------------------------------------------------------
test('crossfade maior que metade da faixa e limitado a metade', () => {
  // Fonte: Gapless-5 `setCrossfade` — "Crossfade total exceeds duration...
  // clamping". Sem isto, 12 s de fade numa faixa de 15 s fazem entrada e saida
  // se sobreporem e a faixa NUNCA toca em volume cheio.
  const r = limitarCrossfade(12, 15);

  assert.equal(r.entrada, 7.5, 'limitado a metade da duracao');
  assert.equal(r.saida, 7.5);
  assert.equal(r.limitado, true, 'a interface precisa saber que foi limitado, para avisar');
});

test('crossfade que cabe nao e alterado nem marcado como limitado', () => {
  const r = limitarCrossfade(4, 30);
  assert.equal(r.entrada, 4);
  assert.equal(r.saida, 4);
  assert.equal(r.limitado, false, 'nao mexeu — nao pode dizer que mexeu');
});

test('duracao desconhecida nao limita nada', () => {
  // Radio ao vivo e faixa cuja duracao ainda nao chegou. Nao ha como limitar
  // contra um numero que nao existe — e inventar um seria pior.
  for (const d of [0, -1, NaN, undefined, null]) {
    const r = limitarCrossfade(8, d);
    assert.equal(r.entrada, 8, `duracao ${d}: nao podia ter limitado`);
    assert.equal(r.limitado, false);
  }
});

test('normalizarSegundos acha o valor pedido dentro dos limites', () => {
  assert.equal(normalizarSegundos(0), SEGUNDOS_MIN, 'zero e desligado');
  assert.equal(normalizarSegundos(-3), SEGUNDOS_MIN, 'negativo vira desligado');
  assert.equal(normalizarSegundos(NaN), SEGUNDOS_MIN, 'invalido vira desligado');
  assert.equal(normalizarSegundos(999), SEGUNDOS_MAX, 'acima do teto, satura no teto');
  assert.equal(normalizarSegundos(5), 5, 'dentro da faixa, passa intacto');
});

// ---------------------------------------------------------------------------
// Quando comecar a transicao
// ---------------------------------------------------------------------------
test('a transicao comeca exatamente quando falta o tempo do crossfade', () => {
  const base = { duracao: 200, crossfade: 8, temProxima: true };

  const antes = estadoDaTransicao({ ...base, posicao: 191 });
  assert.equal(antes.deveIniciar, false, 'faltando 9 s e crossfade de 8 s, ainda nao');
  assert.equal(antes.restante, 9);

  const naHora = estadoDaTransicao({ ...base, posicao: 192 });
  assert.equal(naHora.deveIniciar, true, 'faltando exatamente 8 s, comeca');
  assert.equal(naHora.decorrido, 0, 'e o decorrido comeca em zero');

  const depois = estadoDaTransicao({ ...base, posicao: 196 });
  assert.equal(depois.deveIniciar, true);
  assert.equal(depois.decorrido, 4, '4 s dentro da transicao de 8 s');
});

test('sem proxima faixa nao ha transicao', () => {
  // O caso mais comum: a fila acabou. Iniciar crossfade aqui atenuaria a
  // ultima faixa em direcao a nada — e ela terminaria mais baixa.
  const r = estadoDaTransicao({ posicao: 199, duracao: 200, crossfade: 8, temProxima: false });
  assert.equal(r.deveIniciar, false);
  assert.equal(r.ativo, false);
});

test('duracao desconhecida nunca inicia transicao', () => {
  // Radio ao vivo: sem duracao, nao ha "faltando N segundos".
  const r = estadoDaTransicao({ posicao: 100, duracao: NaN, crossfade: 8, temProxima: true });
  assert.equal(r.restante, null, 'sem duracao, o restante e desconhecido — nao zero');
  assert.equal(r.deveIniciar, false);
});

test('crossfade desligado nao inicia transicao, mesmo com proxima faixa', () => {
  const r = estadoDaTransicao({ posicao: 199, duracao: 200, crossfade: 0, temProxima: true });
  assert.equal(r.deveIniciar, false, '0 segundo de crossfade significa desligado');
});

test('o estado usa o crossfade JA LIMITADO, nao o pedido', () => {
  // Se a faixa tem 10 s e o usuario pediu 12 s de crossfade, a janela abre aos
  // 5 s (metade), nao aos -2 s. Usar o valor pedido abriria a janela antes da
  // faixa comecar.
  const r = estadoDaTransicao({ posicao: 6, duracao: 10, crossfade: 12, temProxima: true });
  assert.equal(r.duracaoDoCrossfade, 5, 'o crossfade efetivo e metade da faixa');
  assert.equal(r.deveIniciar, true, 'faltando 4 s e janela de 5 s, ja comecou');
  assert.equal(r.decorrido, 1, '1 s dentro da janela');
});

// ---------------------------------------------------------------------------
// A rampa por tick
// ---------------------------------------------------------------------------
test('a rampa vai ate o proximo tick, nunca a rampa inteira', () => {
  // Fonte: Gapless-5 — "Not ramping for the whole fade because user can pause,
  // set master volume, etc." Uma rampa agendada ate o fim VENCE o pause()
  // do usuario e o volume continua mudando depois de pausado.
  assert.ok(perto(intervaloDaRampa(50), 0.05), '50 ms viram 0,05 s');
  assert.ok(perto(intervaloDaRampa(100), 0.1), '100 ms viram 0,1 s');
  assert.ok(intervaloDaRampa(50) < 8, 'o intervalo e sempre MENOR que o crossfade');
});

test('intervalo de rampa invalido cai em 50 ms, nao em zero', () => {
  // Zero viraria salto instantaneo — audivel como CLIQUE, porque a onda e
  // cortada no meio de um ciclo.
  for (const ruim of [0, -1, NaN, undefined, null]) {
    assert.equal(intervaloDaRampa(ruim), 0.05, `tick ${ruim} devia cair no padrao seguro`);
  }
});

test('intervalo de rampa tem teto de 1 s', () => {
  // Acima disso a rampa fica grosseira: o fade vira degrau, e o ouvido percebe.
  assert.equal(intervaloDaRampa(5000), 1, 'tick enorme satura em 1 s');
});

test('aproximarGanho caminha em direcao ao alvo sem pular', () => {
  const alvo = 1;
  const meio = aproximarGanho(0, alvo, 0.025, 50);
  assert.ok(meio > 0 && meio < 1, 'no meio do intervalo, esta entre os dois');
  assert.ok(perto(meio, 0.5), 'metade do tempo, metade do caminho');
});

test('aproximarGanho chega ao alvo e para — nao ultrapassa', () => {
  // Ultrapassar faria o ganho oscilar em torno do alvo, audivel como tremor.
  assert.equal(aproximarGanho(0, 1, 1, 50), 1, 'tempo de sobra chega exato');
  assert.equal(aproximarGanho(0, 1, 999, 50), 1, 'tempo enorme nao passa do alvo');
});

test('aproximarGanho funciona descendo tambem', () => {
  assert.ok(perto(aproximarGanho(1, 0, 0.025, 50), 0.5), 'descendo, mesma proporcao');
  assert.equal(aproximarGanho(1, 0, 1, 50), 0, 'chega ao zero exato');
});

test('aproximarGanho com valores invalidos nao produz NaN', () => {
  // NaN num GainNode zera o audio silenciosamente.
  assert.equal(aproximarGanho(NaN, 1, 1, 50), 1, 'atual invalido: vai ao alvo');
  assert.equal(aproximarGanho(0, NaN, 1, 50), 0, 'alvo invalido: fica onde esta');
  assert.equal(aproximarGanho(0.5, 0.5, NaN, 50), 0.5, 'decorrido invalido: nao mexe');
});

// ---------------------------------------------------------------------------
// A invariante que amarra tudo
// ---------------------------------------------------------------------------
test('a potencia combinada nunca cai abaixo de 1 em toda a faixa de crossfades', () => {
  // Varredura de propriedade: para QUALQUER duracao de crossfade plausivel e
  // em QUALQUER ponto da transicao, a equal-power nao deixa a energia cair.
  // E isto que o usuario percebe como "sem buraco".
  for (const duracao of [0.5, 1, 2, 4, 8, 12]) {
    for (let i = 0; i <= 100; i += 1) {
      const posicao = (duracao * i) / 100;
      const p = potenciaCombinada(posicao, duracao, CURVAS.EQUAL_POWER);
      assert.ok(p >= 1 - 1e-9,
        `duracao ${duracao}s, posicao ${posicao.toFixed(3)}s: potencia ${p} caiu abaixo de 1`);
    }
  }
});
