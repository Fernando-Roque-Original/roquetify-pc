// Sonda CDP: a guarda do `fullOnly` recusa a previa na BUSCA?
//
// ===========================================================================
// A CORRECAO PRECISA SER PROVADA AQUI, NO NAVEGADOR
// ===========================================================================
// MEDIDO: buscando "funk brasileiro", a faixa **"Funk Brasileiro"** do Deezer
// chegou sem `fullOnly` — e o resolver devolveu `preview` (30 s). **A previa tocou.**
//
// **Corrigido em `providers.js`:** os quatro provedores de catalogo agora usam
// `SEM_AUDIO_PROPRIO = { playbackType: "youtube-resolve", fullOnly: true }`.
//
// **A guarda vive em `app.js:2931`, no NAVEGADOR** — e a sonda que mede o
// `/api/music-resolve` direto **nao passa por ela.** Depois da correcao ela
// continuou reportando `preview`, e eu quase declarei *"a correcao nao pegou"*.
//
// > **A sonda media a fonte, nao o app.**
//
// Roda com: node sondas/medir-guarda-da-previa.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CODIGO = readFileSync(join(AQUI, 'medir-guarda-da-previa.js'), 'utf8');
const PORTA_APP = 4173;
const PORTA_CDP = 9651;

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

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-guarda-'));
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
  awaitPromise: true, returnByValue: true, timeout: 300000,
});

let pngPath = null;
try {
  const shot = await cdp('Page.captureScreenshot', { format: 'png' });
  if (shot?.data) {
    pngPath = join(AQUI, 'guarda-da-previa.png');
    writeFileSync(pngPath, Buffer.from(shot.data, 'base64'));
  }
} catch { /* sem captura */ }

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(92));
console.log('A GUARDA DO `fullOnly` RECUSA A PREVIA NA BUSCA?');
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
console.log('1. A FAIXA DO DEFEITO, MEDIDA NO NAVEGADOR   (o dado, nao a tela)');
console.log('-'.repeat(92));
if (r.aFaixaDoDefeito) {
  const f = r.aFaixaDoDefeito;
  console.log(`  nome         : ${f.nome}`);
  console.log(`  fonte        : ${f.fonte}`);
  console.log(`  streamUrl    : ${f.streamUrl}`);
  console.log(`  playbackType : ${f.playbackType}`);
  console.log(`  fullOnly     : ${f.fullOnly}`);
}
if (r.erro) console.log(`  [XX] ${r.erro}`);
// **A CORRECAO:** a faixa da busca tem de vir com `fullOnly`.
marcar(r.temFullOnly === true, 'a faixa da BUSCA tem `fullOnly: true`');
console.log();

console.log('-'.repeat(92));
console.log('2. O CAMINHO DO APP — pela ROTA de hash, nao digitando no campo');
console.log('-'.repeat(92));
console.log(`  a rota renderizou : ${r.aRotaRenderizou}`);
console.log(`  achou o card      : ${r.achouOCard}`);
console.log(`  hash              : ${r.hash ?? '(sem)'}`);
if (r.itemId) console.log(`  data-item-id      : ${r.itemId}`);
if (r.textosNaTela) {
  console.log('  o que a tela tinha:');
  r.textosNaTela.forEach((t, i) => console.log(`    ${i + 1}. ${t}`));
}
console.log();

if (r.anatomiaDoCard) {
  console.log('-'.repeat(92));
  console.log('O CARD NAO TEM BOTAO "Ouvir" — o que ele TEM');
  console.log('-'.repeat(92));
  console.log(`  texto do card : ${r.anatomiaDoCard.textoDoCard}`);
  console.log(`  botoes (${r.anatomiaDoCard.botoes.length}):`);
  for (const b of r.anatomiaDoCard.botoes) {
    console.log(`    [${b.classe}]  "${b.texto}"  aria="${b.rotulo ?? ''}"  desabilitado=${b.desabilitado}`);
  }
  console.log();
  console.log('  HTML:');
  console.log(`    ${r.anatomiaDoCard.html.slice(0, 460)}`);
  console.log();
}

if (r.oQueOAudioRecebeu) {
  const o = r.oQueOAudioRecebeu;
  console.log('-'.repeat(92));
  console.log('3. O QUE O <audio> RECEBEU');
  console.log('-'.repeat(92));
  console.log(`  src          : ${o.src}`);
  console.log(`  eh CDN de previa : ${o.ehCDNDePrevia}`);
  console.log(`  duracao      : ${o.duracao} s`);
  console.log(`  readyState   : ${o.readyState}`);
  console.log(`  erro de midia: ${o.erroDeMidia ?? '(nenhum)'}`);
  console.log(`  mensagem     : ${r.aMensagem ?? '(nenhuma)'}`);
  console.log();
  // **A PROVA:** o `<audio>` NAO pode ter a URL de previa.
  marcar(o.ehCDNDePrevia === false,
    o.ehCDNDePrevia ? 'a previa do CDN ENTROU no <audio> — o ADR-003 foi violado' : 'o <audio> NAO recebeu a URL de previa');
  marcar(o.duracao === 0 || o.duracao > 45,
    'a duracao nao e de previa (30 s)', `${o.duracao} s`);
}
console.log();

if (r.aGuardaRecusou !== undefined) {
  marcar(r.aGuardaRecusou === true, 'a guarda RECUSOU a previa');
}
console.log();

if (pngPath) console.log(`  captura: ${pngPath}`);
if (erros.length) {
  console.log();
  erros.slice(0, 4).forEach((e) => console.log(`  erro de console: ${String(e).slice(0, 140)}`));
}
console.log();

console.log('='.repeat(92));
console.log(falhas.length === 0
  ? 'VEREDITO: a guarda recusa a previa — o ADR-003 esta intacto na busca.'
  : `VEREDITO: ${falhas.length} verificacao(oes) REPROVAM.`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
process.exit(falhas.length === 0 ? 0 : 1);
