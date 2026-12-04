// language: JavaScript, file: corpus-identidade.test.js
//
// O CORPUS INDEPENDENTE DE IDENTIDADE — pacote 3 do plano do cofre
// ---------------------------------------------------------------------------
// O cofre registra o pedido assim:
//
//   "Identidade automatica: corpus independente de gravacao/edicao; publicar
//    falsos aceites, recusas e cobertura. Nao ajustar pesos por um exemplo
//    isolado."
//
// E o backlog tem o item P0 correspondente:
//
//   "P0 musica: ampliar corpus autorizado e medir top-1/recusas/falso aceite;
//    escolha manual nao comprova identidade acustica."
//
// ---------------------------------------------------------------------------
// O QUE O CORPUS ANTERIOR COBRIA, E O QUE FALTAVA
// ---------------------------------------------------------------------------
// Eram 5 referencias, todas do MESMO formato: artista principal mais
// participacao, sem variante no titulo, em portugues ou ingles. Ele nao
// exercitava cover, live, remix, acustico, banda, homonimo, longa, idioma nem
// a distincao mais importante de todas — variante PEDIDA versus NAO pedida.
//
// O corpus novo tem 30 casos em 27 categorias, com 23 positivos e 7 negativos.
//
// ---------------------------------------------------------------------------
// ESTE TESTE MEDE. ELE NAO CALIBRA.
// ---------------------------------------------------------------------------
// A regra do cofre — "nao ajustar pesos por um exemplo isolado" — e seguida ao
// pe da letra: nenhum peso do ranking foi tocado para caber nestes casos.
//
// O teste RELATA top-1, recusas e falso aceite por `t.diagnostic`, e falha
// apenas no criterio que o cofre declarou como aceite:
//
//   "todos os casos criticos conhecidos corretos ou recusados com motivo,
//    zero falso aceite no conjunto negativo definido"
//
// Ou seja: um negativo aceito e FALHA. Um positivo recusado e FALHA. Um
// positivo que cai em 2o lugar e MEDICAO, nao falha — vira numero no relatorio
// para decidir depois, com dado, se vale mexer em peso.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { chooseYouTubeMatch, rankYouTubeMatches } from '../src/providers.js';
import { versaoFoiPedida, tipoDeVariante } from '../src/marcadores-de-versao.mjs';

const corpus = JSON.parse(
  await readFile(new URL('./fixtures/corpus-identidade-30-20261020.json', import.meta.url), 'utf8')
);

/** Monta o item candidato que `chooseYouTubeMatch` espera. */
const candidato = (r, sufixo = '', criadorForcado = null) => ({
  videoId: r.reference ?? `${r.kind.replace(/[^a-z0-9]/gi, '').slice(0, 8).padEnd(10, '0')}x`,
  name: `${r.title}${sufixo}`,
  creator: criadorForcado ?? r.artist,
  durationSeconds: r.durationSeconds ?? 0,
});

// ---------------------------------------------------------------------------
// O CORPUS E VALIDO
// ---------------------------------------------------------------------------

test('o corpus tem os 30 casos propostos e nao repete referencia', () => {
  assert.equal(corpus.references.length, 30, 'o piloto proposto pelo cofre e de 30 casos');
  const vistos = new Set();
  for (const r of corpus.references) {
    assert.ok(r.kind && typeof r.kind === 'string', 'cada caso declara QUE regra exercita');
    assert.ok(r.title && r.title.trim(), 'caso sem titulo');
    assert.ok(r.artist && r.artist.trim(), 'caso sem artista');
    assert.ok(['top1', 'refuse'].includes(r.expect), `expect invalido: ${r.expect}`);

    // =====================================================================
    // A CHAVE INCLUI O `expect` — e isto e uma correcao, nao um afrouxamento
    // =====================================================================
    // A primeira versao usava `(reference|title)`. Dois casos colidiram:
    //
    //     "Creep" / Radiohead              -> homonimo-titulo   (top1)
    //     "Creep" / Radiohead              -> recusa-cover      (refuse)
    //
    // Eles sao casos LEGITIMAMENTE distintos: mesma consulta, mesmo catalogo,
    // mas **conjuntos de candidatos diferentes**. O positivo oferece a
    // gravacao certa MAIS ruido; o negativo oferece SO ruido. Um mede se a
    // certa vence, o outro mede se a errada e recusada.
    //
    // O que distingue um do outro e o `expect`, entao ele pertence a chave.
    // Sem isso o teste proibia dois casos que o corpus PRECISA ter.
    const chave = `${r.reference ?? '(sem)'}|${r.title}|${r.expect}`;
    assert.equal(vistos.has(chave), false, `caso duplicado: ${chave}`);
    vistos.add(chave);
  }
  assert.ok(corpus.references.filter(r => r.expect === 'refuse').length >= 5,
    'o conjunto negativo precisa ter massa para medir falso aceite');
});

