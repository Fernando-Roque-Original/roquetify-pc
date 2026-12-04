/**
 * O VISUALIZADOR — a PREFERENCIA, testada com um `localStorage` de mentira.
 *
 * ===========================================================================
 * O QUE ESTES TESTES PROTEGEM
 * ===========================================================================
 * **A preferencia e o unico lugar onde o usuario decide.** *E ela tem de
 * sobreviver a:*
 *
 *     1. nada salvo ................. o primeiro uso
 *     2. JSON quebrado .............. um `localStorage` corrompido
 *     3. um CAMPO invalido .......... sem apagar os outros
 *     4. `localStorage` que RECUSA .. modo privado, cota cheia
 *     5. um numero fora da faixa .... a sensibilidade
 *
 * ***E a regra que ela implementa, medida no `SettingsPages.qml` deles:***
 *
 *     L132  // with visualizers on, the circular style rounds the cover inside its ring
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CHAVE, padrao, ler, gravar, exigeDiscoRedondo, discoEfetivo, proximo,
  passoDaSensibilidade, ROTULO_DO_ESTILO, ROTULO_DA_FORMA,
  ESTILO_PADRAO, FORMA_PADRAO, SENSIBILIDADE_PADRAO, LIGADO_PADRAO,
} from '../src/visualizador-preferencia.mjs';

/** **Um `localStorage` de mentira** — *e ele pode RECUSAR, como o de verdade.* */
function falso(inicial = null, { recusa = false } = {}) {
  let v = inicial;
  return {
    getItem: () => v,
    setItem: (k, x) => {
      if (recusa) throw new Error('QuotaExceededError');
      assert.equal(k, CHAVE, 'gravou numa chave diferente');
      v = x;
    },
    get valor() { return v; },
  };
}

// ===========================================================================
// 1. O PADRAO
// ===========================================================================

test('o padrao e DESLIGADO, e com os quatro campos da tela deles', () => {
  // *"Show audio visualizers" nasce off, e o `Style` nasce `Circular`.*
  const p = padrao();
  assert.equal(p.ligado, LIGADO_PADRAO);
  assert.equal(p.ligado, false, 'o visualizador nao pode nascer ligado');
  assert.equal(p.estilo, ESTILO_PADRAO);
  assert.equal(p.forma, FORMA_PADRAO);
  assert.equal(p.sensibilidade, SENSIBILIDADE_PADRAO);
  assert.equal(p.sensibilidade, 1.2, 'o padrao e o `120%` do print do operador');
});

test('`padrao()` devolve um objeto NOVO a cada chamada', () => {
  // *Se devolvesse uma constante compartilhada, quem alterasse um campo
  // alteraria o padrao de todo mundo.*
  const a = padrao();
  a.ligado = true;
  a.sensibilidade = 99;
  const b = padrao();
  assert.equal(b.ligado, false, 'o padrao foi contaminado');
  assert.equal(b.sensibilidade, SENSIBILIDADE_PADRAO);
});

// ===========================================================================
// 2. LER — os casos que NAO podem derrubar o app
// ===========================================================================

test('sem nada salvo, devolve o padrao', () => {
  assert.deepEqual(ler(falso(null)), padrao());
});

test('um JSON QUEBRADO devolve o padrao, e nao lanca', () => {
  // **Um `localStorage` corrompido nao pode impedir o app de abrir.**
  assert.deepEqual(ler(falso('{isto nao e json')), padrao());
  assert.deepEqual(ler(falso('')), padrao());
  assert.deepEqual(ler(falso('null')), padrao());
  assert.deepEqual(ler(falso('42')), padrao());
  assert.deepEqual(ler(falso('"uma string"')), padrao());
});

