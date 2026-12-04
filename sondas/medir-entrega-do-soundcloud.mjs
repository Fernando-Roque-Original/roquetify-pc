// Medicao: o SoundCloud entrega faixa COMPLETA hoje?
//
// ===========================================================================
// POR QUE ESTA SONDA EXISTE
// ===========================================================================
// Ja medi hoje que **declarar nao e entregar**: dois clientes InnerTube
// (IOS, ANDROID) declaram 3.350.747 B e devolvem **HTTP 403**; o SoundCloud
// declarou `escopo: full` e devolveu **HTTP 502 com JSON**.
//
// A sonda de musicas aleatorias pegou isso uma vez. Esta sonda vai direto na
// origem: pega a URL de streaming do SoundCloud e **baixa** para contar os
// bytes que chegam.
//
// ===========================================================================
// O QUE O APP JA SABE (lido do codigo, nao suposto)
// ===========================================================================
// `src/soundcloud.mjs`:
//   - `client_id` sai dos scripts da home, de tras para frente, com retry em
//     401/403 — o mesmo padrao do yt-dlp;
//   - detecta `encrypted-hls` e lanca `SOUNDCLOUD_ENCRYPTED_ONLY`;
//   - detecta previa e lanca `SOUNDCLOUD_PREVIEW_ONLY`.
//
// **A pergunta que sobra:** quando NAO e nenhum dos dois, a entrega acontece?
//
// Roda com: node sondas/medir-entrega-do-soundcloud.mjs
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Faixas de tipos diferentes: conhecida, brasileira, e uma que ja deu problema.
const CONSULTAS = [
  { q: 'Stairway to Heaven Led Zeppelin', nota: 'ja apareceu como "completa" com 0 KB hoje' },
  { q: 'Luiz Lins', nota: 'o cofre registra caso criptografado nesta' },
  { q: 'Tempo Perdido Legiao Urbana', nota: 'controle' },
];

/** Obtem o client_id como o app faz: scripts da home, de tras para frente. */
async function obterClientId() {
  const r = await fetch('https://soundcloud.com/', {
    headers: { 'user-agent': UA },
    signal: AbortSignal.timeout(15000),
  });
  const html = await r.text();
  // Os scripts com o client_id ficam no FIM da pagina.
  const fontes = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => m[1]).reverse();
  for (const src of fontes.slice(0, 12)) {
    const url = src.startsWith('http') ? src : `https://soundcloud.com${src}`;
    try {
      const js = await (await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(10000) })).text();
      const achado = js.match(/[{,]client_id:"([a-zA-Z0-9]{32})"/);
      if (achado) return { clientId: achado[1], scriptsLidos: fontes.indexOf(src) + 1 };
    } catch { /* proximo script */ }
  }
  return { clientId: '', scriptsLidos: 0 };
}

console.log('='.repeat(88));
console.log('O SOUNDCLOUD ENTREGA FAIXA COMPLETA HOJE?');
console.log('='.repeat(88));
console.log();

const { clientId, scriptsLidos } = await obterClientId();
console.log(`  client_id: ${clientId ? clientId.slice(0, 8) + '...' : 'NAO OBTIDO'}  (${scriptsLidos} scripts lidos)`);
console.log();

