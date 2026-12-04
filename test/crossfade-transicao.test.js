// Os testes da TRANSICAO — e os dois defeitos audiveis que ela impede.
//
// ===========================================================================
// OS DOIS DEFEITOS, e os dois tem som
// ===========================================================================
// 1. **O SILENCIO ENTRE AS FAIXAS.** Se quem sai for pausado antes de quem
//    entra estar tocando, ha um intervalo sem nenhuma das duas. Fonte:
//    Gapless-5 (`gapless5.js:303-316`) — `pause()` DEPOIS de `start()`.
//
// 2. **O PULO DUPLO.** O `audio` continua tocando a faixa A durante o fade.
//    Quando A termina, o `ended` dispara e o `handleTrackEnded` avanca a fila
//    **sobre uma transicao que o crossfade ja consumiu** — a faixa B toca, e o
//    app pula para a C.
//
// **Os dois so aparecem com audio tocando** — e por isso a ordem tem de ser
// provada aqui, onde ha dublês que registram a sequencia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarTransicao, ESTADOS } from '../src/crossfade-transicao.mjs';
import { criarAntecipacao } from '../src/crossfade-antecipacao.mjs';
import { MOTIVOS } from '../src/crossfade-controle.mjs';

const ITEM_B = { id: 'b', name: 'Faixa B', durationSeconds: 200 };
const URL_B = 'ytmusic:bbb';

/** Um elemento `<audio>` falso que REGISTRA tudo, na ordem. */
function elementoFalso(nome, registro) {
  return {
    src: null,
    _nome: nome,
    play() { registro.push(`play:${nome}`); return Promise.resolve(); },
    pause() { registro.push(`pause:${nome}`); },
    removeAttribute(attr) { if (attr === 'src') { this.src = null; registro.push(`removeSrc:${nome}`); } },
  };
}

/** Um motor falso que registra e permite controlar `fadeConcluido`. */
function motorFalso(registro, { aceitaFade = true } = {}) {
  return {
    _concluido: false,
    _cancelamentos: [],
    disponivel: true,
    get fadeConcluido() { return this._concluido; },
    iniciarFade({ duracaoSegundos }) {
      registro.push(`iniciarFade:${duracaoSegundos}`);
      return aceitaFade;
    },
    cancelarFade(motivo) {
      registro.push(`cancelarFade:${motivo}`);
      this._cancelamentos.push(motivo);
      return true;
    },
    _terminar() { this._concluido = true; },
  };
}

/** Um agendador falso: guarda os callbacks em vez de usar timer real. */
function agendadorFalso() {
  const fila = [];
  return {
    fila,
    agendar: (fn) => { fila.push(fn); return fila.length; },
    cancelar: () => {},
    /** Roda o ultimo callback agendado. */
    passo: () => { const f = fila.pop(); if (f) f(); },
    get pendentes() { return fila.length; },
  };
}

/** Monta a transicao com tudo falso. Devolve tambem o registro da ordem. */
function montar({ aceitaFade = true } = {}) {
  const registro = [];
  const motor = motorFalso(registro, { aceitaFade });
  const ag = agendadorFalso();
  const principal = elementoFalso('principal', registro);
  const secundario = elementoFalso('secundario', registro);
  const antecipacao = criarAntecipacao();
  // Deixa a URL "pronta" na antecipacao, como no uso real.
  antecipacao.devePedir({ proxima: ITEM_B, posicaoSegundos: 190, duracaoSegundos: 200, isLive: false, crossfadeSegundos: 8 });
  antecipacao.guardar({ geracaoDoPedido: antecipacao.geracao, item: ITEM_B, url: URL_B });

  const trocas = [];
  const transicao = criarTransicao({
    motor, antecipacao, audioPrincipal: principal, audioSecundario: secundario,
    aplicarNoPrincipal: (item, url) => { trocas.push({ item, url }); registro.push('aplicarNoPrincipal'); },
    agendar: ag.agendar, cancelarAgendamento: ag.cancelar,
  });
  return { transicao, motor, ag, principal, secundario, registro, trocas, antecipacao };
}