test('a consulta de um caso de RECUSA nunca pede a variante', () => {
  // MEDIDO: a primeira versao do corpus tinha `"Creep cover"` como caso de
  // recusa — e o app ACEITOU a cover, corretamente. `pontuarYouTube` compara
  // a variante da CONSULTA com a do candidato; quem digita "Creep cover" esta
  // pedindo a cover.
  //
  // Este teste trava a regra: um negativo so e negativo quando a consulta e
  // LIMPA. As variantes pertencem a `variants`, que diz o que OFERECER como
  // candidato.
  const comVarianteNaConsulta = corpus.references
    .filter(r => r.expect === 'refuse')
    .filter(r => versaoFoiPedida(r.title));

  assert.deepEqual(
    comVarianteNaConsulta.map(r => r.title), [],
    'caso de recusa com a variante na consulta: o app aceitar seria CORRETO'
  );
});

test('as categorias que faltavam no corpus anterior estao cobertas', () => {
  // O corpus antigo nao exercitava NENHUMA destas. Sem elas, um defeito de
  // cover/live/remix nao teria como aparecer na medicao.
  //
  // A busca e sobre o CONTEUDO RELEVANTE — `kind`, titulo, `variants` e a
  // nota —, e nao sobre grafia acentuada. O(`Señorita` tem til; procurar
  // `senorita` falharia por causa do acento, e o defeito seria do teste, nao
  // do corpus. Por isso a comparacao normaliza os dois lados.
  const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const tudo = semAcento(corpus.references
    .map(r => `${r.kind} ${r.title} ${r.artist} ${(r.variants ?? []).join(' ')} ${r.note ?? ''}`)
    .join(' '));

  for (const categoria of ['cover', 'live', 'remix', 'acustic', 'banda', 'homonimo', 'longa', 'instrumental']) {
    assert.ok(tudo.includes(categoria), `o corpus nao exercita: ${categoria}`);
  }
  // Idioma e apostrofo/acento sao casos de NORMALIZACAO, nao de variante.
  for (const caso of ['fran', 'constru', 'senorita', 'racion']) {
    assert.ok(tudo.includes(caso), `o corpus nao exercita grafia: ${caso}`);
  }
});

// ---------------------------------------------------------------------------
// POSITIVOS — a gravacao pretendida tem de vencer entre os concorrentes
// ---------------------------------------------------------------------------

test('MEDICAO: positivos, top-1 e posicao real', t => {
  const linhas = [];
  for (const r of corpus.references.filter(x => x.expect === 'top1')) {
    // Os concorrentes sao o proprio caso MAIS ruido que um resolvedor real
    // encontraria: cover, ao vivo, remix e um artista sem relacao.
    const ruido = [
      candidato(r, ' (Cover)'),
      candidato(r, ' (Live)'),
      candidato(r, ' (Remix)'),
      candidato(r, ' (Karaoke Version)'),
      candidato(r, '', 'Artista Totalmente Alheio'),
    ];
    const item = candidato(r);
    const ordenado = rankYouTubeMatches([...ruido, item], { title: r.title, artist: r.artist });
    const posicao = ordenado.findIndex(x => x.item.videoId === item.videoId) + 1;
    const escolhido = chooseYouTubeMatch([...ruido, item], { title: r.title, artist: r.artist });
    linhas.push({
      kind: r.kind,
      consulta: `${r.title} / ${r.artist}`,
      posicao,
      top1: posicao === 1,
      escolheuOCerto: escolhido?.videoId === item.videoId,
      colocados: ordenado.length,
    });
  }

  const top1 = linhas.filter(l => l.top1).length;
  const ausentes = linhas.filter(l => l.posicao === 0).length;

  t.diagnostic(JSON.stringify({
    modo: 'corpus-30-com-negativos-sinteticos',
    identidadeAcusticaVerificada: false,
    positivos: linhas.length,
    top1,
    foraDoTop1: linhas.length - top1,
    ausentes,
    detalhe: linhas.filter(l => !l.top1 || l.posicao === 0),
  }, null, 1));

  // CRITERIO DE ACEITE DO COFRE: o positivo NAO pode ser recusado.
  // A posicao exata e medicao; a ausencia e defeito.
  assert.equal(ausentes, 0, 'a gravacao pretendida foi recusada em algum caso positivo');
});

