// Sonda CDP: clicar numa faixa de uma playlist IMPORTADA toca?
//
// ===========================================================================
// A PERGUNTA QUE FALTAVA
// ===========================================================================
// A sonda anterior provou que a playlist do operador:
//   SALVA (100 faixas) · DESENHA (100 linhas) · REABRE (depois do reload)
// **e o botao "tocar a playlist" fica DESABILITADO**, porque `streamUrl` e 0.
//
// **Mas o app resolve a faixa SOB DEMANDA** — quando se clica nela (`playTrack`).
//
// Entao a pergunta do pedido do operador ("tocar todas as musicas") e:
// **clicar numa faixa de uma playlist importada TOCA?**
//
// Roda com: node sondas/medir-playlist-sob-demanda.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CODIGO = readFileSync(join(AQUI, 'medir-playlist-sob-demanda.js'), 'utf8');
const PORTA_APP = 4173;
const PORTA_CDP = 9581;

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

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-demanda-'));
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

let pngPath = null;
try {
  const shot = await cdp('Page.captureScreenshot', { format: 'png' });
  if (shot?.data) {
    pngPath = join(AQUI, 'playlist-sob-demanda.png');
    writeFileSync(pngPath, Buffer.from(shot.data, 'base64'));
  }
} catch { /* sem captura */ }

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(92));
console.log('CLICAR NUMA FAIXA DE UMA PLAYLIST IMPORTADA TOCA?');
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
console.log(`  tela     : ${r.linhas} linha(s)`);
console.log();

console.log('-'.repeat(92));
console.log('1. O QUE HA DENTRO DE UMA LINHA?  (medido, nao suposto)');
console.log('-'.repeat(92));
if (r.anatomiaDaLinha) {
  console.log(`  botoes na linha : ${r.anatomiaDaLinha.botoes.length}`);
  for (const b of r.anatomiaDaLinha.botoes) {
    console.log(`    [${b.classe}]  "${b.texto}"  aria="${b.rotulo ?? ''}"  desabilitado=${b.desabilitado}`);
  }
}
console.log();

console.log('-'.repeat(92));
console.log('2. O CLIQUE');
console.log('-'.repeat(92));
console.log(`  clicou em : ${JSON.stringify(r.clicouEm)}`);
console.log();

console.log('-'.repeat(92));
console.log('3. A FAIXA TOCOU?   (o pedido do operador)');
console.log('-'.repeat(92));
if (r.tocou) {
  console.log(`  comecou      : ${r.tocou.comecou}`);
  console.log(`  currentTime  : ${r.tocou.currentTime} s`);
  console.log(`  duracao      : ${r.tocou.duracao} s`);
  console.log(`  readyState   : ${r.tocou.readyState}`);
  console.log(`  fontes       : ${r.tocou.fontesDistintas}`);
  console.log(`  erro de midia: ${r.tocou.erroDeMidia ?? '(nenhum)'}`);
  marcar(r.tocou.comecou === true, 'a faixa de uma playlist IMPORTADA tocou');
  marcar(!r.tocou.erroDeMidia, r.tocou.erroDeMidia ? `erro de midia ${r.tocou.erroDeMidia}` : 'nenhum erro de midia');
}
console.log();

if (r.sequenciaCompleta) {
  const s = r.sequenciaCompleta;
  console.log('-'.repeat(92));
  console.log('4. A PLAYLIST INTEIRA, EM SEQUENCIA   (o pedido: "tocar TODAS")');
  console.log('-'.repeat(92));
  console.log(`  faixas na playlist : ${s.totalNaPlaylist}`);
  console.log(`  percorridas        : ${s.percorridas}`);
  console.log(`  todas trocaram     : ${s.todasTrocarao}`);
  console.log(`  nomes DISTINTOS    : ${s.nomesDistintos}   (a prova de que nao repetiu)`);
  console.log(`  passos com nome novo: ${s.nomesMudaram}`);
  console.log(`  fontes distintas   : ${s.fontesDistintas}`);
  console.log(`  menor duracao      : ${s.menorDuracao} s`);
  console.log(`  erros de midia     : ${s.errosDeMidia}`);
  if (s.parouEm) console.log(`  PAROU EM           : faixa ${s.parouEm}`);
  if (s.primeirosNomes?.length) {
    console.log();
    console.log('    a sequencia, na ordem:');
    s.primeirosNomes.forEach((n, i) => console.log(`      ${String(i + 1).padStart(2)}. ${n}`));
  }
  console.log();
  if (s.amostra?.length) {
    console.log('    #   trocou  duracao  nome mudou  nome');
    for (const p of s.amostra) {
      console.log(`    ${String(p.indice).padStart(3)}   ${String(p.trocou).padEnd(6)} ${String(p.duracao).padStart(7)}s  ${String(p.nomeMudou).padEnd(10)}  ${String(p.nomeDepois ?? '-').slice(0, 34)}`);
    }
  }
  console.log();
  marcar(s.percorridas > 0, 'a sequencia comecou a avancar');
  marcar(s.todasTrocarao === true, `avancou ${s.percorridas} vez(es) sem travar`);
  // **A PROVA DE SEQUENCIA:** cada passo mostrou uma faixa diferente.
  marcar(s.nomesDistintos >= s.percorridas, `a sequencia passou por ${s.nomesDistintos} faixas distintas`);
  // **A ASSERCAO DO ADR-003 NA SEQUENCIA.** Uma previa de 30 s passaria nos
  // testes de resolucao e apareceria aqui.
  marcar(s.algumaParecePrevia === false,
    s.algumaParecePrevia ? `ALGUMA FAIXA TEM DURACAO DE PREVIA (menor: ${s.menorDuracao}s)` : 'nenhuma faixa com duracao de previa');
  marcar(s.errosDeMidia === 0, s.errosDeMidia ? `${s.errosDeMidia} erro(s) de midia` : 'nenhum erro de midia na sequencia');
  console.log();
}

if (pngPath) console.log(`  captura: ${pngPath}`);
if (erros.length) {
  console.log();
  erros.slice(0, 4).forEach((e) => console.log(`  erro de console: ${String(e).slice(0, 150)}`));
}
console.log();

console.log('='.repeat(92));
console.log(falhas.length === 0
  ? 'VEREDITO: a playlist importada TOCA ao clicar na faixa — o botao desabilitado e so interface.'
  : `VEREDITO: ${falhas.length} verificacao(oes) REPROVAM.`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
process.exit(falhas.length === 0 ? 0 : 1);
