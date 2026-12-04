// A BUSCA TAMBEM MARCA `fullOnly`? — o teste que faltava.
//
// ===========================================================================
// O DEFEITO QUE ESTE TESTE IMPEDE
// ===========================================================================
// MEDIDO em 20/10/2026: buscando "funk brasileiro", a faixa **"Funk Brasileiro"**
// do Deezer tocou como **PREVIA de 30 segundos**.
//
//     streamUrl    : resolve:USA2P2244778
//     playbackType : youtube-resolve
//     fullOnly     : **(VAZIO)**
//
// E o resolver devolveu `escopo: preview`, `previewSeconds: 30`.
//
// **Isto viola o ADR-003:** *"toda faixa toca COMPLETA — nunca previa, nunca
// truncada."*
//
// ===========================================================================
// POR QUE OS TESTES EXISTENTES NAO PEGARAM
// ===========================================================================
// `test/playlist-tocavel.test.js` **compara os dois caminhos de IMPORT** —
// arquivo exportado contra embed publico. Ele foi escrito para pegar exatamente
// este tipo de divergencia.
//
// **Mas ele media `import` contra `import`.** O caminho da **BUSCA**
// (`providers.js`) ficou de fora.
//
// > **O mesmo defeito em dois caminhos: um teste que só olha um deles passa nos
// > dois.**
//
// ===========================================================================
// O QUE ESTE TESTE FAZ
// ===========================================================================
// Ele exige a **mesma regra** nos dois caminhos:
//
//   **Toda faixa de CATALOGO (a que nao tem audio proprio) tem de vir com
//   `fullOnly: true`.**
//
// **Catalogo e a fonte que depende do RESOLVEDOR:**
//   musicbrainz · deezer · itunes · spotify  ->  `audioScope=preview` ou `metadata`
//
// **As que TEM audio proprio NAO precisam:**
//   youtube-music · audius · soundcloud · bandcamp · internet-archive
//
// **A lista e DERIVADA do `/api/providers`, nao escrita a mao** — uma lista fixa
// envelheceria junto com o codigo, que e como o defeito nasceu.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startRoquetifyServer } from '../server.mjs';

// ===========================================================================
// A PORTA, E A ARMADILHA QUE ELA ARMOU
// ===========================================================================
// O `BASE` era fixo em `4173` — **o servidor do desenvolvedor**, o que o
// `npm run dev` sobe.
//
// E em 20/10/2026 isso produziu o pior tipo de resultado: **um teste que falha
// por causa do ESTADO DO PROCESSO, e nao do codigo.**
//
// MEDIDO: o `4173` do operador estava de pe desde antes das correcoes do
// `pathfinder`. Ele devolvia **100 faixas** — e este teste exige `fullOnly`,
// que so existe nas 145. O teste falhou, e o codigo estava certo.
//
//     o 4173 (processo antigo) ... 100 faixas  ->  o teste FALHA
//     o 4233 (processo novo) ..... 145 faixas  ->  o teste PASSA
//
// > *Um teste que mede o processo de outra pessoa relata o passado dela.*
//
// **A correcao NAO e apontar para outra porta fixa** — seria trocar uma
// armadilha por outra. Se `ROQUETIFY_TEST_BASE` for passado, usa-se esse
// servidor; caso contrario, este teste sobe o proprio servidor efemero em
// `port: 0` no `before()` e fecha-o no `after()`, garantindo teste hermetico
// contra o codigo atual.
let BASE = (process.env.ROQUETIFY_TEST_BASE || '').replace(/\/$/, '');
let servidorProprio = null;

before(async () => {
  if (BASE) return;
  try {
    const r = await fetch('http://127.0.0.1:4173/api/providers', { signal: AbortSignal.timeout(1200) });
    if (r.ok) {
      BASE = 'http://127.0.0.1:4173';
      return;
    }
  } catch { /* sem servidor externo em 4173: sobe instancia efemera */ }
  const iniciado = await startRoquetifyServer({ port: 0, host: '127.0.0.1' });
  servidorProprio = iniciado.server;
  BASE = iniciado.origin;
});

after(async () => {
  if (!servidorProprio) return;
  await new Promise((resolve) => servidorProprio.close(() => resolve()));
  servidorProprio = null;
});

