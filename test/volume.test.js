// Os testes do volume — a camada que torna a migracao para Web Audio segura.
//
// ===========================================================================
// O QUE ESTES TESTES PROTEGEM
// ===========================================================================
// O defeito que eles existem para impedir e SILENCIOSO: quando o Web Audio
// assumir a saida, `audio.volume` deixa de ter efeito. O usuario arrasta o
// slider, o valor e salvo, o slider se move — e o som nao muda. Sem erro.
//
// Estes testes travam:
//   1. a curva esteja certa (o slider nao pode parecer "morto");
//   2. zero seja SILENCIO, nao "quase";
//   3. o dono aplique em TODOS os destinos, e um destino que falhe nao derrube
//      os outros;
//   4. entrada corrompida nao vire NaN.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FAIXA_DB, VOLUME_PADRAO,
  ganhoDoSlider, sliderDoGanho, normalizarVolume, criarDonoDeVolume,
} from '../src/volume.mjs';

const perto = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

// ---------------------------------------------------------------------------
// A curva perceptual
// ---------------------------------------------------------------------------
test('ganhoDoSlider: 0 e SILENCIO exato, nao "quase silencio"', () => {
  // MOTIVO: `10^(-60/20)` = 0,001 — 60 dB de atenuacao ainda e audivel em fone
  // com o volume do sistema alto. Se o slider no zero nao silenciasse de
  // verdade, o usuario nao teria como mutar o app.
  assert.equal(ganhoDoSlider(0), 0, 'zero tem de ser zero exato');
  assert.equal(ganhoDoSlider(-1), 0, 'negativo tambem');
});

test('ganhoDoSlider: 1 e ganho cheio, sem atenuacao', () => {
  assert.equal(ganhoDoSlider(1), 1, 'o maximo nao pode atenuar nada');
  assert.equal(ganhoDoSlider(2), 1, 'acima de 1 nao amplifica — saturar seria distorcao');
});

test('ganhoDoSlider segue a formula de 60 dB do librespot', () => {
  // `dB = -60 * (1 - x)` e `ganho = 10^(dB/20)`.
  // No meio do curso: dB = -30, ganho = 10^(-1.5) = 0.0316...
  assert.ok(perto(ganhoDoSlider(0.5), Math.pow(10, -1.5), 1e-12), 'meio do curso = -30 dB');
  // A prova de que a curva NAO e linear: um slider linear daria 0,5 aqui.
  assert.ok(ganhoDoSlider(0.5) < 0.05,
    'no meio do curso o ganho e ~3% — e isso que faz o slider parecer util no comeco');
});

test('a curva e monotonica: mais slider nunca da menos ganho', () => {
  // Uma curva nao-monotonica faria o volume CAIR ao arrastar para a direita.
  let anterior = -1;
  for (let i = 0; i <= 100; i += 1) {
    const g = ganhoDoSlider(i / 100);
    assert.ok(g >= anterior, `ganho caiu em x=${i / 100}: ${g} < ${anterior}`);
    anterior = g;
  }
});

