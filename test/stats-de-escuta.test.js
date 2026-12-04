// language: JavaScript
//
// STATS DE ESCUTA — agregacao sobre dado que JA existe
// ---------------------------------------------------------------------------
// O Nuclear tem "Listening history" e "Listening stats" como DUAS telas. O
// Roquetify grava historico e mostra uma lista linear: o usuario nao consegue
// responder "qual eu mais ouvi?".
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. a agregacao por faixa e por ARTISTA;
// 2. a ORDEM e estavel — empate resolvido por "ultima vez", nao por sorte;
// 3. colaboracao conta para os DOIS artistas;
// 4. o resumo nao inventa numero: nao ha "minutos ouvidos";
// 5. historico gigante e truncado, e o truncamento e DITO;
// 6. entrada invalida nao quebra.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  chaveDaFaixa,
  maisOuvidas,
  artistasMaisOuvidos,
  resumoDoHistorico,
  pesoPorRecencia,
  LIMITE_DE_HISTORICO,
} from '../src/stats-de-escuta.mjs';

function tocou(id, nome, criador, quando, extra = {}) {
  return { id, name: nome, creator: criador, playedAt: quando, ...extra };
}

// =========================================================================
// A CHAVE
// =========================================================================

test('a chave prefere id, cai para videoId, e por fim para texto', () => {
  assert.equal(chaveDaFaixa({ id: 'x' }), 'id:x');
  assert.equal(chaveDaFaixa({ videoId: 'abc' }), 'videoId:abc');
  assert.equal(chaveDaFaixa({ name: 'Song', creator: 'Art' }), 'texto:song::art');
  assert.equal(chaveDaFaixa({}), null, 'sem nada, nao ha chave');
  assert.equal(chaveDaFaixa(null), null);
});

test('gravacoes diferentes da MESMA musica nao se juntam', () => {
  // "Live" e "estudio" sao o que o usuario espera ver separado quando pergunta
  // qual ele mais ouviu.
  const a = chaveDaFaixa({ id: 'live-1', name: 'Song' });
  const b = chaveDaFaixa({ id: 'studio-1', name: 'Song' });
  assert.notEqual(a, b);
});

// =========================================================================
// MAIS OUVIDAS
// =========================================================================

test('maisOuvidas conta e ordena da maior para a menor', () => {
  const h = [
    tocou('a', 'A', 'X', '2026-10-01T10:00:00Z'),
    tocou('b', 'B', 'X', '2026-10-01T11:00:00Z'),
    tocou('a', 'A', 'X', '2026-10-01T12:00:00Z'),
    tocou('a', 'A', 'X', '2026-10-01T13:00:00Z'),
    tocou('b', 'B', 'X', '2026-10-01T14:00:00Z'),
  ];
  const r = maisOuvidas(h);
  assert.deepEqual(r.map((x) => x.exemplo.name), ['A', 'B']);
  assert.equal(r[0].contagem, 3);
  assert.equal(r[1].contagem, 2);
});

test('o EMPATE e resolvido por ultima vez, e nao por sorte', () => {
  // Sem desempate, duas faixas com a mesma contagem trocariam de lugar entre
  // duas renderizacoes e a lista pareceria instavel.
  const h = [
    tocou('a', 'A', 'X', '2026-10-01T10:00:00Z'),
    tocou('b', 'B', 'X', '2026-10-02T10:00:00Z'),
  ];
  const r = maisOuvidas(h);
  assert.equal(r[0].exemplo.name, 'B', 'quem tocou por ultimo fica na frente');

  // E a ordem nao muda entre chamadas.
  const r2 = maisOuvidas(h);
  assert.deepEqual(r.map((x) => x.exemplo.name), r2.map((x) => x.exemplo.name));
});

test('maisOuvidas respeita o limite e nunca devolve negativo', () => {
  const h = Array.from({ length: 30 }, (_, i) => tocou(`t${i}`, `T${i}`, 'X', '2026-10-01T10:00:00Z'));
  assert.equal(maisOuvidas(h, { limite: 5 }).length, 5);
  assert.equal(maisOuvidas(h, { limite: 0 }).length, 0);
  assert.equal(maisOuvidas(h, { limite: -3 }).length, 0);
});

test('item sem identificacao nao entra na contagem', () => {
  const h = [tocou('a', 'A', 'X', '2026-10-01T10:00:00Z'), { playedAt: '2026-10-01T11:00:00Z' }];
  const r = maisOuvidas(h);
  assert.equal(r.length, 1, 'o item sem chave e ignorado, nao vira "sem titulo"');
});