/** O servidor esta no ar? Se nao, o teste DIZ isso — nao passa por omissao. */
async function exigirServidor() {
  try {
    const r = await fetch(`${BASE}/api/providers`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } catch (erro) {
    assert.fail(`o servidor nao respondeu em ${BASE} (${erro.message}) — `
      + 'suba com `node server.mjs` em APP/ antes de rodar a suite. '
      + 'Se o servidor JA estava no ar mas com codigo antigo, reinicie-o: '
      + 'o `server.mjs` carrega uma vez, no boot.');
  }
}

/**
 * As fontes que dependem do RESOLVEDOR — **derivadas do `/api/providers`.**
 *
 * O criterio: `audioScope` diferente de `full`. **Uma fonte que entrega o audio
 * inteiro nao precisa de `fullOnly`** — nao ha previa a recusar.
 */
function fontesQueDependemDoResolvedor(provedores) {
  return new Set(
    (provedores.providers ?? [])
      .filter((p) => String(p.audioScope ?? 'full') !== 'full')
      .map((p) => String(p.id)),
  );
}

test('toda faixa de CATALOGO na BUSCA tem `fullOnly` — a regra do ADR-003', async () => {
  const provedores = await exigirServidor();
  const deCatalogo = fontesQueDependemDoResolvedor(provedores);

  // **A lista tem de ser NAO VAZIA** — se o criterio nao achar nada, o teste
  // passaria sem medir nada, que e o pior tipo de teste verde.
  assert.ok(deCatalogo.size >= 3,
    `esperava pelo menos 3 fontes de catalogo; achei ${deCatalogo.size}: ${[...deCatalogo].join(', ')}`);

  // Consultas variadas — a mesma variedade que a sonda manual usou.
  const consultas = ['funk brasileiro', 'lofi hip hop', 'jazz', 'the weeknd'];

  const semFullOnly = [];

  for (const termo of consultas) {
    const u = new URL(`${BASE}/api/music-search`);
    u.searchParams.set('q', termo);
    u.searchParams.set('category', 'tracks');
    u.searchParams.set('limit', '16');

    const r = await fetch(u, { signal: AbortSignal.timeout(45000) });
    const dados = await r.json();

    for (const item of dados.items ?? []) {
      const fonte = String(item.source ?? '');
      if (!deCatalogo.has(fonte)) continue;          // tem audio proprio: nao precisa
      if (item.unavailable) continue;                 // indisponivel: nao toca de qualquer forma
      if (item.fullOnly !== true) {
        semFullOnly.push(`"${item.name}" (${fonte}, streamUrl=${item.streamUrl})`);
      }
    }
  }

  assert.deepEqual(semFullOnly, [], [
    '',
    '  Estas faixas de CATALOGO vieram SEM `fullOnly` — e por isso PODEM TOCAR PREVIA:',
    ...semFullOnly.slice(0, 12).map((f) => `    - ${f}`),
    semFullOnly.length > 12 ? `    ... e mais ${semFullOnly.length - 12}` : '',
    '',
    '  **A guarda existe** (`app.js:2931`) — mas ela so dispara com `fullOnly`:',
    '',
    '      if (item.fullOnly && (isPreviewPlayback(...) || isPartialPlayback(...))) {',
    '        throw new Error("So foi encontrada uma previa...");',
    '      }',
    '',
    '  **O conserto:** a faixa tem de sair do mapeador com `fullOnly: true`.',
    '  Em `src/providers.js` ha a constante `SEM_AUDIO_PROPRIO` — use-a.',
    '',
  ].filter(Boolean).join('\n'));
});

test('a BUSCA e o IMPORT concordam sobre `fullOnly` — o teste que faltava', async () => {
  // **ESTE E O TESTE QUE TERIA PEGADO O DEFEITO ANTES.**
  //
  // O `playlist-tocavel.test.js` compara `import` com `import`. Aqui se compara
  // **a BUSCA com o IMPORT** — dois caminhos que montam faixas de catalogo e
  // precisam da MESMA regra.
  const provedores = await exigirServidor();
  const deCatalogo = fontesQueDependemDoResolvedor(provedores);

  // -------------------------------------------------------------------------
  // Lado 1: a BUSCA
  // -------------------------------------------------------------------------
  const u = new URL(`${BASE}/api/music-search`);
  u.searchParams.set('q', 'funk brasileiro');
  u.searchParams.set('category', 'tracks');
  u.searchParams.set('limit', '16');
  const busca = await (await fetch(u, { signal: AbortSignal.timeout(45000) })).json();

  const daBusca = (busca.items ?? []).filter((i) => deCatalogo.has(String(i.source ?? '')) && !i.unavailable);
  assert.ok(daBusca.length > 0, 'a busca tem de devolver ao menos uma faixa de catalogo');

  // -------------------------------------------------------------------------
  // Lado 2: o IMPORT (o embed publico do Spotify)
  // -------------------------------------------------------------------------
  const imp = await fetch(`${BASE}/api/playlist-import`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ provider: 'spotify', id: '2Bu09mvyrvbfTGmcc6qKbm', publicPreview: true }),
    signal: AbortSignal.timeout(60000),
  });
  const importado = await imp.json();
  assert.ok(importado.tracks?.length > 0,
    `a importacao tem de devolver faixas (servidor em ${BASE}) — `
    + 'se o servidor estava no ar desde antes de uma correcao, ele serve o codigo antigo: reinicie-o');

  const doImport = importado.tracks.filter((t) => !t.unavailable);
  assert.ok(doImport.length > 0, 'a importacao tem de ter faixa disponivel');

  // -------------------------------------------------------------------------
  // A COMPARACAO — a regra e a mesma?
  // -------------------------------------------------------------------------
  const buscaTemFullOnly = daBusca.every((i) => i.fullOnly === true);
  const importTemFullOnly = doImport.every((t) => t.fullOnly === true);

  assert.equal(buscaTemFullOnly, true, [
    '',
    '  A BUSCA devolveu faixa de catalogo SEM `fullOnly`:',
    ...daBusca.filter((i) => i.fullOnly !== true).slice(0, 6)
      .map((i) => `    - "${i.name}" (${i.source})`),
    '',
  ].join('\n'));

  assert.equal(importTemFullOnly, true, [
    '',
    '  A IMPORTACAO devolveu faixa SEM `fullOnly`:',
    ...doImport.filter((t) => t.fullOnly !== true).slice(0, 6)
      .map((t) => `    - "${t.name}" (${t.source})`),
    '',
  ].join('\n'));

  // **E a forma tocavel e a mesma nos dois.** Isto e o que o conserto tem de
  // garantir: nao basta os dois terem `fullOnly` — os dois tem de produzir a
  // forma que o `playTrack` reconhece.
  for (const lado of [{ nome: 'busca', itens: daBusca }, { nome: 'import', itens: doImport }]) {
    for (const item of lado.itens.slice(0, 5)) {
      assert.match(String(item.streamUrl), /^resolve:/,
        `${lado.nome}: faixa de catalogo usa a sentinela resolve: — achei "${item.streamUrl}"`);
      assert.equal(item.playbackType, 'youtube-resolve',
        `${lado.nome}: faixa de catalogo dispara o resolvedor`);
    }
  }
});