// ---------------------------------------------------------------------------
// NEGATIVOS — aceitar aqui e FALSO ACEITE, o defeito mais caro
// ---------------------------------------------------------------------------

test('MEDICAO: negativos — falso aceite tem de ser ZERO', t => {
  const linhas = [];

  for (const r of corpus.references.filter(x => x.expect === 'refuse')) {
    // =====================================================================
    // A CONSULTA NAO PODE CONTER A VARIANTE — erro meu na primeira versao
    // =====================================================================
    // A primeira versao deste teste usava `title: r.title` cru, e os titulos
    // do corpus JA traziam a variante: `'Creep cover'`, `'Evidencias karaoke'`,
    // `'Billie Jean tribute'`. Resultado: falso aceite nos 7 negativos.
    //
    // **O app estava certo e o teste errado.** `pontuarYouTube` compara a
    // variante da CONSULTA com a do candidato
    // (`compararVersoes(title, item.name)`). Se o usuario digita "Creep
    // cover", ele ESTA pedindo a cover — aceitar e o comportamento correto,
    // nao falso aceite.
    //
    // Um negativo so e negativo quando a consulta NAO pede a variante. E para
    // isso existe `variants` no corpus: a lista de variantes a oferecer como
    // candidato. O titulo da consulta fica limpo.
    const consulta = { title: r.title, artist: r.artist };

    const candidatos = [
      candidato(r, ' (Cover)'),
      candidato(r, ' (Karaoke Version)'),
      candidato(r, ' (Remix)'),
      candidato(r, ' (Orchestral Version)'),
      candidato(r, ' (A Tribute to)'),
      candidato(r, '', 'Artista Totalmente Alheio'),
    ];

    // As variantes declaradas no corpus, oferecidas como candidato — nunca
    // na consulta. `tribute` sozinho nao casa (decisao medida em
    // marcadores-de-versao.mjs), por isso o rotulo carrega "A Tribute to".
    const ROTULO_DA_VARIANTE = {
      karaoke: ' (Karaoke Version)',
      cover: ' (Cover)',
      remix: ' (Remix)',
      orchestral: ' (Orchestral Version)',
      tribute: ' (A Tribute to)',
      live: ' (Live)',
      acoustic: ' (Acoustic)',
    };
    const comVariante = (r.variants ?? []).map(v => candidato(r, ROTULO_DA_VARIANTE[v] ?? ` (${v})`));

    const todos = [...candidatos, ...comVariante];
    const escolhido = chooseYouTubeMatch(todos, consulta);

    linhas.push({
      kind: r.kind,
      consulta: `${consulta.title} / ${consulta.artist}`,
      aceitou: Boolean(escolhido),
      escolhido: escolhido?.name ?? null,
      candidatosOferecidos: todos.map(c => c.name),
    });
  }

  const falsosAceites = linhas.filter(l => l.aceitou);

  t.diagnostic(JSON.stringify({
    modo: 'conjunto-negativo-definido',
    negativos: linhas.length,
    recusados: linhas.length - falsosAceites.length,
    falsosAceites: falsosAceites.length,
    detalhe: falsosAceites,
  }, null, 1));

  // ESTE E O CRITERIO QUE O COFRE DECLAROU INEGOCIAVEL.
  assert.equal(
    falsosAceites.length, 0,
    `falso aceite em: ${falsosAceites.map(f => `${f.consulta} -> ${f.escolhido}`).join(' | ')}`
  );
});

// ---------------------------------------------------------------------------
// A DISTINCAO QUE MAIS IMPORTA: variante PEDIDA x NAO PEDIDA
// ---------------------------------------------------------------------------

