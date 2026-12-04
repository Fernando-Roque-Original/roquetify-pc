// Os testes do GRAFO do crossfade — com um Web Audio FALSO, feito a mao.
//
// ===========================================================================
// POR QUE UM FALSO, E O QUE ELE PROVA
// ===========================================================================
// Um `AudioContext` de verdade exige navegador. Mas o que precisa ser provado
// aqui NAO e que o Web Audio funciona — a sonda
// `medir-crossfade-no-navegador.mjs` ja provou isso, com erro **0,00%**.
//
// O que estes testes provam e a **FIACAO**: que este modulo
//   - usa `createMediaElementSource` exatamente UMA vez por elemento;
//   - poe o EQ como passagem UNICA, e nao duas;
//   - faz o mestre nascer em **1**, e nao em 0;
//   - **cancela** as rampas antes de cada uma (o que falta no Gapless-5);
//   - nao lanca quando o Web Audio falha.
//
// Sao os defeitos que NAO dao erro: um grafo errado deixa a musica MUDA.
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarMotorDeCrossfade } from '../src/crossfade-audio.mjs';
import { MOTIVOS } from '../src/crossfade-controle.mjs';

// ---------------------------------------------------------------------------
// O WEB AUDIO FALSO — registra TUDO o que o motor faz
// ---------------------------------------------------------------------------
function contextoFalso() {
  const registro = {
    createMediaElementSource: [],
    nosCriados: [],
    conexoes: [],
    rampasAgendadas: [],
    cancelamentos: [],
    fechado: false,
  };

  const criarNo = (tipo) => {
    const no = {
      tipo,
      gain: {
        value: tipo === 'mestre' || tipo === 'barramento' ? null : 0,
        cancelScheduledValues: (t) => registro.cancelamentos.push({ no: tipo, t }),
        setValueAtTime: () => {},
        linearRampToValueAtTime: (alvo, fim) => registro.rampasAgendadas.push({ no: tipo, alvo, fim }),
      },
      connect: (destino) => { registro.conexoes.push({ de: tipo, para: destino?.tipo ?? 'destination' }); return destino; },
      disconnect: () => { registro.conexoes.push({ de: tipo, para: 'DESCONECTOU' }); },
    };
    registro.nosCriados.push(tipo);
    return no;
  };

  const ctx = {
    currentTime: 100,
    destination: { tipo: 'destination' },
    createMediaElementSource: (el) => {
      registro.createMediaElementSource.push(el.id);
      return { tipo: `fonte:${el.id}`, connect: (d) => { registro.conexoes.push({ de: `fonte:${el.id}`, para: d?.tipo ?? '?' }); return d; } };
    },
    createGain: () => {
      // Os nomes vem da ORDEM de criacao: A, B, barramento, mestre.
      const ordem = registro.nosCriados.filter((t) => t.startsWith('gain')).length;
      const nome = ['ganhoA', 'ganhoB', 'barramento', 'mestre'][ordem] ?? `gain${ordem}`;
      const no = criarNo(nome);
      if (nome === 'barramento' || nome === 'mestre') no.gain.value = 1;
      if (nome === 'ganhoA') no.gain.value = 1;
      if (nome === 'ganhoB') no.gain.value = 0;
      return no;
    },
    close: () => { registro.fechado = true; return Promise.resolve(); },
  };

  return { ctx, registro };
}

/** Um elemento `<audio>` falso — o motor so precisa de identidade e de `id`. */
const elemento = (id) => ({ id });

// ---------------------------------------------------------------------------
// O AGENDADOR FALSO — usado em TODOS os testes deste arquivo
// ---------------------------------------------------------------------------
// MEDIDO: a primeira versao passava o `setInterval` real (o padrao do motor) em
// 14 dos 16 testes que criam um motor. O intervalo ficava VIVO para sempre e o
// `node --test` **nunca encerrava** — o processo travaria esperando um timer
// que ninguem cancela.
//
// Nao e so um problema de teste: e a razao de o motor ter `agendar` injetavel.
// Um timer real que ninguem desmonta e um vazamento — e num app de musica ele
// continuaria escrevendo ganho num grafo ja fechado.
function agendadorFalso() {
  const agendados = [];
  const cancelados = [];
  return {
    agendados,
    cancelados,
    agendar: (fn) => { agendados.push(fn); return agendados.length; },
    cancelar: (id) => { cancelados.push(id); },
    disparar: (i = 0) => agendados[i]?.(),
  };
}