// ---------------------------------------------------------------------------
// 1. A ORDEM — o defeito do silencio
// ---------------------------------------------------------------------------
test('o segundo elemento TOCA antes de qualquer pause — senao abre silencio', () => {
  // ESTE E O TESTE DO DEFEITO 1.
  // Fonte: Gapless-5 `gapless5.js:303-316` — `pause()` DEPOIS de `start()`.
  const { transicao, registro } = montar();

  assert.equal(transicao.comecar({ item: ITEM_B, url: URL_B, duracaoSegundos: 8 }), true);

  const posPlay = registro.indexOf('play:secundario');
  const posFade = registro.indexOf('iniciarFade:8');
  assert.ok(posPlay >= 0, 'o segundo elemento tem de tocar');
  assert.ok(posFade >= 0, 'e o fade tem de comecar');
  assert.ok(posPlay < posFade,
    `o play:secundario (posicao ${posPlay}) tem de vir ANTES do fade (${posFade}) — ` +
    'inverter abriria um silencio entre as duas faixas');

  // E NENHUM pause aconteceu ainda: quem sai continua tocando durante o fade.
  assert.equal(registro.filter((r) => r.startsWith('pause:')).length, 0,
    'nenhum pause pode acontecer no inicio — quem sai toca ate o fim do fade');
});

test('a fonte e aplicada no elemento principal e SO ENTAO o segundo para', () => {
  // O mesmo principio no fim: o principal assume primeiro, o secundario para
  // depois. A ordem inversa abriria silencio no outro extremo.
  const { transicao, motor, registro, trocas } = montar();
  transicao.comecar({ item: ITEM_B, url: URL_B, duracaoSegundos: 8 });

  motor._terminar();
  transicao.concluir();

  const posAplicar = registro.indexOf('aplicarNoPrincipal');
  const posPausa = registro.indexOf('pause:secundario');
  assert.ok(posAplicar >= 0, 'a fonte foi aplicada no principal');
  assert.ok(posPausa >= 0, 'o segundo elemento parou');
  assert.ok(posAplicar < posPausa,
    `aplicar (${posAplicar}) tem de vir antes do pause:secundario (${posPausa})`);

  assert.equal(trocas.length, 1, 'a troca aconteceu uma vez');
  assert.equal(trocas[0].url, URL_B, 'e com a URL certa');
  assert.equal(trocas[0].item.id, 'b');
});

// ---------------------------------------------------------------------------
// 2. O `ended` — o defeito do pulo duplo
// ---------------------------------------------------------------------------
test('durante o fade, o ended NAO pode avancar a fila', () => {
  // ESTE E O TESTE DO DEFEITO 2.
  // O `audio` continua tocando a faixa A; quando A termina, o `ended` dispara.
  // Sem esta guarda, o `handleTrackEnded` avancaria a fila sobre uma transicao
  // que o crossfade JA consumiu — a B toca e o app pula para a C.
  const { transicao } = montar();
  assert.equal(transicao.deveIgnorarEnded(), false, 'em repouso, o ended vale');

  transicao.comecar({ item: ITEM_B, url: URL_B, duracaoSegundos: 8 });
  assert.equal(transicao.deveIgnorarEnded(), true, 'durante o fade, o ended tem de ser IGNORADO');
  assert.equal(transicao.estado, ESTADOS.EM_FADE);
});

test('depois de trocar a fonte, o ended volta a valer', () => {
  // A guarda nao pode ser permanente: se ficasse ligada, a fila NUNCA
  // avancaria sozinha depois do primeiro crossfade.
  const { transicao, motor } = montar();
  transicao.comecar({ item: ITEM_B, url: URL_B, duracaoSegundos: 8 });
  motor._terminar();
  transicao.concluir();

  assert.equal(transicao.deveIgnorarEnded(), false, 'em repouso de novo');
  assert.equal(transicao.estado, ESTADOS.OCIOSO);
});