// =========================================================================
// O DESEMPATE POR RECENCIA — e as DUAS formas de `playedAt`
// =========================================================================
//
// DEFEITO MEDIDO em 2026-10-25, e o teste nao o pegava porque so injetava ISO:
//
//   `src/app.js:1220` (`readPlaybackHistory`) entrega `quando.getTime()` — NUMERO
//   `test/stats-de-escuta.test.js:30`  injetava `'2026-10-01T10:00:00Z'` — ISO
//
// O codigo antigo fazia `String(item.playedAt ?? "")` e comparava como STRING.
// Com os dois formatos no mesmo historico — historico gravado antes desta versao
// e continuado depois — a comparacao de texto poe o numero SEMPRE abaixo do ISO
// (porque `'1' < '2'`), e todas as entradas novas ficavam por ultimo.
//
// Os tres testes abaixo falham no codigo antigo e passam no atual.

test('desempate por recencia funciona com playedAt em ISO', () => {
  const h = [
    tocou('a', 'A', 'X', '2026-10-01T10:00:00Z'),
    tocou('b', 'B', 'Y', '2026-10-01T12:00:00Z'),
  ];
  // mesma contagem (1 cada) -> decide quem tocou por ultimo
  assert.deepEqual(maisOuvidas(h, { limite: 2 }).map((x) => x.exemplo.name), ['B', 'A']);
});

test('desempate por recencia funciona com playedAt em NUMERO', () => {
  const base = Date.parse('2026-10-01T10:00:00Z');
  const h = [
    tocou('a', 'A', 'X', base),
    tocou('b', 'B', 'Y', base + 7200000),
  ];
  assert.deepEqual(maisOuvidas(h, { limite: 2 }).map((x) => x.exemplo.name), ['B', 'A']);
});

test('desempate por recencia MISTURANDO ISO e numero — o caso que o defeito escondia', () => {
  const iso = '2026-10-01T10:00:00Z';
  const millis = Date.parse(iso);
  // 'antiga' e' ISO e mais VELHA; 'nova' e' numero e mais NOVA.
  // Comparando como texto, '1...' < '2...' e a nova ia para o fim.
  const maisVelha = Date.parse('2026-09-01T10:00:00Z');
  const maisNova = millis + 86400000;
  const h = [
    tocou('velha', 'Velha', 'X', new Date(maisVelha).toISOString()),
    tocou('nova', 'Nova', 'Y', maisNova),
  ];
  assert.deepEqual(
    maisOuvidas(h, { limite: 2 }).map((x) => x.exemplo.name),
    ['Nova', 'Velha'],
    'a entrada em MILISSEGUNDOS tem de ser reconhecida como a mais recente',
  );
});

test('entrada sem data nao ganha o desempate por acidente', () => {
  const base = Date.parse('2026-10-01T10:00:00Z');
  const h = [
    tocou('sem', 'SemData', 'X', null),
    tocou('com', 'ComData', 'Y', base),
  ];
  assert.deepEqual(
    maisOuvidas(h, { limite: 2 }).map((x) => x.exemplo.name),
    ['ComData', 'SemData'],
    'null vira 0 e vai para o fim, em vez de vencer por comparacao de texto',
  );
});

test('artistasMaisOuvidos usa a mesma regra de recencia misturada', () => {
  const base = Date.parse('2026-10-01T10:00:00Z');
  const h = [
    tocou('t1', 'Faixa 1', 'ArtistaVelho', new Date(base - 86400000).toISOString()),
    tocou('t2', 'Faixa 2', 'ArtistaNovo', base + 86400000),
  ];
  assert.deepEqual(
    artistasMaisOuvidos(h, { limite: 2 }).map((x) => x.nome),
    ['ArtistaNovo', 'ArtistaVelho'],
  );
});

// =========================================================================
// O PESO POR RECENCIA — o decaimento (2026-10-25)
// =========================================================================
//
// Os testes acima provam que o decaimento NAO PARTIU nada. Estes provam que ele
// FAZ alguma coisa — sao a diferenca entre "instalado" e "provado".
//
// A escolha da meia-vida (30 dias) e' DECLARADA, nao medida: nao observei o
// Spotify. O que estes testes fixam e' o comportamento da formula, para que ela
// nao mude por acidente.

test('pesoPorRecencia: a curva e a esperada', () => {
  const agora = Date.parse('2026-10-01T00:00:00Z');
  const DIA = 86400000;
  assert.equal(pesoPorRecencia(agora, agora, 30), 1, 'idade 0 -> 1');
  assert.equal(pesoPorRecencia(agora - 30 * DIA, agora, 30), 0.5, 'uma meia-vida -> 0.5');
  assert.equal(pesoPorRecencia(agora - 60 * DIA, agora, 30), 0.25, 'duas meias-vidas -> 0.25');
  // seis meias-vidas: praticamente nao conta
  assert.ok(pesoPorRecencia(agora - 180 * DIA, agora, 30) < 0.02);
});

