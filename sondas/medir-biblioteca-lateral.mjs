// Sonda CDP: a barra lateral ABRE a lista, ou toca uma faixa?
//
// ===========================================================================
// O DEFEITO RELATADO, e como ele se verifica
// ===========================================================================
// O operador mandou uma captura:
//
//     "musicas curtidas deveria ir para dentro de musicas curtidas e nao virar
//      um album ali em baixo de musicas curtidas"
//
// A causa estava em `app.js`: a sidebar listava as **8 primeiras FAIXAS
// curtidas** (`favorites.slice(0, 8)`), cada uma com `playTrack(item)` no
// clique. **Clicar numa faixa toca ela** — e o app mostra o card de album.
//
// **Esta sonda mede pelo DOM, e nao pelo codigo:** cada linha da biblioteca e
// um `<a href="#/playlist/...">` (ABRE) ou um `div` com `role="button"` (TOCA)?
//
// E ela **clica** — para ver se a rota muda, que e o comportamento certo.
//
// Roda com: node sondas/medir-biblioteca-lateral.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CODIGO = readFileSync(join(AQUI, 'medir-biblioteca-lateral.js'), 'utf8');
const PORTA_APP = 4173;
const PORTA_CDP = 9541;

const CANDIDATOS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  join(process.env.LOCALAPPDATA ?? '', 'Google\\Chrome\\Application\\chrome.exe'),
];
const navegador = CANDIDATOS.find((p) => p && existsSync(p));
if (!navegador) { console.error('  [XX] Chrome nao encontrado'); process.exit(1); }

let servidor = null;
let jaHavia = false;
try { jaHavia = (await fetch(`http://127.0.0.1:${PORTA_APP}/`, { signal: AbortSignal.timeout(1200) })).ok; } catch { /* nao ha */ }
if (!jaHavia) {
  servidor = spawn(process.execPath, ['server.mjs'], { cwd: RAIZ, stdio: 'ignore' });
  let ok = false;
  for (let i = 0; i < 40 && !ok; i += 1) {
    try { ok = (await fetch(`http://127.0.0.1:${PORTA_APP}/`, { signal: AbortSignal.timeout(1500) })).ok; } catch { /* subindo */ }
    if (!ok) await ESPERA(250);
  }
  if (!ok) { console.error('  [XX] o servidor nao subiu'); try { servidor.kill(); } catch { /* ok */ } process.exit(1); }
}

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-bib-'));
let chrome = null;
const encerrar = () => {
  try { chrome?.kill(); } catch { /* ok */ }
  try { servidor?.kill(); } catch { /* ok */ }
  try { rmSync(perfil, { recursive: true, force: true }); } catch { /* ok */ }
};
process.on('exit', encerrar);

chrome = spawn(navegador, [
  `--remote-debugging-port=${PORTA_CDP}`,
  `--user-data-dir=${perfil}`,
  '--headless=new', '--no-first-run',
  '--window-size=1400,900',
  'about:blank',
], { stdio: 'ignore' });

async function pegarAlvo(t = 60) {
  for (let i = 0; i < t; i += 1) {
    try {
      const a = await (await fetch(`http://127.0.0.1:${PORTA_CDP}/json/list`)).json();
      const p = a.find((x) => x.type === 'page' && x.webSocketDebuggerUrl);
      if (p) return p;
    } catch { /* subindo */ }
    await ESPERA(250);
  }
  return null;
}

const alvo = await pegarAlvo();
if (!alvo) { console.error('  [XX] sem pagina CDP'); encerrar(); process.exit(1); }

const ws = new WebSocket(alvo.webSocketDebuggerUrl);
await new Promise((ok, f) => { ws.onopen = ok; ws.onerror = () => f(new Error('ws')); });
let proximo = 1;
const pendentes = new Map();
const erros = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.method === 'Runtime.exceptionThrown') erros.push(m.params?.exceptionDetails?.exception?.description ?? m.params?.exceptionDetails?.text);
  if (m.id && pendentes.has(m.id)) {
    const { resolver, rejeitar } = pendentes.get(m.id);
    pendentes.delete(m.id);
    if (m.error) rejeitar(new Error(m.error.message)); else resolver(m.result);
  }
});
const cdp = (metodo, params = {}) => new Promise((res, rej) => {
  const id = proximo++;
  pendentes.set(id, { resolver: res, rejeitar: rej });
  ws.send(JSON.stringify({ id, method: metodo, params }));
});

await cdp('Runtime.enable');
await cdp('Page.enable');
await cdp('Page.navigate', { url: `http://127.0.0.1:${PORTA_APP}/` });
await ESPERA(4000);

// ---------------------------------------------------------------------------
// CRIA UMA PLAYLIST ANTES DE MEDIR — senao a area esta vazia e a sonda nao ve
// nada sobre o que concluir. E o estado que o operador tinha na captura: uma
// playlist ("Fran's Cafe") na biblioteca.
// ---------------------------------------------------------------------------
await cdp('Runtime.evaluate', {
  expression: `(() => {
    try {
      localStorage.setItem('roquetify:playlists', JSON.stringify([
        { id: 'p-teste', nome: 'Playlist de teste', tracks: [
          { id: 't1', name: 'Primeira faixa', creator: 'Artista A' },
          { id: 't2', name: 'Segunda faixa', creator: 'Artista B' }
        ] }
      ]));
      localStorage.setItem('roquetify:favorites', JSON.stringify([
        { id: 'f1', name: 'Faixa curtida', creator: 'Artista C' }
      ]));
      return true;
    } catch { return false; }
  })()`,
  returnByValue: true,
});
// Recarrega para o app ler o que foi gravado.
await cdp('Page.reload');
await ESPERA(4000);