// ---------------------------------------------------------------------------
// 3. O CANCELAMENTO
// ---------------------------------------------------------------------------
test('cancelar para o fade, cancela no motor, para o segundo e LIMPA a fonte', () => {
  // O teste pegou a ausencia da limpeza: o `cancelar` chamava `pause()` mas
  // deixava o `src` do segundo elemento carregado — memoria ocupada por uma
  // faixa que nao vai tocar, e um estado ambiguo ("tem src" != "em transicao").
  const { transicao, motor, registro, secundario } = montar();
  transicao.comecar({ item: ITEM_B, url: URL_B, duracaoSegundos: 8 });
  assert.equal(secundario.src, URL_B, 'no inicio do fade, a fonte esta la');
  registro.length = 0;

  assert.equal(transicao.cancelar(MOTIVOS.PAUSA), true, 'havia o que cancelar');

  assert.deepEqual(motor._cancelamentos, [MOTIVOS.PAUSA], 'o motor recebeu o motivo');
  assert.equal(transicao.estado, ESTADOS.OCIOSO, 'e voltou ao repouso');
  assert.equal(secundario.src, null, 'o segundo elemento perdeu a fonte');
});

test('a ORDEM do cancelamento: o motor ANTES do segundo elemento', () => {
  // MOTIVO: se o segundo elemento parar antes do motor, existe um quadro em
  // que o ganho de B ainda nao voltou a zero — e B esta mudo enquanto A
  // tambem esta. **Silencio de um quadro.**
  const { transicao, motor, registro } = montar();
  transicao.comecar({ item: ITEM_B, url: URL_B, duracaoSegundos: 8 });
  registro.length = 0;

  transicao.cancelar(MOTIVOS.SEEK);

  const posMotor = registro.indexOf(`cancelarFade:${MOTIVOS.SEEK}`);
  const posPausa = registro.indexOf('pause:secundario');
  assert.ok(posMotor >= 0 && posPausa >= 0, 'os dois aconteceram');
  assert.ok(posMotor < posPausa,
    `cancelarFade (${posMotor}) tem de vir antes do pause:secundario (${posPausa})`);
});

test('cancelar sem transicao devolve false', () => {
  const { transicao } = montar();
  assert.equal(transicao.cancelar(MOTIVOS.PAUSA), false, 'nao havia nada');
});

test('depois de cancelar, o acompanhamento nao troca mais nada', () => {
  // O callback agendado pode chegar DEPOIS do cancelamento. Sem o guarda de
  // estado, ele trocaria a fonte de uma transicao morta.
  const { transicao, motor, ag, trocas } = montar();
  transicao.comecar({ item: ITEM_B, url: URL_B, duracaoSegundos: 8 });
  transicao.cancelar(MOTIVOS.TROCA_DE_FAIXA);

  motor._terminar();
  ag.passo();   // o callback obsoleto chega

  assert.equal(trocas.length, 0, 'o callback obsoleto NAO trocou a fonte');
  assert.equal(transicao.estado, ESTADOS.OCIOSO);
});

// ---------------------------------------------------------------------------
// 4. O ACOMPANHAMENTO — o fade que nao termina
// ---------------------------------------------------------------------------
test('quando o motor diz que o fade acabou, a troca acontece', () => {
  const { transicao, motor, ag, trocas } = montar();
  transicao.comecar({ item: ITEM_B, url: URL_B, duracaoSegundos: 8 });

  motor._terminar();
  ag.passo();

  assert.equal(trocas.length, 1, 'a troca aconteceu no acompanhamento');
  assert.equal(transicao.estado, ESTADOS.OCIOSO);
});

test('enquanto o fade NAO acabou, o acompanhamento nao troca e reagenda', () => {
  const { transicao, ag, trocas } = montar();
  transicao.comecar({ item: ITEM_B, url: URL_B, duracaoSegundos: 8 });
  const antes = ag.pendentes;

  ag.passo();   // o motor ainda nao concluiu

  assert.equal(trocas.length, 0, 'nao trocou');
  assert.ok(ag.pendentes >= antes, 'e reagendou — senao o fade nunca seria observado');
});

// ---------------------------------------------------------------------------
// 5. PRE-REQUISITOS — nada lanca, tudo devolve estado
// ---------------------------------------------------------------------------
test('sem item ou sem url, nao comeca e nao lanca', () => {
  for (const caso of [{ url: URL_B }, { item: ITEM_B }, { item: null, url: null }]) {
    const { transicao } = montar();
    assert.doesNotThrow(() => transicao.comecar({ ...caso, duracaoSegundos: 8 }));
    assert.equal(transicao.comecar({ ...caso, duracaoSegundos: 8 }), false);
    assert.ok(transicao.motivo, 'e diz o motivo');
    assert.equal(transicao.emTransicao, false);
  }
});