test('pesoPorRecencia: sem data nao pesa, e Infinity desliga o decaimento', () => {
  assert.equal(pesoPorRecencia(0, Date.now(), 30), 0, 'sem data -> 0');
  assert.equal(pesoPorRecencia(null, Date.now(), 30), 0);
  assert.equal(pesoPorRecencia(Date.now() - 99999999999, Date.now(), Infinity), 1, 'sem decaimento');
  // data no futuro nao vira peso > 1
  assert.ok(pesoPorRecencia(Date.now() + 99999999, Date.now(), 30) <= 1);
});

test('O DECAIMENTO MUDA A ORDEM: 2 vezes esta semana vence 10 vezes ha 2 anos', () => {
  const agora = Date.parse('2026-10-01T00:00:00Z');
  const DIA = 86400000;
  // O `id` tem de ser o MESMO nas repeticoes: `chaveDaFaixa` agrega por `id`
  // (de proposito — "Live" e "estudio" ficam separados). Com ids diferentes,
  // cada reproducao vira uma FAIXA diferente e o teste mede outra coisa.
  const h = [
    // 10 reproducoes da MESMA faixa, ha ~2 anos
    ...Array.from({ length: 10 }, () => tocou('velha', 'Velha', 'X', agora - 730 * DIA)),
    // 2 reproducoes da MESMA faixa, nos ultimos 3 dias
    tocou('nova', 'Nova', 'Y', agora - 3 * DIA),
    tocou('nova', 'Nova', 'Y', agora - 1 * DIA),
  ];

  // Com decaimento (padrao): a NOVA ganha, apesar de ter 1/5 das reproducoes.
  const comDecaimento = maisOuvidas(h, { limite: 2, agora, meiaVidaDias: 30 })
    .map((x) => x.exemplo.name);
  assert.deepEqual(comDecaimento, ['Nova', 'Velha'],
    'o decaimento tem de por "o que gosto AGORA" na frente do historico antigo');

  // Sem decaimento: a VELHA ganha por contagem pura — o comportamento de antes.
  const semDecaimento = maisOuvidas(h, { limite: 2, agora, meiaVidaDias: Infinity })
    .map((x) => x.exemplo.name);
  assert.deepEqual(semDecaimento, ['Velha', 'Nova'],
    'com meiaVidaDias: Infinity o comportamento antigo continua disponivel');

  // E a contagem PURA continua a ser devolvida, intacta nos dois casos.
  const r = maisOuvidas(h, { limite: 2, agora });
  assert.equal(r.find((x) => x.exemplo.name === 'Velha').contagem, 10);
  assert.equal(r.find((x) => x.exemplo.name === 'Nova').contagem, 2);
});

test('o decaimento vale tambem para os artistas', () => {
  const agora = Date.parse('2026-10-01T00:00:00Z');
  const DIA = 86400000;
  const h = [
    ...Array.from({ length: 8 }, () => tocou('velho', `V`, 'ArtistaAntigo', agora - 400 * DIA)),
    tocou('novo', 'N', 'ArtistaDaSemana', agora - 2 * DIA),
    tocou('novo', 'N', 'ArtistaDaSemana', agora - 1 * DIA),
  ];
  assert.deepEqual(
    artistasMaisOuvidos(h, { limite: 2, agora }).map((x) => x.nome),
    ['ArtistaDaSemana', 'ArtistaAntigo'],
  );
  assert.deepEqual(
    artistasMaisOuvidos(h, { limite: 2, agora, meiaVidaDias: Infinity }).map((x) => x.nome),
    ['ArtistaAntigo', 'ArtistaDaSemana'],
    'sem decaimento, o que tem mais reproducoes ganha',
  );
});

// =========================================================================
// ARTISTAS
// =========================================================================

test('colaboracao conta para os DOIS artistas', () => {
  // E a mesma convencao do ID3 e a mesma correcao que o `creator` recebeu:
  // "Travis Scott, Playboi Carti" nao e um artista so.
  const h = [
    tocou('a', 'Feat', 'Travis Scott', '2026-10-01T10:00:00Z',
      { artistNames: ['Travis Scott', 'Playboi Carti'] }),
  ];
  const r = artistasMaisOuvidos(h);
  assert.deepEqual(r.map((x) => x.nome).sort(), ['Playboi Carti', 'Travis Scott']);
  assert.equal(r[0].contagem, 1);
});

