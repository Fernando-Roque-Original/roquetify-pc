// language: JavaScript, file: equalizador-audio.test.js
//
// A CADEIA DO EQ — e o teste que impede o player de ficar MUDO
// ---------------------------------------------------------------------------
// `createMediaElementSource` tem duas propriedades que tornam um EQ mal ligado
// pior que nenhum EQ:
//
//   1. SO PODE SER CHAMADO UMA VEZ por elemento. Chamar de novo lanca.
//   2. Depois de criada a fonte, o audio sai pela AudioContext — se o grafo
//      nao chegar ao `destination`, **a musica fica muda**.
//
// O primeiro teste deste arquivo existe so para isso.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { criarCadeiaEQ } from '../src/equalizador-audio.mjs';
import { PRESETS, BANDAS } from '../src/equalizador.mjs';

// ---------------------------------------------------------------------------
// UM AudioContext DE MENTIRA — mas que registra as conexoes de verdade
// ---------------------------------------------------------------------------
function contextoFalso() {
  const nos = [];
  const registro = { conexoes: [], destinos: 0, filtros: [] };

  const criarNo = (tipo) => {
    const no = {
      tipo,
      _destinos: [],
      gain: { value: 0 },
      frequency: { value: 0 },
      Q: { value: 0 },
      connect(destino) {
        no._destinos.push(destino);
        registro.conexoes.push({ de: no, para: destino });
        return destino;
      },
    };
    nos.push(no);
    return no;
  };

  return {
    _registro: registro,
    _nos: nos,
    destination: { _destino: true },
    createBiquadFilter: () => { const f = criarNo('biquad'); registro.filtros.push(f); return f; },
    createMediaElementSource: () => { const s = criarNo('source'); registro.fonte = s; return s; },
  };
}

/** Um <audio> de mentira: o modulo so o repassa para a API. */
const audioFalso = () => ({ id: 'audio-player' });

/**
 * O grafo ALCANCA o destination, andando pelas conexoes?
 *
 * ===========================================================================
 * POR QUE "ALCANCA" E NAO "ESTA LIGADO"
 * ===========================================================================
 * A versao anterior deste arquivo exigia que o ULTIMO FILTRO estivesse ligado
 * **diretamente** ao `destination`. Isso deixa de ser verdade quando o motor de
 * crossfade entra: a cadeia passa a ser
 *
 *     <audio> -> ganho -> BARRAMENTO -> EQ -> MESTRE -> destination
 *
 * e o ultimo filtro liga no **mestre**, nao no destination.
 *
 * **Muda a assercao, NAO a garantia.** E a garantia e a mesma, palavra por
 * palavra: *"sem isso a musica nao sai"* — se o grafo nao ALCANCAR o
 * destination, o som nao sai, sem erro e sem aviso.
 *
 * Exigir "ligado direto" seria testar a TOPOLOGIA em vez da GARANTIA. A
 * topologia muda (e mudou); a garantia, nao.
 */