test('sem segundo elemento, nao comeca', () => {
  const registro = [];
  const t = criarTransicao({
    motor: motorFalso(registro), antecipacao: criarAntecipacao(),
    audioPrincipal: elementoFalso('p', registro), audioSecundario: null,
    agendar: () => 1, cancelarAgendamento: () => {},
  });
  assert.equal(t.comecar({ item: ITEM_B, url: URL_B, duracaoSegundos: 8 }), false);
  assert.equal(t.motivo, 'sem segundo elemento');
});

test('se o MOTOR recusar o fade, o segundo elemento volta ao silencio', () => {
  // Se o motor nao monta (Web Audio indisponivel, por exemplo), o `audioB` ja
  // pode ter recebido `src` e tocado. **Deixar assim seria DUAS FAIXAS
  // tocando juntas** — pior que nao ter crossfade.
  const { transicao, registro, secundario } = montar({ aceitaFade: false });
  assert.equal(transicao.comecar({ item: ITEM_B, url: URL_B, duracaoSegundos: 8 }), false);

  assert.ok(registro.includes('pause:secundario'), 'o segundo elemento foi pausado');
  assert.equal(secundario.src, URL_B, 'a fonte fica — mas ele esta pausado');
  assert.equal(transicao.emTransicao, false, 'e nao ha transicao');
});

test('comecar duas vezes nao cria duas transicoes', () => {
  const { transicao, motor } = montar();
  assert.equal(transicao.comecar({ item: ITEM_B, url: URL_B, duracaoSegundos: 8 }), true);
  assert.equal(transicao.comecar({ item: ITEM_B, url: URL_B, duracaoSegundos: 8 }), false);
  assert.equal(motor._cancelamentos.length, 0, 'e nao cancelou a primeira');
});

test('concluir sem fade ativo devolve false', () => {
  const { transicao } = montar();
  assert.equal(transicao.concluir(), false);
});

// ---------------------------------------------------------------------------
// 6. O `play()` QUE REJEITA — politica de autoplay
// ---------------------------------------------------------------------------
test('um play() que rejeita nao derruba a transicao', () => {
  // O navegador pode recusar `play()` sem gesto do usuario. A transicao tem de
  // seguir — o fade ainda vale, e o `play` do elemento principal tambem pode
  // ser recusado do mesmo jeito.
  const registro = [];
  const motor = motorFalso(registro);
  const ag = agendadorFalso();
  const secundario = {
    src: null,
    play: () => Promise.reject(new Error('NotAllowedError')),
    pause: () => { registro.push('pause:secundario'); },
    removeAttribute: () => {},
  };
  const t = criarTransicao({
    motor, antecipacao: criarAntecipacao(),
    audioPrincipal: elementoFalso('principal', registro), audioSecundario: secundario,
    aplicarNoPrincipal: () => { registro.push('aplicarNoPrincipal'); },
    agendar: ag.agendar, cancelarAgendamento: ag.cancelar,
  });

  assert.equal(t.comecar({ item: ITEM_B, url: URL_B, duracaoSegundos: 8 }), true,
    'a transicao comecou mesmo com o play rejeitado');
  assert.equal(t.estado, ESTADOS.EM_FADE);

  motor._terminar();
  t.concluir();
  assert.ok(registro.includes('aplicarNoPrincipal'), 'e a troca aconteceu');
});

// ---------------------------------------------------------------------------
// 7. ENCERRAR
// ---------------------------------------------------------------------------
test('encerrar cancela e volta ao repouso', () => {
  const { transicao } = montar();
  transicao.comecar({ item: ITEM_B, url: URL_B, duracaoSegundos: 8 });
  assert.equal(transicao.encerrar(), true);
  assert.equal(transicao.estado, ESTADOS.OCIOSO);
  assert.equal(transicao.emTransicao, false);
});
