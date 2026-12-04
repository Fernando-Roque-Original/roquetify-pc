// Sonda CDP: por que o titulo da playlist quebra em 3 linhas?
//
// ===========================================================================
// A CONTA DE PAPEL E A IMAGEM DISCORDAM — por isso esta sonda existe
// ===========================================================================
// `styles.css` diz:
//
//     .collection-hero       { grid-template-columns: 232px minmax(0, 1fr); }
//     .collection-hero-copy h1 { font-size: clamp(3rem, 7vw, 6.8rem);
//                                overflow-wrap: anywhere; }
//
// Minha conta: janela de 1384 px -> coluna de texto de ~1062 px; `7vw` = 96,9 px.
// **Caberia.** Mas a captura mostra o titulo em TRES linhas, quebrado no meio
// das palavras.
//
// > **Quando a conta e a imagem discordam, mede-se — nao se escolhe uma.**
//
// Esta sonda le a cadeia inteira de larguras no navegador e mede a largura
// NATURAL do texto, para responder: **cabe numa linha?**
//
// Roda com: node sondas/medir-titulo-da-playlist.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CODIGO = readFileSync(join(AQUI, 'medir-titulo-da-playlist.js'), 'utf8');
const PORTA_APP = 4173;
const PORTA_CDP = 9551;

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

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-tit-'));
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
  // 1384x805 — a MESMA janela da captura que revelou o defeito.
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
// Semeia a playlist ANTES de navegar — a sonda mede uma playlist que existe.
await cdp('Page.navigate', { url: `http://127.0.0.1:${PORTA_APP}/` });
await ESPERA(3000);
await cdp('Runtime.evaluate', {
  expression: `(() => {
    try {
      localStorage.setItem('roquetify:playlists', JSON.stringify([
        { id: 'p-teste', nome: 'Playlist de teste', faixas: [
          { id: 't1', name: 'Primeira faixa', creator: 'Artista A' },
          { id: 't2', name: 'Segunda faixa', creator: 'Artista B' }
        ] }
      ]));
      location.hash = '#/playlist/p-teste';
      return true;
    } catch { return false; }
  })()`,
  returnByValue: true,
});
// ===========================================================================
// SEMEAR -> RECARREGAR -> NAVEGAR -> CONFIRMAR -> MEDIR
// ===========================================================================
// MEDIDO, em duas execucoes perdidas: a ordem `hash -> reload -> hash` NAO
// funciona. O `reload` volta para `#/home`, e o `hash` seguinte dispara o
// roteador de forma ASSINCRONA — 2,5 s nem sempre bastavam, e a sonda media a
// tela de inicio.
//
// **A correcao e CONFIRMAR antes de medir.** A sonda espera o
// `#playlist-title` EXISTIR no DOM — **e o elemento certo e este**, nao o
// `#collection-title` (que e da tela de COLECAO, `app.js:2036`).
//
// MEDIDO, e custou uma execucao: a primeira versao esperava pelo
// `#collection-title`, que **nunca existe na tela de playlist**. A sonda
// esperou 15 s por um elemento impossivel — e eu quase registrei "a rota nao
// abre".
//
// E o mesmo padrao que a sonda de seek aprendeu: **esperar a condicao, nao um
// tempo fixo** — e a condicao tem de ser a certa.
await cdp('Page.reload');
await ESPERA(3500);
await cdp('Runtime.evaluate', { expression: `location.hash = '#/playlist/p-teste'`, returnByValue: true });

// Confirma que o titulo esta na tela — ate 15 s.
let pronto = false;
for (let i = 0; i < 60 && !pronto; i += 1) {
  const t = await cdp('Runtime.evaluate', {
    expression: `Boolean(document.getElementById('playlist-title'))`,
    returnByValue: true,
  }).catch(() => null);
  pronto = t?.result?.value === true;
  if (!pronto) await ESPERA(250);
}
if (!pronto) {
  console.error('  [XX] a tela de playlist nao abriu em 15 s — nada foi medido');
  ws.close(); encerrar(); process.exit(1);
}

