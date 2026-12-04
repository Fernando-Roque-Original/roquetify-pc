// Sonda CDP: as faixas dos canais SEM CHAVE tocam no <audio> de verdade?
//
// ===========================================================================
// O QUE JA FOI MEDIDO — e o que falta
// ===========================================================================
// MEDIDO fora do navegador, pelos BYTES:
//   soundcloud -> 162 kbps, 4.204.530 B para 208 s
//   bandcamp   -> 128 kbps, 5.406.301 B para 338 s
//   deezer     -> 4/4 `full`
//   spotify    -> 100/100 `full`
//
// **Mas "os bytes estao certos" NAO e "o audio toca".** O container pode ter
// assinatura valida e o `<audio>` recusar; o `Content-Type` pode estar errado.
//
// **Esta sonda poe no `<audio>` REAL e mede se o `currentTime` ANDA** — que e a
// unica prova de que esta tocando. `readyState >= 2` so diz que os metadados
// chegaram.
//
// Roda com: node sondas/medir-toca-sem-chave.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CODIGO = readFileSync(join(AQUI, 'medir-toca-sem-chave.js'), 'utf8');
const PORTA_APP = 4173;
const PORTA_CDP = 9611;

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

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-toca-'));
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
  // **Sem isto o audio nao toca e o `currentTime` nunca anda** — a sonda
  // mediria o vazio e acusaria a fonte.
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
  awaitPromise: true, returnByValue: true, timeout: 300000,
});

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(92));
console.log('AS FAIXAS DOS CANAIS SEM CHAVE TOCAM NO <audio> DE VERDADE?');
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

for (const p of r.provedores ?? []) {
  console.log('-'.repeat(92));
  console.log(p.provedor.toUpperCase());
  console.log('-'.repeat(92));

  if (p.erro) { console.log(`  [XX] ${p.erro}`); console.log(); falhas.push(`${p.provedor}: ${p.erro}`); continue; }

  console.log(`  faixa        : ${p.faixa}`);
  console.log(`  streamUrl    : ${p.streamUrl}`);
  console.log(`  playbackType : ${p.playbackType}`);
  if (p.escopo) console.log(`  escopo       : ${p.escopo}`);
  console.log(`  rota         : ${p.rota}`);
  console.log();
  console.log(`  readyState   : ${p.readyState}`);
  console.log(`  duracao lida : ${p.duracaoLida} s   (declarada: ${p.duracaoDeclarada})`);
  console.log(`  currentTime  : ${p.currentTime} s`);
  console.log(`  erro de midia: ${p.erroDeMidia ?? '(nenhum)'}`);
  console.log();

  marcar(p.carregou === true, 'o <audio> carregou');
  // **A PROVA DE QUE TOCA** — nao e `readyState`, e o `currentTime` andar.
  marcar(p.oAudioANDOU === true,
    p.oAudioANDOU ? 'o `currentTime` AVANCOU — esta tocando' : 'o `currentTime` NAO andou — carregou mas nao toca');
  marcar(!p.erroDeMidia, p.erroDeMidia ? `erro de midia ${p.erroDeMidia}` : 'nenhum erro de midia');
  // A duracao lida tem de ser COMPATIVEL com a declarada — pela regra do
  // proprio projeto, nao por um numero que eu inventei.
  //
  // MEDIDO: o Deezer declara 429 s para "Hey Jude (Remastered 2015)" e a fonte
  // entrega 425,7 s. **Sao duas gravacoes diferentes da mesma musica** — o
  // catalogo mede a versao dele, o YouTube tem a dele. 3,3 s em 429 e 0,77%.
  //
  // **A minha tolerancia de 2 s era o defeito do teste, nao da fonte.** O
  // projeto ja tem a regra: `recordingDurationMatches` tolera
  // `max(12, duracao * 0.10)` — 42,9 s neste caso.
  //
  // > Um teste com tolerancia propria mede a si mesmo, nao ao alvo.
  if (p.duracaoLida > 0 && p.duracaoDeclarada > 0) {
    const dif = Math.abs(p.duracaoLida - p.duracaoDeclarada);
    const tolerancia = Math.max(12, p.duracaoDeclarada * 0.10);
    marcar(dif <= tolerancia,
      'a duracao lida e COMPATIVEL com a declarada',
      `dif ${dif.toFixed(1)}s, tolerancia ${tolerancia.toFixed(1)}s (a regra do projeto)`);
  }
  console.log();
}

if (erros.length) {
  console.log('-'.repeat(92));
  console.log('ERROS DE CONSOLE');
  console.log('-'.repeat(92));
  erros.slice(0, 5).forEach((e) => console.log(`  ${String(e).slice(0, 150)}`));
  console.log();
}

console.log('='.repeat(92));
console.log(falhas.length === 0
  ? 'VEREDITO: as faixas dos canais sem chave TOCAM no <audio> de verdade.'
  : `VEREDITO: ${falhas.length} verificacao(oes) REPROVAM.`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
process.exit(falhas.length === 0 ? 0 : 1);