test('sliderDoGanho desfaz ganhoDoSlider', () => {
  // Se a volta nao fechar, a interface mostraria uma posicao e o audio usaria
  // outra — e o slider "escorregaria" sozinho.
  for (const x of [0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
    assert.ok(perto(sliderDoGanho(ganhoDoSlider(x)), x, 1e-9), `x=${x} nao fechou`);
  }
});

test('sliderDoGanho devolve 0 para ganho zero ou invalido', () => {
  assert.equal(sliderDoGanho(0), 0);
  assert.equal(sliderDoGanho(-1), 0);
  assert.equal(sliderDoGanho(NaN), 0);
  assert.equal(sliderDoGanho(undefined), 0);
});

// ---------------------------------------------------------------------------
// A sanitizacao — contra o localStorage corrompido
// ---------------------------------------------------------------------------
test('normalizarVolume protege contra entrada corrompida', () => {
  // MOTIVO MEDIDO: `app.js:2966` le do localStorage. Um valor corrompido
  // viraria NaN, e `audio.volume = NaN` lanca ou silencia.
  assert.equal(normalizarVolume('abc'), VOLUME_PADRAO, 'texto vira o padrao');
  assert.equal(normalizarVolume(NaN), VOLUME_PADRAO);
  assert.equal(normalizarVolume(undefined), VOLUME_PADRAO);
  assert.equal(normalizarVolume(null), VOLUME_PADRAO);
  assert.equal(normalizarVolume(''), VOLUME_PADRAO);
  assert.equal(normalizarVolume({}), VOLUME_PADRAO, 'objeto vira o padrao');
});

test('normalizarVolume limita ao intervalo 0..1', () => {
  assert.equal(normalizarVolume(2), 1, 'acima de 1 satura em 1');
  assert.equal(normalizarVolume(-1), 0, 'abaixo de 0 satura em 0');
  assert.equal(normalizarVolume(0.42), 0.42, 'dentro da faixa, passa intacto');
  assert.equal(normalizarVolume('0.42'), 0.42, 'string numerica e aceita');
});

// ---------------------------------------------------------------------------
// O dono de volume
// ---------------------------------------------------------------------------
test('o dono aplica o valor inicial em todo destino que se registra', () => {
  const dono = criarDonoDeVolume({ iniciais: 0.5 });
  const visto = [];
  dono.registrar((valor, ganho) => visto.push({ valor, ganho }));

  assert.equal(visto.length, 1, 'registrar aplica uma vez, na hora');
  assert.equal(visto[0].valor, 0.5);
  assert.ok(perto(visto[0].ganho, ganhoDoSlider(0.5)), 'e passa o ganho ja convertido');
});

test('mudar o volume alcanca TODOS os destinos', () => {
  // E o ponto da migracao: durante a transicao, o `<audio>` E o GainNode
  // precisam receber. Se um so recebesse, um dos caminhos ficaria no volume
  // antigo — e qual deles esta soando depende do momento.
  const dono = criarDonoDeVolume({ iniciais: 0.2 });
  const a = [];
  const b = [];
  dono.registrar((v) => a.push(v));
  dono.registrar((v) => b.push(v));

  dono.definir(0.9);

  assert.deepEqual(a, [0.2, 0.9], 'o primeiro destino recebeu as duas mudancas');
  assert.deepEqual(b, [0.2, 0.9], 'o segundo tambem');
});

test('um destino que LANCA nao impede os outros de receber', () => {
  // O sintoma de falhar aqui e SILENCIO. Um destino problematico (um GainNode
  // de um contexto fechado, por exemplo) nao pode derrubar a cadeia inteira.
  const dono = criarDonoDeVolume({ iniciais: 0.3 });
  const recebeu = [];

  dono.registrar(() => { throw new Error('destino quebrado'); });
  dono.registrar((v) => recebeu.push(v));

  assert.doesNotThrow(() => dono.definir(0.7), 'definir nunca pode lancar');
  assert.deepEqual(recebeu, [0.3, 0.7], 'o destino saudavel recebeu tudo');
});

test('registrar devolve uma funcao que remove o destino', () => {
  const dono = criarDonoDeVolume({ iniciais: 0.5 });
  const visto = [];
  const remover = dono.registrar((v) => visto.push(v));

  dono.definir(0.6);
  assert.equal(visto.length, 2, 'recebeu as duas');

  remover();
  dono.definir(0.7);
  assert.equal(visto.length, 2, 'depois de remover, nao recebe mais');
  assert.equal(dono.destinos, 0, 'e a contagem caiu');
});

test('registrar com algo que nao e funcao nao quebra nem polui', () => {
  const dono = criarDonoDeVolume();
  assert.doesNotThrow(() => dono.registrar(null));
  assert.doesNotThrow(() => dono.registrar('nao sou funcao'));
  assert.doesNotThrow(() => dono.registrar(undefined));
  assert.equal(dono.destinos, 0, 'nada foi registrado');
});

test('definir o MESMO valor nao reaplica', () => {
  // Cada aplicacao escreve num GainNode. Reaplicar sem necessidade e custo e
  // risco de clique — e o crossfade escreve ali com frequencia.
  const dono = criarDonoDeVolume({ iniciais: 0.5 });
  const visto = [];
  dono.registrar((v) => visto.push(v));
  visto.length = 0;

  dono.definir(0.5);
  assert.equal(visto.length, 0, 'valor igual nao gerou escrita');

  dono.definir(0.6);
  assert.equal(visto.length, 1, 'valor diferente gera');

  dono.definir(0.6);
  assert.equal(visto.length, 1, 'e repetir o novo tambem nao gera');
});

test('ajustar soma o passo e respeita os limites', () => {
  const dono = criarDonoDeVolume({ iniciais: 0.5 });
  assert.equal(dono.ajustar(0.05), 0.55, 'sobe');
  assert.equal(dono.ajustar(-0.05), 0.5, 'desce');
  assert.equal(dono.ajustar(-1), 0, 'nao passa de zero');
  assert.equal(dono.ajustar(5), 1, 'nao passa de um');
});

test('ajustar com valor invalido nao muda nada', () => {
  const dono = criarDonoDeVolume({ iniciais: 0.5 });
  assert.equal(dono.ajustar(NaN), 0.5);
  assert.equal(dono.ajustar(undefined), 0.5);
  assert.equal(dono.ajustar('abc'), 0.5);
});

test('definir com valor corrompido mantem o valor atual, nao vira NaN', () => {
  // Aqui a escolha e diferente de `normalizarVolume`: um valor corrompido no
  // MEIO DA EXECUCAO nao deve voltar para o padrao — deve ser ignorado. Trocar
  // o volume do usuario por 0,8 porque um calculo deu NaN seria pior.
  const dono = criarDonoDeVolume({ iniciais: 0.42 });
  assert.equal(dono.definir(NaN), 0.42, 'NaN nao muda o volume');
  assert.ok(Number.isFinite(dono.ganho), 'e o ganho continua finito');
});

// ---------------------------------------------------------------------------
// silenciar / restaurar — o que o crossfade vai usar
// ---------------------------------------------------------------------------
test('silenciar leva o ganho a zero sem perder o valor', () => {
  const dono = criarDonoDeVolume({ iniciais: 0.8 });
  const ganhos = [];
  dono.registrar((v, g) => ganhos.push(g));
  ganhos.length = 0;

  dono.silenciar();

  assert.deepEqual(ganhos, [0], 'o ganho foi a zero');
  assert.equal(dono.valor, 0.8, 'mas o valor do usuario continua guardado');
});

test('restaurar devolve o ganho do valor guardado', () => {
  const dono = criarDonoDeVolume({ iniciais: 0.8 });
  const ganhos = [];
  dono.registrar((v, g) => ganhos.push(g));
  ganhos.length = 0;

  dono.silenciar();
  dono.restaurar();

  assert.equal(ganhos.length, 2, 'duas escritas: zero e volta');
  assert.equal(ganhos[0], 0);
  assert.ok(perto(ganhos[1], ganhoDoSlider(0.8)), 'voltou ao ganho do valor guardado');
});

test('o ganho reportado acompanha o valor', () => {
  const dono = criarDonoDeVolume({ iniciais: 1 });
  assert.equal(dono.ganho, 1, 'no maximo, ganho 1');
  dono.definir(0);
  assert.equal(dono.ganho, 0, 'no zero, ganho 0 exato');
});

test('aoMudar avisa a interface, e um aviso que falha nao derruba o volume', () => {
  const eventos = [];
  const dono = criarDonoDeVolume({
    iniciais: 0.5,
    aoMudar: (v, g) => { events: eventos.push({ v, g }); throw new Error('a interface quebrou'); },
  });

  assert.doesNotThrow(() => dono.definir(0.9), 'o aviso nao pode propagar o erro');
  assert.equal(eventos.length, 1, 'e o aviso foi dado antes de falhar');
  assert.equal(dono.valor, 0.9, 'o volume foi aplicado de qualquer forma');
});
