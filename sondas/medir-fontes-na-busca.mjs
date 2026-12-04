// Sonda CDP: a busca mostra 12 resultados e todos de UM provedor?
//
// ===========================================================================
// O ACHADO, medido
// ===========================================================================
//   SERVIDOR: 103 itens
//     youtube-music 20 · itunes 20 · audius 19 · deezer 19
//     musicbrainz 10 · soundcloud 10 · internet-archive 5
//
//   TELA: 12 cards, o primeiro com `data-favorite-id="deezer:4337389322"`
//
// **O Audius (19 itens) nao aparece.** Duas hipoteses, correcoes opostas:
//
//   A) a INTERFACE corta em 12 (pagina)
//   B) a INTERFACE filtra por fonte (defeito)
//
// Roda com: node sondas/medir-fontes-na-busca.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CODIGO = readFileSync(join(AQUI, 'medir-fontes-na-busca.js'), 'utf8');
const PORTA_APP = 4173;
const PORTA_CDP = 9631;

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

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-fontes-'));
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
  '--window-size=1384,805',
  '--autoplay-policy=no-user-gesture-required',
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
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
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

const saida = await cdp('Runtime.evaluate', {
  expression: `(async () => { ${CODIGO} })()`,
  awaitPromise: true, returnByValue: true, timeout: 180000,
});

let pngPath = null;
try {
  const shot = await cdp('Page.captureScreenshot', { format: 'png' });
  if (shot?.data) {
    pngPath = join(AQUI, 'fontes-na-busca.png');
    writeFileSync(pngPath, Buffer.from(shot.data, 'base64'));
  }
} catch { /* sem captura */ }

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(92));
console.log('A BUSCA MOSTRA UM PROVEDOR SO?');
console.log('='.repeat(92));
console.log();

if (!r) { console.log('  [XX] sem resultado:', JSON.stringify(saida).slice(0, 500)); process.exit(1); }
if (r.__erro) { console.log('  [XX] erro:', String(r.__erro).slice(0, 700)); process.exit(1); }

console.log(`  servidor : ${jaHavia ? 'ja estava no ar' : 'a sonda subiu'}`);
console.log(`  cards na tela : ${r.cards}`);
console.log();

console.log('-'.repeat(92));
console.log('AS FONTES QUE A TELA MOSTRA   (lidas do `data-favorite-id`)');
console.log('-'.repeat(92));
for (const [fonte, n] of Object.entries(r.fontesNaTela ?? {}).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${String(fonte).padEnd(20)} ${n}`);
}
console.log(`  fontes DIFERENTES: ${r.quantasFontesDiferentes}`);
console.log();

console.log('-'.repeat(92));
console.log('OS CARDS, NA ORDEM');
console.log('-'.repeat(92));
for (const l of (r.leitura ?? []).slice(0, 12)) {
  console.log(`  ${String(l.posicao).padStart(2)}. [${String(l.fonte).padEnd(14)}] ${String(l.nome).slice(0, 34).padEnd(34)} ${String(l.artista).slice(0, 20)}`);
}
console.log();

const falhas = [];
const marcar = (ok, texto, detalhe = '') => {
  console.log(`  ${ok ? '[ok]' : '[XX]'} ${texto}${detalhe ? `   ${detalhe}` : ''}`);
  if (!ok) falhas.push(texto);
};

console.log('-'.repeat(92));
console.log('O VEREDITO');
console.log('-'.repeat(92));
console.log(`  um provedor so : ${r.umProvedorSo}`);
console.log(`  tem audius     : ${r.temAudius}`);
console.log(`  tem archive    : ${r.temArchive}`);
if (r.paginacao) {
  console.log(`  botoes de pagina : ${(r.paginacao.botoes ?? []).join(', ') || '(nenhum)'}`);
  console.log(`  cabecalho        : ${r.paginacao.cabecalho}`);
}
console.log();

if (r.umProvedorSo) {
  console.log('  **HIPOTESE B confirma: a interface mostra UM provedor so.**');
  console.log(`  O Audius tem 19 itens no servidor e ${r.temAudius ? 'APARECE' : 'NAO aparece'} na tela.`);
  falhas.push(`a busca mostra so "${Object.keys(r.fontesNaTela ?? {})[0]}"`);
} else {
  console.log('  **HIPOTESE A confirma: ha varias fontes na tela.**');
  console.log('  O corte e por quantidade, nao por provedor.');
}
console.log();

if (pngPath) console.log(`  captura: ${pngPath}`);
console.log();
console.log('='.repeat(92));
console.log(falhas.length === 0 ? 'VEREDITO: a busca mistura as fontes.' : `VEREDITO: ${falhas.length} problema(s).`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