test('artistasMaisOuvidos soma entre faixas diferentes', () => {
  const h = [
    tocou('a', 'Um', 'Anitta', '2026-10-01T10:00:00Z'),
    tocou('b', 'Dois', 'Anitta', '2026-10-01T11:00:00Z'),
    tocou('c', 'Tres', 'Zeca', '2026-10-01T12:00:00Z'),
  ];
  const r = artistasMaisOuvidos(h);
  assert.equal(r[0].nome, 'Anitta');
  assert.equal(r[0].contagem, 2);
  assert.equal(r[1].nome, 'Zeca');
});

test('artista vazio e ignorado em vez de virar uma linha em branco', () => {
  const h = [tocou('a', 'A', '', '2026-10-01T10:00:00Z'), tocou('b', 'B', 'X', '2026-10-01T10:00:00Z')];
  const r = artistasMaisOuvidos(h);
  assert.equal(r.length, 1);
  assert.equal(r[0].nome, 'X');
});

test('o mesmo artista com caixa diferente e a MESMA pessoa', () => {
  const h = [
    tocou('a', 'A', 'Anitta', '2026-10-01T10:00:00Z'),
    tocou('b', 'B', 'ANITTA', '2026-10-01T11:00:00Z'),
  ];
  const r = artistasMaisOuvidos(h);
  assert.equal(r.length, 1, 'ANITTA e anitta sao o mesmo artista');
  assert.equal(r[0].contagem, 2);
});

// =========================================================================
// O RESUMO — e o numero que ele SE RECUSA a inventar
// =========================================================================

test('o resumo conta reproducoes, faixas distintas e o periodo', () => {
  const h = [
    tocou('a', 'A', 'X', '2026-10-01T10:00:00Z'),
    tocou('a', 'A', 'X', '2026-10-01T11:00:00Z'),
    tocou('b', 'B', 'Y', '2026-10-03T09:00:00Z'),
  ];
  const r = resumoDoHistorico(h);
  assert.equal(r.reproducoes, 3);
  assert.equal(r.faixasDistintas, 2);
  assert.equal(r.desde, '2026-10-01T10:00:00Z');
  assert.equal(r.ate, '2026-10-03T09:00:00Z');
});

test('o resumo NAO inventa minutos ouvidos', () => {
  // O historico registra que a faixa TOCOU, nao por quanto tempo. Estimar
  // minutos pela duracao daria "40 horas" para quem pulou 400 musicas no
  // primeiro minuto de cada uma.
  const r = resumoDoHistorico([tocou('a', 'A', 'X', '2026-10-01T10:00:00Z')]);
  const chaves = Object.keys(r);
  for (const proibido of ['minutos', 'segundos', 'tempoOuvido', 'horas']) {
    assert.ok(!chaves.includes(proibido),
      `o resumo nao pode ter "${proibido}" — o dado nao sustenta esse numero`);
  }
});

test('historico vazio devolve zeros, nao null nem excecao', () => {
  const r = resumoDoHistorico([]);
  assert.equal(r.reproducoes, 0);
  assert.equal(r.faixasDistintas, 0);
  assert.equal(r.desde, null);
  assert.equal(r.ate, null);
  assert.equal(r.truncado, false);
});

test('historico GIGANTE e truncado, e o truncamento e DITO', () => {
  const grande = Array.from({ length: LIMITE_DE_HISTORICO + 50 },
    (_, i) => tocou(`t${i}`, `T${i}`, 'X', '2026-10-01T10:00:00Z'));
  const r = resumoDoHistorico(grande);
  assert.equal(r.reproducoes, LIMITE_DE_HISTORICO);
  assert.equal(r.truncado, true,
    'quem le precisa saber que a conta nao cobriu tudo');
});

// =========================================================================
// ENTRADA INVALIDA
// =========================================================================

test('entrada invalida devolve lista vazia, nao excecao', () => {
  for (const entrada of [null, undefined, 'texto', 42, {}]) {
    assert.deepEqual(maisOuvidas(entrada), []);
    assert.deepEqual(artistasMaisOuvidos(entrada), []);
  }
  assert.equal(resumoDoHistorico(null).reproducoes, 0);
});

test('o modulo nao tem rede nem escrita', async () => {
  // Privacidade por CONSTRUCAO, nao por politica: o dado nunca sai do aparelho
  // porque nao ha por onde sair.
  const fonte = await import('node:fs/promises').then((fs) =>
    fs.readFile(new URL('../src/stats-de-escuta.mjs', import.meta.url), 'utf8'));
  for (const proibido of ['fetch(', 'localStorage', 'indexedDB', 'navigator.sendBeacon']) {
    assert.ok(!fonte.includes(proibido),
      `o modulo de stats nao pode usar "${proibido}"`);
  }
});
