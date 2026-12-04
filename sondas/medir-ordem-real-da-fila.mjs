// Sonda CDP: a fila segue a ORDEM DA PLAYLIST, ou toca outra coisa?
//
// ===========================================================================
// O QUE AS TENTATIVAS ANTERIORES MOSTRARAM
// ===========================================================================
// A sonda da sequencia parou na MESMA faixa duas vezes:
//
//     1. Stephen Marley & Damian Marley - Jah Army     215s   ok
//     2. Medication (feat. Stephen Marley)               0s   ERRO DE MIDIA
//
// **Nenhum dos dois esta na playlist importada.** Medido fora do navegador:
//
//     a playlist:  1. Welcome To Jamrock   2. It Was A Good Day   3. FE!N
//     "Medication" NAO esta la — e resolve `full` normalmente
//
// **E o seletor esta CERTO:** `#player-title` e escrito em `app.js:3071`.
//
// **Duas hipoteses:**
//   A) a SESSAO esta poluida — o perfil acumulou uma playlist antiga
//   B) a FILA muda sozinha — o app adiciona faixas e a ordem sai da importada
//
// **Este script limpa o storage primeiro, semeia 5 faixas conhecidas, e le o
// nome a cada avanco.** Se a ordem sair certa, nao ha defeito.
//
// Roda com: node sondas/medir-ordem-real-da-fila.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CODIGO = readFileSync(join(AQUI, 'medir-ordem-real-da-fila.js'), 'utf8');
const PORTA_APP = 4173;
const PORTA_CDP = 9601;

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

// **PERFIL NOVO E LIMPO** — e a hipotese A testada na pratica.
const perfil = mkdtempSync(join(tmpdir(), 'roquetify-ordem-'));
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
  awaitPromise: true, returnByValue: true, timeout: 240000,
});

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(92));
console.log('A FILA SEGUE A ORDEM DA PLAYLIST?');
console.log('='.repeat(92));
console.log();

if (!r) { console.log('  [XX] sem resultado:', JSON.stringify(saida).slice(0, 500)); process.exit(1); }
if (r.__erro) { console.log('  [XX] erro:', String(r.__erro).slice(0, 700)); process.exit(1); }

console.log(`  servidor : ${jaHavia ? 'ja estava no ar' : 'a sonda subiu'}`);
console.log(`  storage limpo : ${r.storageLimpo}   (antes tinha: ${(r.storageAntes ?? []).join(', ') || 'nada'})`);
console.log();

console.log('-'.repeat(92));
console.log('1. O QUE EU SEMEEI, NA ORDEM');
console.log('-'.repeat(92));
(r.oQueEuSemeei ?? []).forEach((n, i) => console.log(`  ${i + 1}. ${n}`));
console.log();

console.log('-'.repeat(92));
console.log('2. O QUE A TELA DA PLAYLIST MOSTRA');
console.log('-'.repeat(92));
(r.oQueATelaMostra ?? []).forEach((n, i) => console.log(`  ${i + 1}. ${n}`));
console.log();

console.log('-'.repeat(92));
console.log('3. O QUE TOCOU, PASSO A PASSO');
console.log('-'.repeat(92));
console.log('  passo  nome na tela                              duracao  erro');
for (const p of (r.passos ?? [])) {
  console.log(`    ${String(p.passo).padStart(2)}   ${String(p.nomeNaTela ?? '-').slice(0, 44).padEnd(44)} ${String(p.duracao).padStart(6)}s  ${p.erroDeMidia ?? '-'}`);
}
console.log();

const c = r.comparacao ?? {};
const falhas = [];
const marcar = (ok, texto, detalhe = '') => {
  console.log(`  ${ok ? '[ok]' : '[XX]'} ${texto}${detalhe ? `   ${detalhe}` : ''}`);
  if (!ok) falhas.push(texto);
};

console.log('-'.repeat(92));
console.log('4. A COMPARACAO');
console.log('-'.repeat(92));
console.log(`  semeei : ${(c.semeei ?? []).length} faixas`);
console.log(`  tocou  : ${(c.tocou ?? []).filter(Boolean).join('  |  ')}`);
console.log(`  quantos nomes que tocaram ESTAO na playlist: ${c.quantosEstaoNaPlaylist}`);
console.log();

// **A assercao central:** a primeira faixa que tocou e a primeira da playlist.
marcar((c.tocou ?? [])[0] === (c.semeei ?? [])[0],
  'a primeira faixa que tocou e a primeira da playlist',
  `tocou "${(c.tocou ?? [])[0]}" / playlist "${(c.semeei ?? [])[0]}"`);
marcar(c.quantosEstaoNaPlaylist === (c.tocou ?? []).filter(Boolean).length,
  'todos os nomes que tocaram vieram da playlist',
  `${c.quantosEstaoNaPlaylist} de ${(c.tocou ?? []).filter(Boolean).length}`);

if (erros.length) {
  console.log();
  erros.slice(0, 4).forEach((e) => console.log(`  erro de console: ${String(e).slice(0, 150)}`));
}
console.log();

console.log('='.repeat(92));
console.log(falhas.length === 0
  ? 'VEREDITO: a fila segue a ordem da playlist.'
  : `VEREDITO: ${falhas.length} verificacao(oes) REPROVAM.`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
process.exit(falhas.length === 0 ? 0 : 1);