test('um `localStorage` que RECUSA na leitura devolve o padrao, e nao lanca', () => {
  // *Modo privado, politica, cota: o `getItem` pode lancar.*
  const queLanca = { getItem: () => { throw new Error('SecurityError'); } };
  assert.deepEqual(ler(queLanca), padrao());
  // **E sem `localStorage` nenhum tambem.** *O SSR e o teste rodam sem ele.*
  assert.deepEqual(ler(undefined), padrao());
});

test('um CAMPO invalido cai no padrao, e NAO apaga os outros', () => {
  // =======================================================================
  // ESTE E O TESTE QUE JUSTIFICA O DESENHO
  // =======================================================================
  // *Validar o objeto TODO seria mais simples — e apagaria a `sensibilidade`
  // que a pessoa ajustou, por causa de um `forma` estragado.*
  const p = ler(falso(JSON.stringify({
    ligado: true,
    estilo: 'cubos',        // <<< invalido
    forma: 'onda',
    sensibilidade: 1.5,
  })));
  assert.equal(p.ligado, true, 'o `ligado` valido foi perdido');
  assert.equal(p.estilo, ESTILO_PADRAO, 'o `estilo` invalido nao caiu no padrao');
  assert.equal(p.forma, 'onda', 'o `forma` valido foi perdido');
  assert.equal(p.sensibilidade, 1.5, 'o `sensibilidade` valido foi perdido');
});

test('uma sensibilidade fora da faixa e PRESA na leitura', () => {
  // *O `localStorage` e editavel a mao — e o modulo nao confia nele.*
  assert.equal(ler(falso(JSON.stringify({ sensibilidade: 99 }))).sensibilidade, 2);
  assert.equal(ler(falso(JSON.stringify({ sensibilidade: -5 }))).sensibilidade, 0.5);
  assert.equal(ler(falso(JSON.stringify({ sensibilidade: 'abc' }))).sensibilidade, 1);
  // **E a ausencia dela cai no padrao.**
  assert.equal(ler(falso(JSON.stringify({ ligado: true }))).sensibilidade, SENSIBILIDADE_PADRAO);
});

// ===========================================================================
// 3. GRAVAR
// ===========================================================================

test('gravar e ler devolvem o MESMO — a ida e a volta', () => {
  const s = falso();
  const escrito = gravar({ ligado: true, estilo: 'normal', forma: 'onda', sensibilidade: 0.8 }, s);
  const lido = ler(s);
  assert.deepEqual(lido, escrito, 'a ida e a volta nao casam');
  assert.equal(lido.ligado, true);
  assert.equal(lido.estilo, 'normal');
  assert.equal(lido.forma, 'onda');
  assert.equal(lido.sensibilidade, 0.8);
});

test('gravar um valor estranho grava o PADRAO daquele campo, e nao lixo', () => {
  const s = falso();
  const p = gravar({ ligado: 'sim', estilo: 'inexistente', forma: 42, sensibilidade: NaN }, s);
  assert.equal(p.ligado, LIGADO_PADRAO);
  assert.equal(p.estilo, ESTILO_PADRAO);
  assert.equal(p.forma, FORMA_PADRAO);
  assert.equal(p.sensibilidade, SENSIBILIDADE_PADRAO);
  // **E o que foi para o disco e o objeto SANEADO.**
  assert.deepEqual(JSON.parse(s.valor), padrao());
});

test('um `localStorage` que RECUSA na escrita nao lanca, e devolve o saneado', () => {
  // *Cota cheia e o caso comum.* **A preferencia vale nesta sessao, e se perde
  // ao fechar — o que e melhor que um erro na cara do usuario.**
  const p = gravar({ ligado: true }, falso(null, { recusa: true }));
  assert.equal(p.ligado, true, 'a gravacao recusada mudou o valor devolvido');
});

// ===========================================================================
// 4. O `circular` EXIGE UM DISCO — o comentario `L132` deles
// ===========================================================================