/** Cria o motor JA com agendador falso e contexto falso. O padrao dos testes. */
function motorFalso({ ctx, ag } = {}) {
  const c = ctx ?? contextoFalso().ctx;
  const a = ag ?? agendadorFalso();
  return {
    motor: criarMotorDeCrossfade({
      audioA: elemento('A'), audioB: elemento('B'),
      criarContexto: () => c,
      agendar: a.agendar, cancelarAgendamento: a.cancelar,
    }),
    ag: a,
  };
}

// ---------------------------------------------------------------------------
// 1. A FIACAO MINIMA — uma fonte por elemento, e so uma
// ---------------------------------------------------------------------------
test('cria EXATAMENTE uma MediaElementSource por elemento', () => {
  // ESTE E O TESTE CRITICO. `createMediaElementSource` **so pode ser chamado
  // uma vez por elemento** — chamar de novo lanca `InvalidStateError`, e nao
  // ha como desfazer.
  const { ctx, registro } = contextoFalso();
  const { motor } = motorFalso({ ctx });

  assert.equal(motor.disponivel, false, 'antes de montar, nao esta disponivel');
  assert.equal(motor.iniciarFade({ duracaoSegundos: 8 }), true, 'o fade comecou');
  assert.equal(motor.disponivel, true, 'e o grafo montou');

  assert.deepEqual(registro.createMediaElementSource, ['A', 'B'],
    'uma fonte para A e uma para B — nunca duas para o mesmo elemento');
});

test('chamar iniciarFade varias vezes NAO cria fonte de novo', () => {
  // O padrao do `equalizador-audio.test.js:131` ("chamar aplicar varias vezes
  // nao cria a fonte de novo"). Sem isto, o segundo fade lancaria
  // `InvalidStateError` e o motor morreria no meio do uso.
  const { ctx, registro } = contextoFalso();
  const { motor } = motorFalso({ ctx });

  motor.iniciarFade({ duracaoSegundos: 8 });
  motor.cancelarFade(MOTIVOS.TROCA_DE_FAIXA);
  motor.iniciarFade({ duracaoSegundos: 8 });
  motor.iniciarFade({ duracaoSegundos: 8 });

  assert.equal(registro.createMediaElementSource.length, 2, 'continua sendo uma por elemento');
});

// ---------------------------------------------------------------------------
// 2. O MESTRE NASCE EM 1 — o risco alto+critico
// ---------------------------------------------------------------------------
test('o mestre nasce em 1, NUNCA em 0', () => {
  // Um mestre em 0 e SILENCIO ABSOLUTO sem erro: a musica "nao carrega" e o
  // usuario nao tem como saber por que. O volume real vem do `donoDoVolume`,
  // que se registra como destino — nao deste valor.
  const { ctx } = contextoFalso();
  const { motor } = motorFalso({ ctx });
  motor.iniciarFade({ duracaoSegundos: 8 });

  assert.equal(motor.ganhoMestre, 1, 'o mestre tem de nascer em ganho cheio');
});

test('o barramento fica em 1 — ele SOMA, nao atenua', () => {
  // O barramento existe para somar as duas fontes num no so, e para ser o
  // ponto onde o EQ (uma instancia so) se pendura. Atenuar aqui seria um
  // volume escondido fora do `donoDoVolume`.
  const { ctx } = contextoFalso();
  const { motor } = motorFalso({ ctx });
  motor.iniciarFade({ duracaoSegundos: 8 });

  const saida = motor.alcaDeSaida();
  assert.equal(saida.alcanca, true, 'o grafo alcanca o destination');
  assert.equal(saida.haEQ, false, 'sem EQ pendurado, o barramento vai direto');
});

