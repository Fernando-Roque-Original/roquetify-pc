// Sonda CDP: a guarda da previa recusa nos QUATRO provedores de catalogo?
//
// ===========================================================================
// O QUE FALTA PROVAR
// ===========================================================================
// MEDIDO: com "funk brasileiro", a guarda recusou a previa. **Mas foi UMA consulta.**
// A correcao tocou **quatro provedores** — musicbrainz, deezer, itunes, spotify.
//
// **Um provedor que eu nao exercitei ainda pode deixar passar.** Esta sonda faz
// a matriz **consulta x provedor**: navega, le o `data-item-id` de cada card,
// clica em "Ouvir" num card de CADA fonte de catalogo, e mede o `<audio>`.
//
// Roda com: node sondas/medir-guarda-por-provedor.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CODIGO = readFileSync(join(AQUI, 'medir-guarda-por-provedor.js'), 'utf8');
const PORTA_APP = 4173;
const PORTA_CDP = 9661;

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

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-provedor-'));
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

const saida = await cdp('Runtime.evaluate', {
  expression: `(async () => { ${CODIGO} })()`,
  awaitPromise: true, returnByValue: true, timeout: 600000,
});

let pngPath = null;
try {
  const shot = await cdp('Page.captureScreenshot', { format: 'png' });
  if (shot?.data) {
    pngPath = join(AQUI, 'guarda-por-provedor.png');
    writeFileSync(pngPath, Buffer.from(shot.data, 'base64'));
  }
} catch { /* sem captura */ }

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(92));
console.log('A GUARDA DA PREVIA RECUSA NOS QUATRO PROVEDORES DE CATALOGO?');
console.log('='.repeat(92));
console.log();

if (!r) { console.log('  [XX] sem resultado:', JSON.stringify(saida).slice(0, 500)); process.exit(1); }
if (r.__erro) { console.log('  [XX] erro:', String(r.__erro).slice(0, 700)); process.exit(1); }

const falhas = [];
const marcar = (ok, texto, detalhe = '') => {
  console.log(`  ${ok ? '[ok]' : '[XX]'} ${texto}${detalhe ? `   ${detalhe}` : ''}`);
  if (!ok) falhas.push(texto);
};

console.log(`  servidor            : ${jaHavia ? 'ja estava no ar' : 'a sonda subiu'}`);
console.log(`  fontes de catalogo  : ${(r.fontesDeCatalogo ?? []).join(', ')}`);
console.log(`  tentativas feitas   : ${(r.tentativas ?? []).length}`);
console.log();

console.log('-'.repeat(92));
console.log('A MATRIZ — por FONTE, que e onde o defeito vivia');
console.log('-'.repeat(92));
console.log('  fonte              testado   deixou passar');
for (const [fonte, d] of Object.entries(r.porFonte ?? {}).sort()) {
  const ok = d.deixouPassar === 0;
  console.log(`  ${ok ? '[ok]' : '[XX]'} ${fonte.padEnd(16)} ${String(d.testado).padStart(4)}      ${d.deixouPassar}`);
}
console.log();

console.log('-'.repeat(92));
console.log('AS TENTATIVAS, uma a uma');
console.log('-'.repeat(92));
for (const t of (r.tentativas ?? [])) {
  const passou = t.ehCDNDePrevia || (t.duracao > 0 && t.duracao < 45);
  const marca = passou ? 'XX' : 'ok';
  console.log(`  [${marca}] ${String(t.fonte).padEnd(14)} "${String(t.nome).slice(0, 22).padEnd(22)}" ${String(t.duracao).padStart(6)}s  ${t.ehCDNDePrevia ? 'CDN DE PREVIA' : (t.mensagem ? t.mensagem.slice(0, 40) : '')}`);
}
console.log();

// A ASSERCAO CENTRAL: nenhuma fonte pode deixar passar.
const deixaramPassar = Object.entries(r.porFonte ?? {}).filter(([, d]) => d.deixouPassar > 0);
marcar(deixaramPassar.length === 0,
  deixaramPassar.length === 0
    ? 'nenhuma fonte de catalogo deixou passar previa'
    : `${deixaramPassar.length} fonte(s) deixaram passar: ${deixaramPassar.map(([f]) => f).join(', ')}`);

// E o outro lado: a sonda tem de ter TESTADO alguma coisa.
const testados = Object.values(r.porFonte ?? {}).reduce((a, d) => a + d.testado, 0);
marcar(testados >= 3, `a sonda exercitou ${testados} fonte(s) — nao passou em branco`, testados >= 3 ? '' : '(pouco para concluir)');
console.log();

if (pngPath) console.log(`  captura: ${pngPath}`);
if (erros.length) {
  console.log();
  erros.slice(0, 4).forEach((e) => console.log(`  erro de console: ${String(e).slice(0, 140)}`));
}
console.log();

console.log('='.repeat(92));
console.log(falhas.length === 0
  ? 'VEREDITO: a guarda recusa a previa em todas as fontes exercitadas.'
  : `VEREDITO: ${falhas.length} verificacao(oes) REPROVAM.`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
process.exit(falhas.length === 0 ? 0 : 1);
