// MEDICAO: por que a tela de playlist nao abre quando eu semeio o localStorage?
//
// ===========================================================================
// O QUE FALHOU, e o que eu NAO vou supor
// ===========================================================================
// A sonda `medir-titulo-da-playlist` semeia:
//
//     localStorage.setItem('roquetify:playlists', JSON.stringify([
//       { id: 'p-teste', nome: 'Playlist de teste', faixas: [ ... ] }
//     ]));
//     location.hash = '#/playlist/p-teste';
//
// **E o `#collection-title` nao aparece em 15 s.** A sonda diz isso â€” e nao
// mede um alvo que nao esta la. Mas eu preciso saber POR QUE.
//
// **Tres hipoteses, e este script testa as tres:**
//
//   A) o app GRAVA por cima do storage ao iniciar (o seed se perde)
//   B) o `sanearPlaylists` DESCARTA a minha playlist (formato errado)
//   C) a rota nao abre porque o id nao esta sendo encontrado
//
// **Mede-se o storage DEPOIS do app carregar** â€” que e o que separa A de B.
//
// Roda com: node sondas/medir-por-que-a-playlist-nao-abre.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));
const PORTA_APP = 4173;
const PORTA_CDP = 9561;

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

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-diag-'));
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
const avaliar = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }))?.result?.value;

await cdp('Runtime.enable');
await cdp('Page.enable');
await cdp('Page.navigate', { url: `http://127.0.0.1:${PORTA_APP}/` });
await ESPERA(3000);

console.log('='.repeat(90));
console.log('POR QUE A PLAYLIST SEMEADA NAO ABRE?');
console.log('='.repeat(90));
console.log();

// ---------------------------------------------------------------------------
// PASSO 1: semear e ver se PEGA (sem recarregar ainda)
// ---------------------------------------------------------------------------
const semeou = await avaliar(`(() => {
  try {
    localStorage.setItem('roquetify:playlists', JSON.stringify([
      { id: 'p-teste', nome: 'Playlist de teste', faixas: [
        { id: 't1', name: 'Primeira faixa', creator: 'Artista A' },
        { id: 't2', name: 'Segunda faixa', creator: 'Artista B' }
      ] }
    ]));
    return localStorage.getItem('roquetify:playlists');
  } catch (e) { return 'ERRO: ' + e.message; }
})()`);
console.log('-'.repeat(90));
console.log('1. O SEED FOI GRAVADO?');
console.log('-'.repeat(90));
console.log(`  storage logo apos gravar: ${String(semeou).slice(0, 120)}`);
console.log();

// ---------------------------------------------------------------------------
// PASSO 2: o app SOBRESCREVE ao iniciar?  (hipotese A)
// ---------------------------------------------------------------------------
await cdp('Page.reload');
await ESPERA(3500);
const depoisDoReload = await avaliar(`localStorage.getItem('roquetify:playlists')`);
console.log('-'.repeat(90));
console.log('2. HIPOTESE A â€” o app grava POR CIMA ao iniciar?');
console.log('-'.repeat(90));
console.log(`  storage DEPOIS do reload: ${String(depoisDoReload).slice(0, 160)}`);
const sobrescreveu = String(depoisDoReload) !== String(semeou) && !String(depoisDoReload).includes('p-teste');
console.log(`  ${sobrescreveu ? '[!!] O APP SOBRESCREVEU' : '[ok] o seed sobreviveu ao reload'}`);
console.log();

// ---------------------------------------------------------------------------
// PASSO 3: o `sanearPlaylists` aceita?  (hipotese B)
// ---------------------------------------------------------------------------
// Le o modulo REAL e chama o saneador com o que esta no storage.
const saneado = await avaliar(`(async () => {
  try {
    const m = await import('/src/playlists.mjs?v=77');
    const bruto = JSON.parse(localStorage.getItem('roquetify:playlists') ?? '[]');
    const limpo = m.sanearPlaylists(bruto);
    return { bruto: bruto.length, limpo: limpo.length, primeira: limpo[0] ? { id: limpo[0].id, nome: limpo[0].nome, faixas: limpo[0].faixas?.length } : null };
  } catch (e) { return { erro: e.message }; }
})()`);
console.log('-'.repeat(90));
console.log('3. HIPOTESE B â€” o `sanearPlaylists` descarta a minha playlist?');
console.log('-'.repeat(90));
console.log(`  ${JSON.stringify(saneado)}`);
if (saneado?.limpo === 0) console.log('  [!!] O SANEADOR DESCARTOU â€” o formato do seed esta errado');
else if (saneado?.limpo > 0) console.log('  [ok] o saneador ACEITA o seed');
console.log();

// ---------------------------------------------------------------------------
// PASSO 4: a rota abre?  (hipotese C)
// ---------------------------------------------------------------------------
await avaliar(`location.hash = '#/playlist/p-teste'`);
let abriu = false;
for (let i = 0; i < 40 && !abriu; i += 1) {
  abriu = (await avaliar(`Boolean(document.getElementById('collection-title'))`)) === true;
  if (!abriu) await ESPERA(250);
}
console.log('-'.repeat(90));
console.log('4. HIPOTESE C â€” a rota `#/playlist/p-teste` abre?');
console.log('-'.repeat(90));
console.log(`  hash            : ${await avaliar('location.hash')}`);
console.log(`  #collection-title existe: ${abriu}`);
const oQueTem = await avaliar(`(() => {
  const t = document.querySelector('main h1, .collection-hero-copy h1, #collection-title, h1');
  const status = document.getElementById('source-status');
  return { h1: t?.textContent ?? null, status: status?.textContent ?? null,
           temHero: Boolean(document.querySelector('.collection-hero')),
           mainVazio: (document.querySelector('main')?.textContent ?? '').trim().slice(0, 120) };
})()`);
console.log(`  ${JSON.stringify(oQueTem)}`);
console.log();

// ---------------------------------------------------------------------------
// A CONCLUSao, com o numero de cada hipotese
// ---------------------------------------------------------------------------
console.log('='.repeat(90));
console.log('VEREDITO');
console.log('='.repeat(90));
console.log(`  A) o app sobrescreve ao iniciar : ${sobrescreveu}`);
console.log(`  B) o saneador descarta          : ${saneado?.limpo === 0}`);
console.log(`  C) a rota nao abre              : ${!abriu}`);
console.log();

ws.close();
encerrar();