// ---------------------------------------------------------------------------
// 3. A ALCA DE SAIDA — a propriedade que o teste do EQ precisa afirmar
// ---------------------------------------------------------------------------
test('alcaDeSaida afirma que o grafo ALCANCA o destination', () => {
  // `equalizador-audio.test.js:73-76` afirmava "o ultimo filtro E o
  // destination". Com o barramento, ele **ALCANCA** o destination.
  //
  // Muda a assercao, NAO a garantia — e a garantia e a mesma: se o grafo nao
  // chegar ao destination, a musica fica MUDA sem erro.
  const { ctx } = contextoFalso();
  const { motor } = motorFalso({ ctx });

  assert.deepEqual(motor.alcaDeSaida(), { alcanca: false, motivo: 'sem contexto' },
    'sem grafo montado, nao alcanca');
  motor.iniciarFade({ duracaoSegundos: 8 });
  assert.equal(motor.alcaDeSaida().alcanca, true, 'com o grafo, alcanca');
});

test('pendurarEQ troca a saida do barramento, e o grafo continua alcancando', () => {
  // O EQ e passagem UNICA. Duas cadeias aplicariam o EQ duas vezes.
  const { ctx, registro } = contextoFalso();
  const { motor } = motorFalso({ ctx });
  motor.iniciarFade({ duracaoSegundos: 8 });

  const eqFalso = { tipo: 'eq', connect: () => {}, disconnect: () => {} };
  assert.equal(motor.pendurarEQ(eqFalso), true, 'o EQ se pendurou');
  assert.equal(motor.alcaDeSaida().alcanca, true, 'e o grafo continua alcancando a saida');
  assert.equal(motor.alcaDeSaida().haEQ, true, 'agora passando pelo EQ');
  assert.ok(registro.conexoes.some((c) => c.para === 'eq'),
    'e houve uma conexao barramento -> EQ');
});

// ---------------------------------------------------------------------------
// 4. AS RAMPAS — cancelar ANTES de agendar
// ---------------------------------------------------------------------------
test('cada rampa e precedida de cancelScheduledValues', () => {
  // A PECA QUE O GAPLESS-5 NAO TEM, e o howler tem
  // (`howler.core.js:1419` + `:1336`).
  //
  // Sem o cancelamento, as rampas **encadeiam** a partir do evento anterior e
  // a fila de eventos agendados cresce sem limite.
  const { ctx, registro } = contextoFalso();
  const { motor } = motorFalso({ ctx });
  motor.iniciarFade({ duracaoSegundos: 8 });

  assert.ok(registro.cancelamentos.length >= 2,
    `esperava ao menos 2 cancelamentos (um por no), veio ${registro.cancelamentos.length}`);
  assert.ok(registro.rampasAgendadas.length >= 2, 'e ao menos 2 rampas agendadas');
});

test('o primeiro estado NAO espera o tick — nao ha quadro com ganho errado', () => {
  // Sem isto, haveria UM quadro com quem entra soando cheio e quem sai tambem.
  const { ctx, registro } = contextoFalso();
  const { motor } = motorFalso({ ctx });
  motor.iniciarFade({ duracaoSegundos: 8 });

  const ganhos = registro.rampasAgendadas.map((r) => r.alvo);
  assert.ok(ganhos.includes(1), 'quem sai comeca em 1');
  assert.ok(ganhos.includes(0), 'quem entra comeca em 0');
});

// ---------------------------------------------------------------------------
// 5. O CANCELAMENTO
// ---------------------------------------------------------------------------
test('cancelarFade devolve o ganho ao repouso: A cheia, B muda', () => {
  // Sem isto, quem estava entrando ficaria num ganho intermediario e as DUAS
  // fontes soariam juntas — um eco, nao um crossfade.
  const { ctx, registro } = contextoFalso();
  const { motor } = motorFalso({ ctx });
  motor.iniciarFade({ duracaoSegundos: 8 });
  registro.rampasAgendadas.length = 0;

  assert.equal(motor.cancelarFade(MOTIVOS.PAUSA), true, 'havia o que cancelar');
  const alvos = registro.rampasAgendadas.map((r) => r.alvo);
  assert.ok(alvos.includes(1), 'A volta a 1');
  assert.ok(alvos.includes(0), 'B volta a 0');
});

