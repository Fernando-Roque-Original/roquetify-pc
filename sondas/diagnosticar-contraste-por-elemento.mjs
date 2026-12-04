// Diagnostico: a sonda mede `rgb(18,18,18)` — de QUAL elemento?
//
// ===========================================================================
// QUATRO CORRECOES, ZERO MUDANCA
// ===========================================================================
//   1. fallback branco na subida da arvore      -> trocado por elementsFromPoint
//   2. pulava o proprio elemento                -> comecei a pilha nele
//   3. exigia texto proprio                     -> ja exigia
//   4. rotulo caia no placeholder               -> continua caindo
//
// O numero nao mudou UMA VEZ. **Isso e sinal de que eu nao estou olhando para
// o codigo que roda.** Entao vou imprimir, elemento por elemento, EXATAMENTE o
// que a sonda calcula — em vez de reescrever a logica e torcer.
//
// Roda com: node sondas/diagnosticar-contraste-por-elemento.mjs
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');

// O MESMO codigo da sonda, mas devolvendo a LISTA COMPLETA em vez de so a ruim.
const CODIGO = `
function canalLinear(v) { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }
function luminancia(r, g, b) { return 0.2126 * canalLinear(r) + 0.7152 * canalLinear(g) + 0.0722 * canalLinear(b); }
function razaoDeContraste(f, d) {
  const l1 = luminancia(f[0], f[1], f[2]), l2 = luminancia(d[0], d[1], d[2]);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
function lerCor(texto) {
  const m = String(texto).match(/rgba?\\(([^)]+)\\)/);
  if (!m) return null;
  const p = m[1].split(',').map(s => Number(s.trim()));
  return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
}
function corDe(el, prop) { try { return getComputedStyle(el).getPropertyValue(prop); } catch { return ''; } }
function seletor(el) {
  if (!el || !el.tagName) return '(?)';
  const id = el.id ? '#' + el.id : '';
  const cls = el.className && typeof el.className === 'string' ? '.' + el.className.split(/\\s+/).filter(Boolean).slice(0, 2).join('.') : '';
  return (el.tagName.toLowerCase() + id + cls).slice(0, 52);
}
function visivel(el) {
  const s = getComputedStyle(el);
  if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}
function fundoPorPonto(el) {
  const r = el.getBoundingClientRect();
  const x = Math.round(r.left + Math.min(r.width / 2, 8));
  const y = Math.round(r.top + r.height / 2);
  if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return { cor: null, motivo: 'fora da tela', x, y };
  const pilha = [el, ...document.elementsFromPoint(x, y).filter(e => e !== el)];
  const visto = [];
  for (const c of pilha) {
    const cor = lerCor(corDe(c, 'backgroundColor'));
    visto.push({ seletor: seletor(c), cor });
    if (cor && cor[3] > 0.9) return { cor, motivo: 'achou opaco', x, y, visto };
  }
  return { cor: null, motivo: 'nenhum opaco', x, y, visto };
}
function corDoTextoVisivel(el) {
  const s = getComputedStyle(el);
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    if (String(el.value ?? '').length) return { cor: lerCor(s.color), fonte: 'valor digitado' };
    try {
      const ph = getComputedStyle(el, '::placeholder');
      const c = lerCor(ph.color);
      if (c && c[3] > 0.5) return { cor: c, fonte: '::placeholder' };
    } catch {}
    return { cor: null, fonte: 'placeholder ilegivel' };
  }
  return { cor: lerCor(s.color), fonte: 'color' };
}

const comTexto = [...document.querySelectorAll('body *')].filter((el) => {
  if (!visivel(el)) return false;
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    return !String(el.value ?? '').length && !!(el.placeholder ?? '').length;
  }
  return [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1);
});

const linhas = [];
for (const el of comTexto) {
  const s = getComputedStyle(el);
  const { cor: frente, fonte } = corDoTextoVisivel(el);
  const f = fundoPorPonto(el);
  const razao = (frente && f.cor) ? razaoDeContraste(frente, f.cor) : null;
  linhas.push({
    seletor: seletor(el),
    tag: el.tagName,
    texto: (el.textContent.trim() || el.placeholder || '(vazio)').slice(0, 34),
    corTexto: frente ? 'rgb(' + frente.join(',') + ')' : '(ilegivel)',
    fonte,
    fundo: f.cor ? 'rgb(' + f.cor.join(',') + ')' : '(' + f.motivo + ')',
    ponto: f.x + ',' + f.y,
    pilha: (f.visto || []).map(v => v.seletor + '=' + (v.cor ? 'rgba(' + v.cor.join(',') + ')' : 'null')).join(' | '),
    razao: razao ? Math.round(razao * 100) / 100 : null,
  });
}
return { total: linhas.length, linhas };
`;

const PORTA = 9357;
const perfil = mkdtempSync(join(tmpdir(), 'roquetify-contra-'));
const CAND = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];
const chrome = CAND.find(p => existsSync(p));
if (!chrome) { console.error('Chrome nao encontrado'); process.exit(1); }

const proc = spawn(chrome, [
  `--remote-debugging-port=${PORTA}`, `--user-data-dir=${perfil}`,
  '--headless=new', '--no-first-run', `file:///${join(RAIZ, 'index.html').replace(/\\/g, '/')}`,
], { stdio: 'ignore' });
const sair = () => { try { proc.kill(); } catch {} try { rmSync(perfil, { recursive: true, force: true }); } catch {} };
process.on('exit', sair);

for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${PORTA}/json/version`, { signal: AbortSignal.timeout(1000) })).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); }
let t = null;
for (let i = 0; i < 40 && !t; i++) { const l = await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json(); t = l.find(x => x.type === 'page' && x.webSocketDebuggerUrl); if (!t) await new Promise(r => setTimeout(r, 500)); }

const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((ok, f) => { ws.onopen = ok; ws.onerror = () => f(new Error('ws')); });
let id = 1; const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const { ok, f } = pend.get(m.id); pend.delete(m.id); m.error ? f(new Error(JSON.stringify(m.error))) : ok(m.result); } };
const cmd = (method, params = {}) => new Promise((ok, f) => { const i = id++; pend.set(i, { ok, f }); ws.send(JSON.stringify({ id: i, method, params })); });

await cmd('Runtime.enable');
await new Promise(r => setTimeout(r, 2500));
const res = await cmd('Runtime.evaluate', { expression: `(async () => { ${CODIGO} })()`, awaitPromise: true, returnByValue: true });
ws.close(); sair();

const v = res?.result?.value;
console.log('='.repeat(96));
console.log('CADA ELEMENTO MEDIDO, COM A PILHA — sem resumo, sem hipotese');
console.log('='.repeat(96));
console.log();
if (!v) { console.log('  sem resultado'); process.exit(1); }
console.log(`  ${v.total} elementos com texto\n`);
for (const l of v.linhas) {
  const marca = l.razao !== null && l.razao < 4.5 ? ' <<<' : '';
  console.log(`  ${String(l.razao ?? '?').padStart(5)}:1  ${l.tag.padEnd(7)} ${l.seletor.slice(0, 30).padEnd(32)} "${l.texto}"${marca}`);
  console.log(`           texto=${l.corTexto.padEnd(18)} [${l.fonte}]  fundo=${l.fundo.padEnd(18)} ponto=(${l.ponto})`);
  if (l.razao !== null && l.razao < 4.5) console.log(`           pilha: ${l.pilha}`);
}
console.log();