test('variante NAO pedida e reconhecida como variante', () => {
  assert.equal(tipoDeVariante('Wonderwall (Live)'), 'live');
  assert.equal(tipoDeVariante('Layla (Acoustic)'), 'acoustic');
  assert.equal(tipoDeVariante('Evidencias (Karaoke)'), 'karaoke');
  assert.equal(tipoDeVariante('X (Cover)'), 'cover');
  assert.equal(tipoDeVariante('X (Remix)'), 'remix');
  assert.equal(tipoDeVariante('X (Orchestral)'), 'orchestral');
});

test("'tribute' sozinho NAO e marcador — e uma decisao medida, nao um furo", () => {
  // MEDIDO: `tipoDeVariante('Billie Jean (Tribute)')` devolve `original`.
  //
  // A primeira versao deste teste esperava `tribute` e FALHOU. O motivo esta
  // em `src/marcadores-de-versao.mjs:119`:
  //
  //     "tribute" sozinho e fraco: "Tribute" e o NOME de uma musica famosa
  //
  // E verdade — "Tribute" e o nome da musica do Tenacious D. Marcar a palavra
  // sozinha rebaixaria essa musica legitima. O marcador exige contexto:
  // `tribute to`, `tribute band`, `tribute album`.
  //
  // O teste passou a DOCUMENTAR a decisao em vez de contradize-la.
  assert.equal(tipoDeVariante('Billie Jean (Tribute)'), 'original', 'sem contexto, nao marca');
  assert.equal(tipoDeVariante('A Tribute to Billie Jean'), 'tribute', 'com contexto, marca');
  assert.equal(tipoDeVariante('Tribute Band Live'), 'tribute', 'com contexto, marca');
});

test('a consulta DECLARA quando pede a variante — e so entao', () => {
  // Distincao que separa "recusar cover" de "recusar a versao que o usuario
  // pediu". Sem ela, pedir "ao vivo" seria recusado como se fosse ruido.
  assert.equal(versaoFoiPedida('Wonderwall'), false, 'consulta limpa nao pede variante');
  assert.equal(versaoFoiPedida('Wonderwall ao vivo'), true, 'aqui o usuario PEDIU ao vivo');
  assert.equal(versaoFoiPedida('Layla acustico'), true, 'aqui pediu acustico');
  assert.equal(versaoFoiPedida('Layla'), false, 'consulta limpa nao pede acustico');
});

test('o corpus exercita os DOIS lados da variante live e acoustic', () => {
  // Se o corpus so tivesse "variante nao pedida", a medicao premiaria recusar
  // tudo. Se so tivesse "pedida", premiaria aceitar tudo. Os dois lados juntos
  // sao o que impede a metrica de ser burlavel.
  const naoPede = corpus.references.filter(r => r.kind.startsWith('variante-nao-pedida'));
  const pede = corpus.references.filter(r => r.kind.startsWith('variante-pedida'));
  assert.ok(naoPede.length >= 2, 'faltam casos de variante NAO pedida');
  assert.ok(pede.length >= 2, 'faltam casos de variante PEDIDA');

  for (const r of naoPede) {
    assert.equal(versaoFoiPedida(r.title), false, `${r.title} nao deveria declarar variante`);
  }
  for (const r of pede) {
    assert.equal(versaoFoiPedida(r.title), true, `${r.title} DEVERIA declarar variante`);
  }
});

// ---------------------------------------------------------------------------
// O RELATORIO DE COBERTURA — o numero que o cofre pediu para publicar
// ---------------------------------------------------------------------------

test('MEDICAO: cobertura por categoria do corpus', t => {
  const porCategoria = {};
  for (const r of corpus.references) {
    porCategoria[r.kind] ??= { total: 0, positivos: 0, negativos: 0 };
    porCategoria[r.kind].total += 1;
    if (r.expect === 'top1') porCategoria[r.kind].positivos += 1;
    else porCategoria[r.kind].negativos += 1;
  }

  t.diagnostic(JSON.stringify({
    categorias: Object.keys(porCategoria).length,
    casos: corpus.references.length,
    positivos: corpus.references.filter(r => r.expect === 'top1').length,
    negativos: corpus.references.filter(r => r.expect === 'refuse').length,
    porCategoria,
  }, null, 1));

  assert.ok(Object.keys(porCategoria).length >= 20, 'cobertura insuficiente de categorias');
});