const saida = await cdp('Runtime.evaluate', {
  expression: `(async () => { ${CODIGO} })()`,
  awaitPromise: true, returnByValue: true, timeout: 90000,
});

let pngPath = null;
try {
  const shot = await cdp('Page.captureScreenshot', { format: 'png' });
  if (shot?.data) {
    pngPath = join(AQUI, 'titulo-da-playlist.png');
    writeFileSync(pngPath, Buffer.from(shot.data, 'base64'));
  }
} catch { /* sem captura */ }

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(92));
console.log('POR QUE O TITULO DA PLAYLIST QUEBRA EM TRES LINHAS?');
console.log('='.repeat(92));
console.log();

if (!r) { console.log('  [XX] sem resultado:', JSON.stringify(saida).slice(0, 500)); process.exit(1); }
if (r.__erro) { console.log('  [XX] erro:', String(r.__erro).slice(0, 700)); process.exit(1); }
if (r.__recarregou) { console.log('  (a sonda recarregou para semear a playlist — rodar de novo)'); process.exit(0); }

console.log(`  janela : ${r.janela?.largura}x${r.janela?.altura}`);
console.log();

console.log('-'.repeat(92));
console.log('1. A CADEIA DE LARGURAS — cada peca, medida');
console.log('-'.repeat(92));
for (const [nome, c] of Object.entries(r.cadeia ?? {})) {
  if (!c) continue;
  console.log(`  ${nome.padEnd(8)} largura=${String(c.largura).padStart(5)}px  altura=${String(c.altura).padStart(4)}px  esquerda=${String(c.esquerda).padStart(4)}px  display=${c.display}`);
  if (c.gridColunas && c.gridColunas !== 'none') console.log(`           grid-template-columns: ${c.gridColunas}`);
  if (nome === 'titulo') console.log(`           font-size=${c.fontSize}  overflow-wrap=${c.overflowWrap}`);
}
console.log();

console.log('-'.repeat(92));
console.log('2. O TITULO — quantas linhas, e por que');
console.log('-'.repeat(92));
if (r.titulo) {
  console.log(`  texto        : "${r.titulo.texto}"`);
  console.log(`  font-size    : ${r.titulo.fontSize}`);
  console.log(`  line-height  : ${r.titulo.lineHeight}`);
  console.log(`  altura       : ${r.titulo.altura} px`);
  console.log(`  LINHAS       : ${r.titulo.linhas}`);
  console.log(`  overflow-wrap: ${r.titulo.overflowWrap}`);
  console.log(`  word-break   : ${r.titulo.wordBreak}`);
}
console.log();

console.log('-'.repeat(92));
console.log('3. A PROVA: o texto CABE na coluna numa linha so?');
console.log('-'.repeat(92));
if (r.ajuste) {
  const a = r.ajuste;
  console.log(`  largura NATURAL do texto : ${a.larguraNaturalDoTexto} px`);
  console.log(`  largura da COLUNA        : ${a.larguraDaColuna} px`);
  console.log(`  sobra                    : ${a.sobra} px`);
  console.log();
  console.log(`  ${a.cabeNumaLinha ? '[ok] CABE numa linha — a quebra nao deveria acontecer' : '[XX] NAO cabe — a quebra e necessaria'}`);
  if (!a.cabeNumaLinha && a.sobra !== null) {
    // Quanto o texto precisa encolher para caber.
    const fator = a.larguraDaColuna / a.larguraNaturalDoTexto;
    console.log(`       o texto precisa encolher para ${Math.round(fator * 100)}% do tamanho atual`);
    const fsAtual = parseFloat(r.titulo?.fontSize ?? '0');
    if (fsAtual) console.log(`       font-size equivalente: ${(fsAtual * fator).toFixed(1)} px (atual: ${fsAtual} px)`);
  }
}
console.log();

if (pngPath) console.log(`  captura: ${pngPath}`);
if (erros.length) erros.slice(0, 4).forEach((e) => console.log(`  erro: ${String(e).slice(0, 150)}`));
console.log();
console.log('='.repeat(92));