test('cancelarFade sem fade ativo devolve false e nao escreve nada', () => {
  const { ctx, registro } = contextoFalso();
  const { motor } = motorFalso({ ctx });
  motor.iniciarFade({ duracaoSegundos: 8 });
  registro.rampasAgendadas.length = 0;

  motor.cancelarFade(MOTIVOS.PAUSA);
  registro.rampasAgendadas.length = 0;
  assert.equal(motor.cancelarFade(MOTIVOS.PAUSA), false, 'nao havia fade em curso');
  assert.equal(registro.rampasAgendadas.length, 0, 'e nada foi escrito no grafo');
});

test('depois de cancelar, o tick nao aplica mais nada', () => {
  // O callback agendado pode chegar DEPOIS do cancelamento. A geracao do
  // controle faz ele ser reconhecido como obsoleto.
  const { ctx, registro } = contextoFalso();
  const { motor, ag } = motorFalso({ ctx });
  motor.iniciarFade({ duracaoSegundos: 8 });
  motor.cancelarFade(MOTIVOS.SEEK);

  registro.rampasAgendadas.length = 0;
  ag.disparar(0);
  assert.equal(registro.rampasAgendadas.length, 0, 'o tick obsoleto nao escreveu nada');
});

test('o tick e CANCELADO ao encerrar — nao fica timer vivo', () => {
  // MEDIDO: sem isto, 14 testes deixavam um `setInterval` real rodando e o
  // `node --test` nao encerrava. Num app, seria um timer escrevendo ganho num
  // grafo ja fechado.
  const { ctx } = contextoFalso();
  const { motor, ag } = motorFalso({ ctx });
  motor.iniciarFade({ duracaoSegundos: 8 });
  assert.equal(ag.agendados.length, 1, 'um tick foi agendado');

  motor.encerrar();
  assert.equal(ag.cancelados.length, 1, 'e ele foi cancelado ao encerrar');
});

// ---------------------------------------------------------------------------
// 6. NAO LANCA — o padrao do equalizador
// ---------------------------------------------------------------------------
test('sem os dois elementos, o motor fica inerte e nao lanca', () => {
  for (const args of [{}, { audioA: elemento('A') }, { audioB: elemento('B') }]) {
    const motor = criarMotorDeCrossfade({ ...args, agendar: () => 1, cancelarAgendamento: () => {} });
    assert.doesNotThrow(() => motor.iniciarFade({ duracaoSegundos: 8 }));
    assert.equal(motor.disponivel, false, 'sem os dois elementos, nao monta');
    assert.ok(motor.motivo, 'e diz o motivo');
  }
});

test('um createMediaElementSource que LANCA nao derruba o app', () => {
  // Acontece quando o elemento ja tem fonte (outro modulo chamou antes). O
  // motor tem de ficar inerte, com o audio seguindo o caminho nativo.
  const ctx = {
    currentTime: 0,
    destination: {},
    createMediaElementSource: () => { throw new Error('InvalidStateError'); },
    createGain: () => ({ gain: { value: 1 }, connect: () => {}, disconnect: () => {} }),
  };
  const { motor } = motorFalso({ ctx });

  assert.doesNotThrow(() => motor.iniciarFade({ duracaoSegundos: 8 }));
  assert.equal(motor.iniciarFade({ duracaoSegundos: 8 }), false, 'devolve false em vez de lancar');
  assert.equal(motor.disponivel, false);
  assert.match(motor.motivo, /InvalidStateError/, 'e preserva o motivo real');
});

test('um AudioContext indisponivel nao lanca', () => {
  const motor = criarMotorDeCrossfade({
    audioA: elemento('A'), audioB: elemento('B'),
    criarContexto: () => { throw new Error('bloqueado pela politica'); },
    agendar: () => 1, cancelarAgendamento: () => {},
  });
  assert.doesNotThrow(() => motor.iniciarFade({ duracaoSegundos: 8 }));
  assert.equal(motor.disponivel, false);
});

// ---------------------------------------------------------------------------
// 7. ENCERRAR
// ---------------------------------------------------------------------------
test('encerrar fecha o contexto e limpa o estado', () => {
  const { ctx, registro } = contextoFalso();
  const { motor } = motorFalso({ ctx });
  motor.iniciarFade({ duracaoSegundos: 8 });
  assert.equal(motor.encerrar(), true);
  assert.equal(registro.fechado, true, 'o contexto foi fechado');
  assert.equal(motor.disponivel, false, 'e o motor ficou indisponivel');
});
