// O BANDCAMP — versao 2, com URLs VERIFICADAS antes de usar.
//
// ===========================================================================
// O ERRO DA VERSAO 1, medido
// ===========================================================================
//   HTTP 000  music.brainfeeder.com/album/1983              <- host nao responde
//   HTTP 404  gojira1.bandcamp.com/album/from-mars-to-sirius <- EU INVENTEI o "1"
//   HTTP 200  gojira.bandcamp.com/album/from-mars-to-sirius  <- ESTE existe
//
// **Os tres 404 do app estavam CERTOS.** Eu ia registrar "o Bandcamp nao
// funciona" — e o defeito era a minha URL.
//
// ===========================================================================
// O QUE ESTA VERSAO FAZ DIFERENTE
// ===========================================================================
// **Ela VERIFICA a URL antes de pedir o import.** Se a URL nao responde 200, o
// teste DIZ isso e nao acusa o app.
//
// > Um teste que nao confere o proprio alvo acusa o alvo errado.
//
// Roda com: node sondas/medir-bandcamp.mjs
const BASE = 'http://127.0.0.1:4173';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// URLs candidatas. **As que falharem na verificacao serao descartadas com o
// motivo** — nao viram acusacao contra o app.
const CANDIDATAS = [
  'https://gojira.bandcamp.com/album/from-mars-to-sirius',
  'https://gojira.bandcamp.com/album/magma',
  'https://gojira.bandcamp.com/album/fortitude',
  'https://music.brainfeeder.com/album/cosmogramma',
];

console.log('='.repeat(92));
console.log('O BANDCAMP — com a URL VERIFICADA antes');
console.log('='.repeat(92));
console.log();

// ---------------------------------------------------------------------------
// PASSO 1: a URL responde?
// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('1. A URL EXISTE?   (antes de acusar o app)');
console.log('-'.repeat(92));

const vivas = [];
for (const url of CANDIDATAS) {
  try {
    const r = await fetch(url, {
      headers: { 'user-agent': UA, accept: 'text/html' },
      redirect: 'follow',
      signal: AbortSignal.timeout(25000),
    });
    // O slug e o ultimo segmento de `/album/<slug>`.
    const slug = url.split('/album/')[1]?.replace(/\/$/, '') ?? '';
    console.log(`  HTTP ${r.status}  ${url}`);
    if (r.ok) {
      const html = await r.text();
      // O `data-tralbum` e o que o `lerTralbum` procura — confere que a pagina
      // TEM o que o app precisa, nao so que ela existe.
      const temTralbum = /data-tralbum/.test(html);
      console.log(`         bytes: ${html.length}   data-tralbum: ${temTralbum ? 'SIM' : '** NAO **'}`);
      if (temTralbum) vivas.push({ url, slug });
    }
  } catch (erro) {
    console.log(`  ERRO  ${url}  (${erro.message})`);
  }
  await esperar(300);
}
console.log();

if (!vivas.length) {
  console.log('  [XX] NENHUMA URL viva — o teste nao pode medir o app.');
  console.log('       **Isto NAO e defeito do Bandcamp nem do Roquetify:** e a minha lista.');
  process.exit(1);
}
console.log(`  URLs vivas com data-tralbum: ${vivas.length}`);
console.log();

// ---------------------------------------------------------------------------
// PASSO 2: o import, com url E slug
// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('2. O IMPORT — com `url` E `id` (os dois que ele exige)');
console.log('-'.repeat(92));
console.log();

const importados = [];
for (const { url, slug } of vivas.slice(0, 2)) {
  console.log(`  ${slug}`);
  try {
    const r = await fetch(`${BASE}/api/playlist-import`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ provider: 'bandcamp', id: slug, url, publicPreview: true }),
      signal: AbortSignal.timeout(60000),
    });
    const dados = await r.json();
    if (!r.ok || dados.error) {
      console.log(`    HTTP ${r.status}  ${dados.error ?? ''}  ${dados.code ?? ''}`);
    } else {
      console.log(`    HTTP ${r.status}  nome: ${dados.name}  faixas: ${dados.tracks?.length}`);
      console.log(`    completude: ${JSON.stringify(dados.importCompleteness)}`);
      const t = dados.tracks?.[0];
      if (t) {
        console.log(`    primeira: "${t.name}" — ${t.creator} (${t.durationSeconds}s)`);
        console.log(`    streamUrl: ${t.streamUrl}   playbackType: ${t.playbackType}`);
      }
      importados.push(dados);
    }
  } catch (erro) {
    console.log(`    ERRO: ${erro.message}`);
  }
  console.log();
  await esperar(500);
}

// ---------------------------------------------------------------------------
// PASSO 3: as faixas TOCAM COMPLETAS?
// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('3. AS FAIXAS TOCAM COMPLETAS?   (a regra do ADR-003)');
console.log('-'.repeat(92));
console.log();

for (const dados of importados) {
  for (const t of (dados.tracks ?? []).slice(0, 2)) {
    const [, bandId, trackId] = String(t.streamUrl).split(':');
    if (!bandId || !trackId) { console.log(`    [XX] streamUrl inesperado: ${t.streamUrl}`); continue; }
    const dur = Number(t.durationSeconds) || 0;

    try {
      const resp = await fetch(`${BASE}/api/bandcamp-stream?bandId=${bandId}&trackId=${trackId}`, {
        headers: { Range: 'bytes=0-65535' }, signal: AbortSignal.timeout(60000),
      });
      const total = Number(String(resp.headers.get('content-range') ?? '').split('/')[1] ?? 0);
      const corpo = new Uint8Array(await resp.arrayBuffer());
      const hex = [...corpo.slice(0, 4)].map((b) => b.toString(16).padStart(2, '0')).join(' ');

      console.log(`    "${String(t.name).slice(0, 46)}"`);
      console.log(`      HTTP ${resp.status}  tipo: ${resp.headers.get('content-type')}  ${resp.headers.get('content-range') ?? ''}`);
      console.log(`      4 bytes: ${hex}`);
      if (total > 0 && dur > 0) {
        const kbps = (total * 8) / dur / 1000;
        console.log(`      total: ${total} B  ->  ${kbps.toFixed(0)} kbps para ${dur}s  ${kbps >= 64 ? '[ok] completo' : '** SUSPEITO **'}`);
      } else {
        console.log(`      [--] sem content-range ou sem duracao — nao da para calcular`);
      }
    } catch (erro) {
      console.log(`    ERRO na rota: ${erro.message}`);
    }
    await esperar(300);
  }
  console.log();
}

console.log('='.repeat(92));
console.log('A LEITURA');
console.log('='.repeat(92));
console.log();
console.log('  O Bandcamp exige `url` E `id`, e a URL tem de ser REAL —');
console.log('  `<artista>.bandcamp.com/album/<slug>`.');
console.log();
console.log('  **E a licao do teste:** eu ia registrar "o Bandcamp nao funciona" com');
console.log('  base em tres URLs que eu inventei. **Verificar o proprio alvo antes de');
console.log('  acusar o alvo** e o que separa uma medicao de uma suposicao.');
console.log();
