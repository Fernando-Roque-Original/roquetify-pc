// Medicao: o que a API do Deezer OFERECE, campo por campo?
//
// ===========================================================================
// A PERGUNTA
// ===========================================================================
// `mapDeezerTrack` (src/providers.js) le `track.preview` — uma URL de 30 s. O
// app classifica o Deezer como `audioScope: "preview"` e usa so os metadados,
// resolvendo o audio em outra fonte.
//
// Com o ADR-003 ("toda faixa toca COMPLETA") e a autorizacao do ADR-005, a
// pergunta passa a ser: **o Deezer entrega mais que 30 s por algum caminho?**
//
// Antes de partir para REA num cliente nativo, mede-se o que a API publica
// DEVOLVE. Um campo a mais no JSON responde isso de graca, e o REA fica para o
// que o JSON nao conta.
//
// Roda com: node sondas/medir-ofertas-deezer.mjs
const CONSULTAS = [
  { title: 'Blinding Lights', artist: 'The Weeknd', id: '908604612' },
  { title: 'Tempo Perdido', artist: 'Legiao Urbana', id: '1109723' },
];

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

console.log('='.repeat(84));
console.log('O QUE A API DO DEEZER OFERECE');
console.log('='.repeat(84));
console.log();

for (const caso of CONSULTAS) {
  console.log(`--- ${caso.title} / ${caso.artist} (id ${caso.id}) ---`);

  const url = `https://api.deezer.com/track/${caso.id}`;
  let dados;
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA } });
    dados = await r.json();
  } catch (erro) {
    console.log('  FALHA: ' + (erro?.message ?? erro));
    console.log();
    continue;
  }

  if (dados?.error) {
    console.log('  erro da API: ' + JSON.stringify(dados.error));
    console.log();
    continue;
  }

  // TODOS os campos que a API devolve, com o tamanho do valor.
  // Um campo de URL de audio que nao seja `preview` seria a resposta.
  console.log('  CAMPOS DEVOLVIDOS:');
  for (const [chave, valor] of Object.entries(dados)) {
    if (valor === null || valor === undefined) continue;
    if (typeof valor === 'object') { console.log(`    ${chave.padEnd(18)} [objeto]`); continue; }
    const texto = String(valor);
    const pareceUrl = /^https?:\/\//i.test(texto);
    const marca = pareceUrl ? '  <-- URL' : '';
    console.log(`    ${chave.padEnd(18)} ${pareceUrl ? texto : texto.slice(0, 50)}${marca}`);
  }

  // As URLs encontradas: qual o dominio, e alguma e de audio?
  console.log();
  console.log('  URLs ENCONTRADAS:');
  const urls = [];
  const coletar = (obj, prefixo = '') => {
    for (const [k, v] of Object.entries(obj ?? {})) {
      if (typeof v === 'string' && /^https?:\/\//i.test(v)) urls.push({ campo: prefixo + k, url: v });
      else if (v && typeof v === 'object') coletar(v, prefixo + k + '.');
    }
  };
  coletar(dados);
  for (const u of urls) {
    let host = '(invalida)';
    try { host = new URL(u.url).hostname; } catch { /* fica invalida */ }
    const tamanho = u.url.length;
    console.log(`    ${u.campo.padEnd(26)} ${host.padEnd(26)} (${tamanho} chars)`);
    if (/audio|media|stream|mp3|cdn/i.test(host) || /\.mp3|\.m4a/i.test(u.url)) {
      console.log(`        ${u.url.slice(0, 110)}`);
    }
  }

  // O campo `preview`: quanto ele entrega, medido em bytes e em tempo.
  if (dados.preview) {
    console.log();
    console.log('  MEDINDO O `preview`:');
    try {
      const r = await fetch(dados.preview, { headers: { 'user-agent': UA } });
      const buf = await r.arrayBuffer();
      const tipo = r.headers.get('content-type');
      const tamanho = r.headers.get('content-length');
      // A duracao em segundos depende do bitrate. 128 kbps = 16 KB/s.
      const segundos128 = (buf.byteLength / 16000).toFixed(1);
      console.log(`    HTTP ${r.status}  ${tipo}  ${buf.byteLength} bytes (content-length: ${tamanho})`);
      console.log(`    a 128 kbps isso da ~${segundos128} s`);
      console.log(`    a 64 kbps isso da ~${(buf.byteLength / 8000).toFixed(1)} s`);
      // A duracao REAL da faixa, para comparar.
      console.log(`    a faixa tem ${dados.duration} s no catalogo`);
      const fracao = (Number(segundos128) / Number(dados.duration) * 100).toFixed(1);
      console.log(`    ==> o preview cobre ~${fracao}% da faixa (a 128 kbps)`);
    } catch (erro) {
      console.log('    FALHA ao baixar: ' + (erro?.message ?? erro));
    }
  }

  console.log();
}

console.log('='.repeat(84));
console.log('LEITURA');
console.log('='.repeat(84));
console.log();
console.log('  Se a API devolver APENAS `preview` como URL de audio, entao a API');
console.log('  publica nao tem a faixa inteira — e a pergunta passa a ser sobre o');
console.log('  cliente/protocolo, que e onde REA entra.');
console.log();
console.log('  Se aparecer outro campo com URL de audio, ele responde sem REA.');
console.log();