for (const c of CONSULTAS) {
  console.log('-'.repeat(88));
  console.log(`"${c.q}"   — ${c.nota}`);
  console.log('-'.repeat(88));

  if (!clientId) { console.log('  sem client_id, nao da para seguir'); console.log(); continue; }

  // 1. Busca a faixa.
  let faixa;
  try {
    const r = await fetch(`https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(c.q)}&client_id=${clientId}&limit=3`, {
      headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15000),
    });
    const j = await r.json();
    faixa = (j.collection ?? [])[0];
  } catch (erro) { console.log(`  FALHA na busca: ${erro?.message ?? erro}`); console.log(); continue; }

  if (!faixa) { console.log('  nada encontrado'); console.log(); continue; }
  console.log(`  faixa: ${faixa.title} — ${faixa.user?.username}  (${Math.round((faixa.duration ?? 0) / 1000)} s)`);

  // 2. Os transcodings disponiveis — e o protocolo de cada um.
  const transcodings = faixa.media?.transcodings ?? [];
  const comProtocolo = transcodings.map(t => ({
    protocolo: t.format?.protocol ?? '?',
    mime: (t.format?.mime_type ?? '?').split('/')[1] ?? '?',
    preset: t.preset ?? '?',
  }));
  console.log(`  transcodings: ${comProtocolo.length}`);
  for (const t of comProtocolo) {
    const drm = /^(ctr-|cbc-)/.test(t.protocolo) || /encrypted/.test(t.protocolo);
    console.log(`    ${t.protocolo.padEnd(22)} ${t.mime.padEnd(8)} preset=${String(t.preset).slice(0, 12)}${drm ? '   <-- DRM' : ''}`);
  }

  // 3. O flag que o APP usa: `encrypted-hls`?
  const temEncrypted = transcodings.some(t => /encrypted-hls$/.test(t.format?.protocol ?? ''));
  console.log(`  o app lancaria SOUNDCLOUD_ENCRYPTED_ONLY? ${temEncrypted ? 'SIM' : 'nao'}`);
  if (temEncrypted) { console.log(); continue; }

  // 4. Entrega: pega a URL e BAIXA.
  const hls = transcodings.find(t => /hls/.test(t.format?.protocol ?? '')) ?? transcodings[0];
  if (!hls?.url) { console.log('  sem url de transcoding'); console.log(); continue; }

  let urlStream;
  try {
    const r = await fetch(`${hls.url}?client_id=${clientId}`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15000) });
    const j = await r.json();
    urlStream = j.url;
  } catch (erro) { console.log(`  FALHA ao resolver a URL: ${erro?.message ?? erro}`); console.log(); continue; }

  if (!urlStream) { console.log('  sem url de stream'); console.log(); continue; }
  console.log(`  url de stream: ${urlStream.split('?')[0].slice(0, 70)}`);

  // 5. Mede o que CHEGA — so os primeiros bytes, para nao baixar a faixa toda.
  const inicio = Date.now();
  try {
    const r = await fetch(urlStream, {
      headers: { 'user-agent': UA, range: 'bytes=0-262143' },   // 256 KB
      signal: AbortSignal.timeout(30000),
    });
    const tipo = (r.headers.get('content-type') ?? '').split(';')[0];
    const buf = await r.arrayBuffer();
    const ms = Date.now() - inicio;
    const ehAudio = /^audio\//i.test(tipo) || /mpegurl|octet-stream/i.test(tipo);
    console.log(`  ENTREGA: HTTP ${r.status}  ${tipo}  ${buf.byteLength} bytes  ${ms} ms  ${ehAudio ? '[ok] audio' : '[XX] NAO e audio'}`);
    if (Buffer.from(buf).subarray(0, 7).toString('latin1').startsWith('#EXTM3U')) {
      console.log('  (e uma playlist HLS — o audio vem em segmentos)');
    }
  } catch (erro) {
    console.log(`  ENTREGA: FALHA — ${erro?.name === 'TimeoutError' ? 'timeout 30 s' : (erro?.message ?? erro)}`);
  }
  console.log();
}

console.log('='.repeat(88));
console.log('LEITURA');
console.log('='.repeat(88));
console.log();
console.log('  O app JA detecta `encrypted-hls` e lanca SOUNDCLOUD_ENCRYPTED_ONLY,');
console.log('  e ja lanca SOUNDCLOUD_PREVIEW_ONLY — os dois erros nomeados em');
console.log('  server.mjs:1732. O que esta sonda acrescenta e a medicao de que a');
console.log('  ENTREGA acontece quando nenhum dos dois se aplica.');
console.log();