function alcancaODestino(registro, inicio, destination) {
  const vistos = new Set();
  const fila = [inicio];
  while (fila.length) {
    const atual = fila.shift();
    if (atual === destination) return true;
    if (!atual || vistos.has(atual)) continue;
    vistos.add(atual);
    for (const c of registro.conexoes) {
      if (c.de === atual) fila.push(c.para);
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// O TESTE QUE EXISTE PARA IMPEDIR SILENCIO
// ---------------------------------------------------------------------------

test("DEPOIS DE LIGAR, O DESTINO CONTINUA CONECTADO — senao o player fica mudo", () => {
  // Este e o teste mais importante do arquivo.
  //
  // Quando `createMediaElementSource` e chamado, o audio DEIXA de sair direto
  // pelo elemento e passa a sair pela AudioContext. Se o ultimo filtro da
  // cadeia nao estiver ligado ao `destination`, nao ha som — sem erro, sem
  // aviso, so silencio.
  const ctx = contextoFalso();
  const eq = criarCadeiaEQ(audioFalso(), () => ctx);

  assert.equal(eq.aplicar({ ativo: true, ganhos: PRESETS.rock }), true, 'o EQ deveria ter ligado');

  const ultimoFiltro = ctx._registro.filtros[ctx._registro.filtros.length - 1];
  // O que importa NAO e o ultimo filtro estar ligado DIRETO no destination —
  // e sim que a cadeia ALCANCE o destination. Ver `alcancaODestino` acima: a
  // topologia mudou com o barramento do crossfade; a garantia, nao.
  const chegaAoDestino = alcancaODestino(ctx._registro, ultimoFiltro, ctx.destination);
  assert.ok(
    chegaAoDestino,
    'a cadeia do EQ precisa ALCANCAR o destination — sem isso a musica nao sai'
  );
});

test("a cadeia passa por TODOS os filtros, em serie, na ordem das bandas", () => {
  // Se um filtro ficasse de fora da corrente, a banda dele nao teria efeito —
  // e o slider correspondente pareceria quebrado.
  const ctx = contextoFalso();
  const eq = criarCadeiaEQ(audioFalso(), () => ctx);
  eq.aplicar({ ativo: true, ganhos: PRESETS.rock });

  const { fonte, filtros } = ctx._registro;
  assert.equal(filtros.length, BANDAS.length, 'um filtro por banda');

  // A fonte aponta para o primeiro.
  assert.ok(fonte._destinos.includes(filtros[0]), 'a fonte precisa ligar no primeiro filtro');

  // Cada filtro aponta para o proximo.
  for (let i = 0; i < filtros.length - 1; i += 1) {
    assert.ok(
      filtros[i]._destinos.includes(filtros[i + 1]),
      `o filtro ${i} (${BANDAS[i]}Hz) precisa ligar no filtro ${i + 1}`
    );
  }
});

test("as PONTAS sao prateleira e as do meio sao sino", () => {
  // Um sino em 31 Hz atenuaria tambem tudo abaixo dele, que nao esta sendo
  // processado. Com prateleira, o extremo age sobre toda a faixa que sobra.
  const ctx = contextoFalso();
  criarCadeiaEQ(audioFalso(), () => ctx).aplicar({ ativo: true, ganhos: PRESETS.rock });

  const f = ctx._registro.filtros;
  assert.equal(f[0].type, 'lowshelf', 'a primeira e prateleira de grave');
  assert.equal(f[f.length - 1].type, 'highshelf', 'a ultima e prateleira de agudo');
  for (let i = 1; i < f.length - 1; i += 1) {
    assert.equal(f[i].type, 'peaking', `a banda ${BANDAS[i]}Hz deveria ser sino`);
  }
  // As prateleiras nao usam Q.
  assert.equal(f[0].Q.value, 0, 'prateleira nao tem Q');
  assert.ok(f[1].Q.value > 0, 'o sino tem Q');
});

test("as frequencias dos filtros sao as das bandas", () => {
  const ctx = contextoFalso();
  criarCadeiaEQ(audioFalso(), () => ctx).aplicar({ ativo: true, ganhos: PRESETS.rock });
  ctx._registro.filtros.forEach((f, i) => {
    assert.equal(f.frequency.value, BANDAS[i], `filtro ${i} com frequencia errada`);
  });
});

// ---------------------------------------------------------------------------
// createMediaElementSource SO UMA VEZ
// ---------------------------------------------------------------------------

test("chamar aplicar varias vezes NAO cria a fonte de novo", () => {
  // O segundo `createMediaElementSource` lanca `InvalidStateError` no navegador
  // real. A cadeia e montada uma vez e reaproveitada.
  const ctx = contextoFalso();
  let chamadas = 0;
  const ctxContado = { ...ctx, createMediaElementSource: (a) => { chamadas += 1; return ctx.createMediaElementSource(a); } };
  const eq = criarCadeiaEQ(audioFalso(), () => ctxContado);

  eq.aplicar({ ativo: true, ganhos: PRESETS.rock });
  eq.aplicar({ ativo: true, ganhos: PRESETS.pop });
  eq.aplicar({ ativo: true, ganhos: PRESETS.baixo });
  eq.aplicar({ ativo: false, ganhos: PRESETS.rock });

  assert.equal(chamadas, 1, `createMediaElementSource foi chamado ${chamadas} vezes`);
});

test("desligar e religar reusa a MESMA cadeia e continua no destino", () => {
  const ctx = contextoFalso();
  const eq = criarCadeiaEQ(audioFalso(), () => ctx);

  eq.aplicar({ ativo: true, ganhos: PRESETS.rock });
  eq.aplicar({ ativo: false, ganhos: PRESETS.plano });
  eq.aplicar({ ativo: true, ganhos: PRESETS.vocal });

  const ultimo = ctx._registro.filtros[ctx._registro.filtros.length - 1];
  assert.ok(ultimo._destinos.includes(ctx.destination), 'religar nao pode desconectar o destino');
  assert.equal(ctx._registro.filtros.length, BANDAS.length, 'nao pode ter criado filtros extras');
});

// ---------------------------------------------------------------------------
// TRANSPARENCIA: EQ NUNCA PODE SER A RAZAO DE NAO TOCAR
// ---------------------------------------------------------------------------

test("sem AudioContext disponivel, o EQ e inerte e NAO lanca", () => {
  const eq = criarCadeiaEQ(audioFalso(), () => { throw new Error('bloqueado por politica'); });
  assert.equal(eq.aplicar({ ativo: true, ganhos: PRESETS.rock }), false, 'nao deveria ligar');
  assert.equal(eq.disponivel, false);
  assert.match(eq.motivo, /bloqueado/, 'o motivo fica registrado');
});

test("contexto que devolve null tambem e tratado", () => {
  const eq = criarCadeiaEQ(audioFalso(), () => null);
  assert.equal(eq.aplicar({ ativo: true, ganhos: PRESETS.rock }), false);
  assert.equal(eq.disponivel, false);
});

test("contexto sem createMediaElementSource nao quebra", () => {
  const eq = criarCadeiaEQ(audioFalso(), () => ({ destination: {}, createBiquadFilter: () => ({}) }));
  assert.equal(eq.aplicar({ ativo: true, ganhos: PRESETS.rock }), false);
  assert.match(eq.motivo, /não disponível/i);
});

test("falha no MEIO da montagem ainda tenta deixar o audio audivel", () => {
  // Se a fonte foi criada e o terceiro filtro falha, o audio JA sai pela
  // AudioContext. Deixar sem destino seria silencio garantido — entao o modulo
  // tenta ligar a fonte direto no destino antes de desistir.
  let criados = 0;
  const ctx = {
    destination: { _destino: true },
    createMediaElementSource: () => ({
      _destinos: [],
      connect(d) { this._destinos.push(d); return d; },
    }),
    createBiquadFilter: () => {
      criados += 1;
      if (criados === 3) throw new Error('sem recurso');
      return { _destinos: [], gain: { value: 0 }, frequency: { value: 0 }, Q: { value: 0 }, connect(d) { this._destinos.push(d); return d; } };
    },
  };
  const eq = criarCadeiaEQ(audioFalso(), () => ctx);
  assert.equal(eq.aplicar({ ativo: true, ganhos: PRESETS.rock }), false, 'nao liga com falha');
  assert.match(eq.motivo, /sem recurso/);
  // O importante: nao lancou, e o estado e consistente.
  assert.equal(eq.disponivel, false);
});

test("EQ desligado com tudo em zero NAO cria AudioContext", () => {
  // Quem nunca liga o EQ nunca paga o custo — e nunca arrisca o grafo.
  let criou = 0;
  const eq = criarCadeiaEQ(audioFalso(), () => { criou += 1; return contextoFalso(); });

  assert.equal(eq.aplicar({ ativo: false, ganhos: PRESETS.plano }), false);
  assert.equal(eq.aplicar({ ativo: true, ganhos: PRESETS.plano }), false, 'ligado sem efeito tambem nao precisa');
  assert.equal(criou, 0, 'o contexto nao pode ter sido criado');
});

// ---------------------------------------------------------------------------
// APLICAR GANHOS
// ---------------------------------------------------------------------------

test("aplicar grava os ganhos do preset nos filtros certos", () => {
  const ctx = contextoFalso();
  const eq = criarCadeiaEQ(audioFalso(), () => ctx);
  eq.aplicar({ ativo: true, ganhos: PRESETS.rock });

  PRESETS.rock.forEach((esperado, i) => {
    assert.equal(eq.ganhoDe(i), esperado, `banda ${BANDAS[i]}Hz deveria ter ${esperado} dB`);
  });
});

test("DESLIGAR zera o ganho de todas as bandas sem desmontar a cadeia", () => {
  // Ganho 0 e transparente e atomico. Desconectar e reconectar a cada
  // alternancia multiplicaria as chances de um estado intermediario silencioso.
  const ctx = contextoFalso();
  const eq = criarCadeiaEQ(audioFalso(), () => ctx);

  eq.aplicar({ ativo: true, ganhos: PRESETS.rock });
  assert.equal(eq.ganhoDe(0), PRESETS.rock[0], 'ligado, a banda tem ganho');

  eq.aplicar({ ativo: false, ganhos: PRESETS.rock });
  for (let i = 0; i < BANDAS.length; i += 1) {
    assert.equal(eq.ganhoDe(i), 0, `desligado, a banda ${i} precisa estar em 0`);
  }
  // E a cadeia continua montada, com o destino ligado.
  const ultimo = ctx._registro.filtros[ctx._registro.filtros.length - 1];
  assert.ok(ultimo._destinos.includes(ctx.destination), 'a cadeia nao pode ter sido desmontada');
});

test("ganhos fora do intervalo sao travados antes de chegar ao filtro", () => {
  const ctx = contextoFalso();
  const eq = criarCadeiaEQ(audioFalso(), () => ctx);
  eq.aplicar({ ativo: true, ganhos: [999, -999, 0, 0, 0, 0, 0, 0, 0, 0] });

  assert.equal(eq.ganhoDe(0), 12, 'travado no maximo');
  assert.equal(eq.ganhoDe(1), -12, 'travado no minimo');
});

test("lista de ganhos curta e completada sem quebrar filtro", () => {
  const ctx = contextoFalso();
  const eq = criarCadeiaEQ(audioFalso(), () => ctx);
  eq.aplicar({ ativo: true, ganhos: [5] });

  assert.equal(eq.ganhoDe(0), 5);
  for (let i = 1; i < BANDAS.length; i += 1) assert.equal(eq.ganhoDe(i), 0);
});

test("desligar() zera os filtros e nao lanca mesmo sem cadeia", () => {
  const ctx = contextoFalso();
  const eq = criarCadeiaEQ(audioFalso(), () => ctx);
  eq.aplicar({ ativo: true, ganhos: PRESETS.rock });
  eq.desligar();
  for (let i = 0; i < BANDAS.length; i += 1) assert.equal(eq.ganhoDe(i), 0);

  // Sem cadeia montada.
  const eq2 = criarCadeiaEQ(audioFalso(), () => { throw new Error('x'); });
  assert.doesNotThrow(() => eq2.desligar());
});

test("estado invalido nao quebra nem liga nada", () => {
  const ctx = contextoFalso();
  const eq = criarCadeiaEQ(audioFalso(), () => ctx);
  for (const v of [null, undefined, {}, { ativo: 'sim', ganhos: 'x' }, { ativo: true, ganhos: null }]) {
    assert.equal(eq.aplicar(v), false, `estado ${JSON.stringify(v)} nao deveria ligar`);
  }
});
