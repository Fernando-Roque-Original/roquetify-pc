// Os provedores SEM CHAVE — SoundCloud e Bandcamp — importam e resolvem COMPLETO?
//
// ===========================================================================
// O QUE O OPERADOR PEDIU
// ===========================================================================
//   "Importar playlist do Spotify E do YouTube — para escutar no app pelos
//    nossos canais, sem recriar as playlists que ele já tem. **sem ser as
//    prévias, tem que ser as faixas**"
//
// **Já medido:** Spotify publico = **100/100 `full`, zero previas, sem chave.**
//
// **YouTube exige chave** (`API_KEY_REQUIRED`) — e a mensagem do app diz isso
// corretamente. **Nao ha o que corrigir ali; ha o que CONFIGURAR.**
//
// ===========================================================================
// O QUE ESTE SCRIPT MEDE — os dois que NAO precisam de chave
// ===========================================================================
// O `playlist-import-providers.mjs` aceita CINCO provedores. Medidos:
//
//   spotify    -> 100 faixas, sem chave                     [ok]
//   youtube    -> API_KEY_REQUIRED                          [config]
//   soundcloud -> formato `<usuario>/sets/<slug>`            [a medir]
//   bandcamp   -> um SLUG (nao a URL)                       [a medir]
//   deezer     -> id numerico                               [a medir]
//
// **A pergunta:** algum deles entrega faixa COMPLETA sem chave nenhuma?
//
// **MEDIR IMPORTA AQUI:** o operador quer "pelos nossos canais". Se o SoundCloud
// entregar a faixa completa sem chave, ele e um canal a mais — e o app ja tem o
// resolvedor (`resolveSoundCloudSegments`).
//
// Roda com: node sondas/medir-provedores-sem-chave.mjs
const BASE = 'http://127.0.0.1:4173';

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function tentarImport(provider, id, rotulo) {
  const t0 = Date.now();
  let resposta; let dados;
  try {
    resposta = await fetch(`${BASE}/api/playlist-import`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ provider, id, publicPreview: true }),
      signal: AbortSignal.timeout(45000),
    });
    dados = await resposta.json();
  } catch (erro) {
    return { rotulo, provider, id, erroDeRede: erro.message };
  }
  const ms = Date.now() - t0;

  if (!resposta.ok || dados.error) {
    return { rotulo, provider, id, http: resposta.status, erro: dados.error, code: dados.code, ms };
  }
  return {
    rotulo, provider, id, http: resposta.status, ms,
    nome: dados.name,
    faixas: dados.tracks?.length ?? 0,
    completude: dados.importCompleteness,
    primeira: dados.tracks?.[0] ?? null,
    todas: dados.tracks ?? [],
  };
}

// ===========================================================================
// OS ALVOS — ids REAIS, nao inventados
// ===========================================================================
// **A licao do teste anterior:** eu passei `filters/sets/hiphop`, que casa o
// regex mas NAO e um set real — o 404 estava certo. E passei uma URL de Bandcamp
// onde o validador quer um SLUG.
const ALVOS = [
  // SoundCloud: sets publicos e conhecidos. O formato e `<usuario>/sets/<slug>`.
  { provider: 'soundcloud', id: 'officialcharts/sets/uk-official-top-40', rotulo: 'SoundCloud · uk-official-top-40' },
  { provider: 'soundcloud', id: 'maddecent/sets/mad-decent', rotulo: 'SoundCloud · mad-decent' },

  // Bandcamp: o SLUG do album. A URL e montada pelo adaptador.
  { provider: 'bandcamp', id: '1983', rotulo: 'Bandcamp · slug 1983' },

  // Deezer: id numerico. A playlist "Top Brasil" e 1313621735.
  { provider: 'deezer', id: '1313621735', rotulo: 'Deezer · 1313621735' },
  { provider: 'deezer', id: '908622995', rotulo: 'Deezer · 908622995' },
];

console.log('='.repeat(92));
console.log('OS PROVEDORES — quem entrega faixa COMPLETA, e quem exige chave?');
console.log('='.repeat(92));
console.log();

const resultados = [];
for (const a of ALVOS) {
  const r = await tentarImport(a.provider, a.id, a.rotulo);
  resultados.push(r);

  console.log('-'.repeat(92));
  console.log(`${r.rotulo}   (provider=${r.provider} id=${r.id})`);
  console.log('-'.repeat(92));
  if (r.erroDeRede) {
    console.log(`  ERRO DE REDE: ${r.erroDeRede}`);
  } else if (r.erro) {
    console.log(`  HTTP ${r.http}  ${r.ms} ms`);
    console.log(`  erro : ${r.erro}`);
    if (r.code) console.log(`  code : ${r.code}`);
  } else {
    console.log(`  HTTP ${r.http}  ${r.ms} ms`);
    console.log(`  nome : ${r.nome}`);
    console.log(`  faixas: ${r.faixas}`);
    console.log(`  completude: ${JSON.stringify(r.completude)}`);
    if (r.primeira) {
      console.log(`  primeira : "${r.primeira.name}" — ${r.primeira.creator}`);
      console.log(`  streamUrl: ${r.primeira.streamUrl || '(vazio)'}`);
      console.log(`  playbackType: ${r.primeira.playbackType || '(vazio)'}`);
      console.log(`  fullOnly : ${r.primeira.fullOnly}`);
    }
  }
  console.log();
  await esperar(400);
}

// ===========================================================================
// O TESTE QUE IMPORTA: as faixas TOCAM COMPLETAS?
// ===========================================================================
console.log('='.repeat(92));
console.log('AS FAIXAS TOCAM COMPLETAS?   (a regra do ADR-003)');
console.log('='.repeat(92));
console.log();

for (const r of resultados) {
  if (!r.todas?.length) continue;
  console.log(`  ${r.rotulo}`);

  // Pega ate 3 faixas de cada e resolve.
  for (const f of r.todas.slice(0, 3)) {
    const url = new URL(`${BASE}/api/music-resolve`);
    url.searchParams.set('title', f.name ?? '');
    url.searchParams.set('artist', f.creator ?? '');
    if (f.durationSeconds) url.searchParams.set('durationSeconds', String(Math.round(f.durationSeconds)));

    try {
      const resp = await fetch(url, { signal: AbortSignal.timeout(35000) });
      const j = await resp.json();
      const item = j?.item;
      const escopo = item?.playbackScope ?? 'NENHUM';
      const marca = escopo === 'full' ? 'ok ' : (escopo === 'preview' ? 'PRV' : ' X ');
      console.log(`    [${marca}] ${String(escopo).padEnd(8)} ${String(item?.durationSeconds ?? '-').padStart(5)}s  ${String(f.name).slice(0, 40)}`);
    } catch (erro) {
      console.log(`    [ XX ] ERRO  ${String(f.name).slice(0, 40)}: ${erro.message}`);
    }
    await esperar(250);
  }
  console.log();
}

// ===========================================================================
// A LEITURA
// ===========================================================================
console.log('='.repeat(92));
console.log('A LEITURA');
console.log('='.repeat(92));
console.log();
const comFaixas = resultados.filter((r) => r.faixas > 0);
console.log(`  provedores que IMPORTARAM sem chave : ${comFaixas.length} de ${resultados.length}`);
for (const r of comFaixas) console.log(`    ${r.provider.padEnd(12)} ${r.faixas} faixas`);
console.log();
console.log('  **O YouTube exige chave e o app DIZ isso** (`API_KEY_REQUIRED`).');
console.log('  Nao e defeito — e configuracao. A mensagem esta correta.');
console.log();