const saida = await cdp('Runtime.evaluate', {
  expression: `(async () => { ${CODIGO} })()`,
  awaitPromise: true, returnByValue: true, timeout: 120000,
});

// ---------------------------------------------------------------------------
// A CAPTURA — o operador relatou por imagem; a resposta tambem e uma imagem
// ---------------------------------------------------------------------------
let pngPath = null;
try {
  const shot = await cdp('Page.captureScreenshot', { format: 'png' });
  if (shot?.data) {
    pngPath = join(AQUI, 'biblioteca-lateral.png');
    writeFileSync(pngPath, Buffer.from(shot.data, 'base64'));
  }
} catch { /* sem captura */ }

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(92));
console.log('A BARRA LATERAL ABRE A LISTA, OU TOCA UMA FAIXA?');
console.log('='.repeat(92));
console.log();

if (!r) { console.log('  [XX] sem resultado:', JSON.stringify(saida).slice(0, 500)); process.exit(1); }
if (r.__erro) { console.log('  [XX] erro:', String(r.__erro).slice(0, 700)); process.exit(1); }

const falhas = [];
const marcar = (ok, texto, detalhe = '') => {
  console.log(`  ${ok ? '[ok]' : '[XX]'} ${texto}${detalhe ? `   ${detalhe}` : ''}`);
  if (!ok) falhas.push(texto);
};

console.log(`  servidor : ${jaHavia ? 'ja estava no ar' : 'a sonda subiu'}`);
console.log();

console.log('-'.repeat(92));
console.log('1. A ENTRADA "MUSICAS CURTIDAS" LEVA A LISTA?');
console.log('-'.repeat(92));
if (r.atalhoCurtidas) {
  console.log(`  tag  : ${r.atalhoCurtidas.tag}`);
  console.log(`  href : ${r.atalhoCurtidas.href}`);
  console.log(`  texto: ${r.atalhoCurtidas.texto}`);
  marcar(r.atalhoCurtidas.tag === 'A' && String(r.atalhoCurtidas.href ?? '').includes('curtidas'),
    'a entrada aponta para a lista de curtidas');
}
console.log();

console.log('-'.repeat(92));
console.log('2. O QUE ESTA DENTRO DA BIBLIOTECA?');
console.log('-'.repeat(92));
console.log(`  linhas : ${r.totalLinhas}`);
for (const l of (r.linhas ?? [])) {
  const tipo = l.tag === 'A' ? 'LINK (abre)' : 'DIV (toca)';
  console.log(`    [${l.tag}] ${tipo.padEnd(12)} href=${l.href ?? '(nenhum)'}`);
  console.log(`         "${l.texto}"`);
}
if (r.temVazio) console.log('    (a area mostra a mensagem de "sem playlist")');
console.log();

// ESTE E O TESTE DO DEFEITO RELATADO.
marcar(!r.algumaToca, r.algumaToca
  ? 'ALGUMA linha TOCA faixa — o defeito relatado continua'
  : 'nenhuma linha toca faixa — todas ABREM');
if (r.totalLinhas > 0) {
  marcar(r.todasSaoLinks, r.todasSaoLinks
    ? 'todas as linhas sao links de playlist'
    : 'ha linha que nao e link de playlist');
}
console.log();

console.log('-'.repeat(92));
console.log('3. CLICAR NUMA LINHA "VAI PARA DENTRO"?');
console.log('-'.repeat(92));
if (r.clique) {
  console.log(`  hash antes  : ${r.clique.hashAntes}`);
  console.log(`  hash depois : ${r.clique.hashDepois}`);
  console.log(`  comecou a tocar : ${r.clique.comecouATocar}`);
  marcar(r.clique.virouPlaylist, 'o clique ABRIU a playlist (a rota virou #/playlist/...)');
  marcar(!r.clique.comecouATocar, 'e o clique NAO comecou a tocar musica');
} else {
  console.log('  [--] sem linhas para clicar (a area esta vazia)');
}
console.log();

console.log('-'.repeat(92));
console.log('4. O HTML DA AREA — a prova crua');
console.log('-'.repeat(92));
console.log(`  ${String(r.htmlDaArea ?? '').slice(0, 700).replace(/></g, '>\n  <')}`);
console.log();

if (pngPath) console.log(`  captura: ${pngPath}`);
if (erros.length) {
  console.log();
  erros.slice(0, 4).forEach((e) => console.log(`  erro: ${String(e).slice(0, 150)}`));
}
console.log();

console.log('='.repeat(92));
console.log(falhas.length === 0
  ? 'VEREDITO: a barra lateral mostra PLAYLISTS, e clicar ABRE — o defeito relatado esta corrigido.'
  : `VEREDITO: ${falhas.length} verificacao(oes) REPROVAM.`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
process.exit(falhas.length === 0 ? 0 : 1);