test('o estilo `circular` ligado EXIGE um disco redondo', () => {
  // > *"with visualizers on, the circular style rounds the cover inside its ring"*
  assert.equal(exigeDiscoRedondo({ ligado: true, estilo: 'circular' }), true);
  // **E as tres combinacoes que NAO exigem:**
  assert.equal(exigeDiscoRedondo({ ligado: true, estilo: 'normal' }), false);
  assert.equal(exigeDiscoRedondo({ ligado: false, estilo: 'circular' }), false);
  assert.equal(exigeDiscoRedondo({ ligado: false, estilo: 'normal' }), false);
});

test('o disco efetivo: o visualizador VENCE, e devolve o escolhido ao sair', () => {
  // **Ligar o visualizador circular nao pode OBRIGAR o usuario a tambem trocar
  // o disco a mao** — *e ao desligar, o disco dele VOLTA.*
  const ligado = { ligado: true, estilo: 'circular' };
  assert.equal(discoEfetivo(ligado, 'quadrado'), 'redondo');
  assert.equal(discoEfetivo(ligado, 'capa'), 'redondo');
  assert.equal(discoEfetivo(ligado, 'redondo'), 'redondo');

  const desligado = { ligado: false, estilo: 'circular' };
  assert.equal(discoEfetivo(desligado, 'quadrado'), 'quadrado');
  assert.equal(discoEfetivo(desligado, 'capa'), 'capa');

  const normal = { ligado: true, estilo: 'normal' };
  assert.equal(discoEfetivo(normal, 'quadrado'), 'quadrado',
    'o estilo `normal` nao pode forcar o disco');
});

// ===========================================================================
// 5. OS CONTROLES
// ===========================================================================

test('o `proximo` cicla entre dois, e volta ao primeiro', () => {
  assert.equal(proximo(['a', 'b'], 'a'), 'b');
  assert.equal(proximo(['a', 'b'], 'b'), 'a');
  assert.equal(proximo(['a', 'b', 'c'], 'c'), 'a');
  // **E um valor que nao esta na lista vai para o PRIMEIRO** - *e nao para
  // `undefined`, que apagaria o estado.*
  assert.equal(proximo(['a', 'b'], 'z'), 'a');
  assert.equal(proximo(['a', 'b'], undefined), 'a');
});

test('o passo da sensibilidade e de 10%, e fica PRESO na faixa', () => {
  assert.equal(passoDaSensibilidade(1.2, 1), 1.3);
  assert.equal(passoDaSensibilidade(1.2, -1), 1.1);
  // **Nos extremos ele nao escapa.**
  assert.equal(passoDaSensibilidade(2.0, 1), 2.0);
  assert.equal(passoDaSensibilidade(0.5, -1), 0.5);
  // **E o arredondamento e a 2 casas** - *`0.1 + 0.2` em float64 da `0.30000000000000004`.*
  const v = passoDaSensibilidade(1.1, 1);
  assert.equal(v, 1.2, `o passo deu ${v}, e nao 1.2`);
  assert.equal(String(v).length <= 4, true, `o numero ficou longo: ${v}`);
});

// ===========================================================================
// 6. OS ROTULOS
// ===========================================================================

test('os rotulos existem para TODOS os valores das duas listas', () => {
  // **Um rotulo faltando viraria `undefined` no `title` do botao.**
  for (const e of ['normal', 'circular']) {
    assert.equal(typeof ROTULO_DO_ESTILO[e], 'string', `falta o rotulo de ${e}`);
    assert.ok(ROTULO_DO_ESTILO[e].length > 3, `o rotulo de ${e} e curto demais`);
  }
  for (const f of ['barras', 'onda']) {
    assert.equal(typeof ROTULO_DA_FORMA[f], 'string', `falta o rotulo de ${f}`);
  }
  // **E sao congelados** - *ninguem os altera por engano.*
  assert.equal(Object.isFrozen(ROTULO_DO_ESTILO), true);
  assert.equal(Object.isFrozen(ROTULO_DA_FORMA), true);
});
