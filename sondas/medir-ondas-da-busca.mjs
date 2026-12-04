// Sonda CDP: a busca do app CHEGA EM ONDAS?
//
// ===========================================================================
// A CONTRADICAO QUE ESTA SONDA RESOLVE
// ===========================================================================
//   medir-fontes-na-busca : 32 cards · 4 fontes · "Ver tudo (45)" presente
//   medir-audius-pelo-app : 12 cards · TODOS deezer · "Ver tudo" ausente
//
// **A mesma busca, na mesma versao do app.** A diferenca: uma espera 1,5 s a
// mais. **Duas verificacoes do mesmo instrumento que se contradizem sao um
// sinal, nao um ruido.**
//
// **A hipotese:** os provedores respondem em paralelo e chegam em ONDAS.
//
// Roda com: node sondas/medir-ondas-da-busca.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CODIGO = readFileSync(join(AQUI, 'medir-ondas-da-busca.js'), 'utf8');
const PORTA_APP = 4173;
const PORTA_CDP = 9641;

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

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-ondas-'));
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
    pngPath = join(AQUI, 'ondas-da-busca.png');
    writeFileSync(pngPath, Buffer.from(shot.data, 'base64'));
  }
} catch { /* sem captura */ }

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(92));
console.log('A BUSCA CHEGA EM ONDAS?');
console.log('='.repeat(92));
console.log();

if (!r) { console.log('  [XX] sem resultado:', JSON.stringify(saida).slice(0, 500)); process.exit(1); }
if (r.__erro) { console.log('  [XX] erro:', String(r.__erro).slice(0, 700)); process.exit(1); }

console.log(`  servidor : ${jaHavia ? 'ja estava no ar' : 'a sonda subiu'}`);
console.log();

console.log('-'.repeat(92));
console.log('A LINHA DO TEMPO — so quando MUDA');
console.log('-'.repeat(92));
console.log('    t(ms)   cards   verTudo   fontes');
for (const a of (r.amostras ?? [])) {
  const fontes = Object.entries(a.porFonte).map(([f, n]) => `${f}(${n})`).join(' ');
  console.log(`    ${String(a.ms).padStart(5)}   ${String(a.cards).padStart(5)}   ${String(a.verTudo).padStart(7)}   ${fontes}`);
}
console.log();

console.log('-'.repeat(92));
console.log('QUANDO CADA FONTE APARECEU PELA PRIMEIRA VEZ');
console.log('-'.repeat(92));
const entradas = Object.entries(r.fontesVistasPorPrimeiro ?? {}).sort((a, b) => a[1] - b[1]);
for (const [fonte, ms] of entradas) {
  console.log(`  ${String(fonte).padEnd(20)} ${String(ms).padStart(5)} ms`);
}
console.log();

const falhas = [];
const marcar = (ok, texto, detalhe = '') => {
  console.log(`  ${ok ? '[ok]' : '[XX]'} ${texto}${detalhe ? `   ${detalhe}` : ''}`);
  if (!ok) falhas.push(texto);
};

console.log('-'.repeat(92));
console.log('A LEITURA');
console.log('-'.repeat(92));
console.log(`  amostras com mudanca : ${(r.amostras ?? []).length}`);
console.log(`  cards no fim         : ${r.final?.cards}`);
console.log(`  fontes no fim        : ${Object.keys(r.final?.porFonte ?? {}).join(', ')}`);
console.log(`  verTudo no fim       : ${r.final?.verTudo}`);
console.log();

const temAudius = Object.hasOwn(r.final?.porFonte ?? {}, 'audius');
marcar((r.amostras ?? []).length > 1,
  'a tela MUDA com o tempo — os resultados chegam em ondas');
marcar(temAudius, temAudius
  ? 'o Audius aparece ao fim da busca'
  : 'o Audius NAO aparece — mesmo esperando 12 s');
console.log();

if (pngPath) console.log(`  captura: ${pngPath}`);
console.log();
console.log('='.repeat(92));
console.log(falhas.length === 0 ? 'VEREDITO: a busca e progressiva, e as fontes todas chegam.' : `VEREDITO: ${falhas.length} problema(s).`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
