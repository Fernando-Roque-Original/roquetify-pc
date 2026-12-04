// Sonda CDP: por que o botao "proxima" nao avanca numa playlist importada?
//
// ===========================================================================
// AS DUAS HIPOTESES
// ===========================================================================
// MEDIDO: depois de tocar uma faixa de uma playlist importada, clicar em
// `#player-next` NAO muda a fonte.
//
//   A) A FILA ESTA PRESA      -> defeito do app
//   B) A SONDA ESTA ERRADA    -> defeito meu
//
// **A licao das 17 vezes de hoje: quando a medida discorda, o primeiro suspeito
// e a medida.** Esta sonda mede o CLIQUE, o `src` e a TELA — tres camadas.
//
// Roda com: node sondas/medir-por-que-proxima-nao-avanca.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CODIGO = readFileSync(join(AQUI, 'medir-por-que-proxima-nao-avanca.js'), 'utf8');
const PORTA_APP = 4173;
const PORTA_CDP = 9591;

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

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-fila-'));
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
  awaitPromise: true, returnByValue: true, timeout: 180000,
});

let pngPath = null;
try {
  const shot = await cdp('Page.captureScreenshot', { format: 'png' });
  if (shot?.data) {
    pngPath = join(AQUI, 'diag-fila.png');
    writeFileSync(pngPath, Buffer.from(shot.data, 'base64'));
  }
} catch { /* sem captura */ }

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(92));
console.log('POR QUE O BOTAO "PROXIMA" NAO AVANCA NUMA PLAYLIST IMPORTADA?');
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
console.log('1. A FAIXA IMPORTADA JA NASCE TOCAVEL?   (a correcao do contrato)');
console.log('-'.repeat(92));
console.log(`  streamUrl    : '${r.aFaixaTemStreamUrl}'`);
console.log(`  playbackType : '${r.aFaixaTemPlaybackType}'`);
marcar(Boolean(r.aFaixaTemStreamUrl), 'a faixa importada TEM streamUrl — o defeito do playTrack esta corrigido');
console.log(`  linhas na tela : ${r.linhasNaTela}`);
console.log();

console.log('-'.repeat(92));
console.log('2. A FAIXA TOCOU?');
console.log('-'.repeat(92));
if (r.tocou) {
  console.log(`  comecou : ${r.tocou.comecou}   duracao: ${r.tocou.duracao} s`);
  marcar(r.tocou.comecou === true, 'a primeira faixa tocou');
}
console.log();

console.log('-'.repeat(92));
console.log('3. O CLIQUE CHEGOU AO BOTAO?   (camada 1)');
console.log('-'.repeat(92));
if (r.botaoProxima) {
  console.log(`  existe      : ${r.botaoProxima.existe}`);
  console.log(`  desabilitado: ${r.botaoProxima.desabilitado}`);
  console.log(`  rotulo      : ${r.botaoProxima.rotulo}`);
}
console.log(`  o clique disparou : ${r.oCliqueDisparou}`);
marcar(r.oCliqueDisparou === true, 'o clique CHEGOU ao botao — o problema nao e o clique');
console.log();

console.log('-'.repeat(92));
console.log('4. O QUE ACONTECEU DEPOIS DO CLIQUE   (camadas 2 e 3)');
console.log('-'.repeat(92));
if (r.oQueAconteceu) {
  const a = r.oQueAconteceu;
  console.log(`  src MUDOU      : ${a.oSrcMudou}`);
  console.log(`  src antes      : ${a.srcAntes}`);
  console.log(`  src depois     : ${a.srcDepois}`);
  console.log(`  readyState     : ${a.readyState}`);
  console.log(`  currentTime    : ${a.currentTime} s`);
  console.log(`  nome na tela   : ${a.nomeNaTela}`);
  console.log(`  erro de midia  : ${a.erroDeMidia ?? '(nenhum)'}`);
  marcar(a.oSrcMudou === true, a.oSrcMudou
    ? 'o `src` MUDOU — a fila avancou'
    : 'o `src` NAO mudou — a fila nao avancou');
}
console.log();

console.log('-'.repeat(92));
console.log('5. A LISTA CONTINUA LA?');
console.log('-'.repeat(92));
if (r.marcacaoNaLista) {
  console.log(`  botoes "Ouvir" na lista : ${r.marcacaoNaLista.botoesOuvir}`);
  marcar(r.marcacaoNaLista.botoesOuvir === 5, 'a lista nao sumiu ao tocar');
}
console.log();

if (r.chavesDoDiagnostico) {
  console.log(`  ponto de diagnostico : ${r.chavesDoDiagnostico.join(', ')}`);
}
if (pngPath) console.log(`  captura: ${pngPath}`);
if (erros.length) {
  console.log();
  erros.slice(0, 4).forEach((e) => console.log(`  erro de console: ${String(e).slice(0, 160)}`));
}
console.log();

console.log('='.repeat(92));
console.log(falhas.length === 0
  ? 'VEREDITO: a fila AVANCA.'
  : `VEREDITO: ${falhas.length} verificacao(oes) REPROVAM.`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
process.exit(falhas.length === 0 ? 0 : 1);
