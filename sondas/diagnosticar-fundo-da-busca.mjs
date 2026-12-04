// Diagnostico: por que o fundo do campo de busca mede PRETO quando ele e branco?
//
// ===========================================================================
// A CADEIA DE ERROS, e por que cada um foi refutado
// ===========================================================================
// 1. A sonda media `backgroundColor` subindo a arvore, com fallback BRANCO.
//    -> reportou "branco sobre branco" num app escuro. Refutado lendo o CSS.
//
// 2. Corrigi para `elementsFromPoint` pulando o proprio elemento.
//    -> ainda reportava `rgb(18,18,18)`.
//
// 3. Corrigi para COMECAR a pilha no proprio elemento.
//    -> **o numero nao mudou.** Terceira hipotese, mesmo resultado.
//
// Tres correcoes, zero mudanca. **Isso e sinal de que eu nao sei onde o ponto
// cai.** Entao esta sonda MEDE o ponto, em vez de eu supor.
//
// Roda com: node sondas/diagnosticar-fundo-da-busca.mjs
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');

const CODIGO = `
// ===========================================================================
// QUAL ELEMENTO a sonda chama de "Buscar musicas e artistas"?
// ===========================================================================
// A sonda reporta DOIS elementos de texto perto do campo de busca:
//
//   "Buscar musicas e artistas"      fonte [color]        -> 1.12:1
//   "Musica, artista ou letra: trec" fonte [::placeholder] -> 2.93:1
//
// O segundo e o input, e o ::placeholder dele le CERTO (rgb(95,95,95)).
// **O primeiro nao sei qual e** — e ele e o que da o numero absurdo.
//
// Entao procuro, em todo o documento, TODO elemento que contenha esse texto.
const candidatos = [];
for (const el of document.querySelectorAll('body *')) {
  const proprio = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1);
  if (!proprio) continue;
  const t = el.textContent.trim();
  if (!/musicas e artistas/i.test(t) && !/artista ou letra/i.test(t)) continue;
  const r = el.getBoundingClientRect();
  const s = getComputedStyle(el);
  candidatos.push({
    seletor: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.split(/\\s+/)[0] : ''),
    texto: t.slice(0, 40),
    cor: s.color,
    fundoProprio: s.backgroundColor,
    tamanho: s.fontSize,
    visivel: r.width > 0 && r.height > 0,
    rect: { w: Math.round(r.width), h: Math.round(r.height) },
  });
}

const alvo = document.querySelector('#search-input');
const r = alvo.getBoundingClientRect();
const x = Math.round(r.left + Math.min(r.width / 2, 8));
const y = Math.round(r.top + r.height / 2);

return {
  candidatos,
  ponto: { x, y },
  pilha: document.elementsFromPoint(x, y).map(e => ({
    seletor: e.tagName.toLowerCase() + (e.id ? '#' + e.id : ''),
    fundo: getComputedStyle(e).backgroundColor,
  })),
};
`;

const PORTA = 9351;
const perfil = mkdtempSync(join(tmpdir(), 'roquetify-fundo-'));
const CANDIDATOS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  join(process.env.LOCALAPPDATA ?? '', 'Google\\Chrome\\Application\\chrome.exe'),
];
const chrome = CANDIDATOS.find(p => p && existsSync(p));
if (!chrome) { console.error('Chrome nao encontrado'); process.exit(1); }

const proc = spawn(chrome, [
  `--remote-debugging-port=${PORTA}`, `--user-data-dir=${perfil}`,
  '--headless=new', '--no-first-run', '--no-default-browser-check',
  `file:///${join(RAIZ, 'index.html').replace(/\\/g, '/')}`,
], { stdio: 'ignore' });

const encerrar = () => { try { proc.kill(); } catch {} try { rmSync(perfil, { recursive: true, force: true }); } catch {} };
process.on('exit', encerrar);

for (let i = 0; i < 60; i += 1) {
  try { if ((await fetch(`http://127.0.0.1:${PORTA}/json/version`, { signal: AbortSignal.timeout(1000) })).ok) break; } catch {}
  await new Promise(r => setTimeout(r, 500));
}

let alvo = null;
for (let i = 0; i < 40 && !alvo; i += 1) {
  const lista = await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json();
  alvo = lista.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
  if (!alvo) await new Promise(r => setTimeout(r, 500));
}

const ws = new WebSocket(alvo.webSocketDebuggerUrl);
await new Promise((ok, f) => { ws.onopen = ok; ws.onerror = () => f(new Error('ws')); });
let id = 1;
const pend = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) { const { ok, f } = pend.get(m.id); pend.delete(m.id); m.error ? f(new Error(JSON.stringify(m.error))) : ok(m.result); }
};
const cmd = (method, params = {}) => new Promise((ok, f) => { const i = id++; pend.set(i, { ok, f }); ws.send(JSON.stringify({ id: i, method, params })); });

await cmd('Runtime.enable');
await new Promise(r => setTimeout(r, 2500));

const res = await cmd('Runtime.evaluate', {
  expression: `(async () => { ${CODIGO} })()`,
  awaitPromise: true, returnByValue: true,
});
ws.close(); encerrar();

const v = res?.result?.value;
console.log('='.repeat(84));
console.log('QUAL ELEMENTO DA O NUMERO ABSURDO?');
console.log('='.repeat(84));
console.log();
if (!v || v.erro) { console.log('  ' + JSON.stringify(v)); process.exit(1); }

console.log(`  elementos com "musicas e artistas" ou "artista ou letra": ${v.candidatos.length}`);
console.log();
for (const c of v.candidatos) {
  console.log(`    ${c.seletor.slice(0, 40).padEnd(42)} visivel=${c.visivel ? 'sim' : 'NAO'} ${c.rect.w}x${c.rect.h}`);
  console.log(`      texto  : "${c.texto}"`);
  console.log(`      cor    : ${c.cor}   fundo proprio: ${c.fundoProprio}   fonte: ${c.tamanho}`);
}
console.log();
console.log(`  A PILHA em (${v.ponto.x}, ${v.ponto.y}):`);
for (const p of v.pilha) console.log(`    ${p.seletor.padEnd(30)} fundo=${p.fundo}`);
console.log();
console.log('  LEITURA: se houver um elemento INVISIVEL (w=0 ou h=0) com o texto,');
console.log('  a sonda esta medindo um fantasma — e o numero nao vale nada.');
console.log();
