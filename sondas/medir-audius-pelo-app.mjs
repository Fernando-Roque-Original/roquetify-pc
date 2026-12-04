// Sonda CDP: tocar do AUDIUS pelo caminho do app (clique em "Ouvir" na busca).
//
// ===========================================================================
// O QUE JA FOI PROVADO
// ===========================================================================
//   - o Audius entrega **320 kbps**: 25.251.020 B / 631 s e 98.151.500 B / 2454 s
//   - a faixa TOCA no `<audio>`: readyState 4, duracao 631,2 s, currentTime andou
//
// **Mas eu apontei o `<audio>` a mao.** O caminho do USUARIO e: busca, acha,
// clica em "Ouvir".
//
// **Esta sonda faz exatamente isso** — e le o que o app guardou.
//
// Roda com: node sondas/medir-audius-pelo-app.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CODIGO = readFileSync(join(AQUI, 'medir-audius-pelo-app.js'), 'utf8');
const PORTA_APP = 4173;
const PORTA_CDP = 9621;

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

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-audius-'));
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
    pngPath = join(AQUI, 'audius-pelo-app.png');
    writeFileSync(pngPath, Buffer.from(shot.data, 'base64'));
  }
} catch { /* sem captura */ }

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(92));
console.log('TOCAR DO AUDIUS PELO CAMINHO DO APP   (busca, acha, clica em "Ouvir")');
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
console.log(`  storage limpo: ${r.chavesAntes ? `(antes tinha ${r.chavesAntes.length} chave(s))` : ''}`);
console.log();

console.log('-'.repeat(92));
console.log('1. A BUSCA — esperando CONTEUDO, nao elemento');
console.log('-'.repeat(92));
console.log(`  campo            : #${r.campoDeBusca?.id ?? 'search-input'}`);
console.log(`  <article> na tela: ${r.totalDeArticle ?? 0}   (com botao "Ouvir": ${r.comBotaoOuvir ?? 0})`);
marcar(r.temResultadoDeVerdade === true, 'a busca devolveu um RESULTADO de verdade (texto + botao)');
console.log();

if (!r.temResultadoDeVerdade) {
  console.log('-'.repeat(92));
  console.log('O QUE A TELA TINHA — a prova, nao a acusacao');
  console.log('-'.repeat(92));
  for (const c of (r.oQueATelaTinha ?? [])) {
    console.log(`  texto  : "${c.texto}"`);
    console.log(`  botoes : ${c.botoes.join(', ') || '(nenhum)'}`);
  }
  console.log();
}

console.log('-'.repeat(92));
console.log('2. ACHOU UM RESULTADO DO AUDIUS?');
console.log('-'.repeat(92));
console.log(`  nos cards da amostra : ${r.achouNosCards ?? false}`);
if (r.botoesVerTudo) console.log(`  botoes "Ver tudo"    : ${r.botoesVerTudo.join('  ') || '(nenhum)'}`);
if (r.cardsDepoisDoVerTudo !== undefined) console.log(`  cards apos "Ver tudo": ${r.cardsDepoisDoVerTudo}`);
console.log(`  achou depois         : ${r.achouDepoisDoVerTudo ?? '(nao tentou)'}`);
if (r.faixaDoAudius) console.log(`  faixa do Audius      : ${r.faixaDoAudius}`);
if (r.fontesNaTela) console.log(`  fontes na amostra    : ${Object.entries(r.fontesNaTela).map(([f, n]) => `${f}(${n})`).join(' ')}`);
if (r.textosNaTela?.length) {
  console.log('  o que a tela tinha:');
  r.textosNaTela.forEach((t, i) => console.log(`    ${i + 1}. ${t}`));
}
if (r.htmlDeUmCard) {
  console.log();
  console.log('  HTML de um card — onde a fonte mora:');
  console.log(`    ${r.htmlDeUmCard.slice(0, 400)}`);
}
marcar(r.achouNosCards === true || r.achouDepoisDoVerTudo === true, 'a busca mostrou um resultado do Audius');
console.log();

if (r.tocou) {
  console.log('-'.repeat(92));
  console.log('3. TOCOU PELO BOTAO?');
  console.log('-'.repeat(92));
  console.log(`  botao clicado : ${r.botao}`);
  console.log(`  carregou      : ${r.tocou.carregou}`);
  console.log(`  duracao lida  : ${r.tocou.duracao} s`);
  console.log(`  currentTime   : ${r.tocou.currentTime} s`);
  console.log(`  erro de midia : ${r.tocou.erroDeMidia ?? '(nenhum)'}`);
  console.log(`  src final     : ${r.srcFinal}`);
  console.log();
  marcar(r.tocou.carregou === true, 'carregou pelo botao "Ouvir"');
  // **A PROVA DE QUE TOCA: o currentTime ANDA.**
  marcar(r.tocou.oAudioANDOU === true,
    r.tocou.oAudioANDOU ? 'o `currentTime` AVANCOU — esta tocando' : 'o `currentTime` NAO andou');
  marcar(!r.tocou.erroDeMidia, r.tocou.erroDeMidia ? `erro de midia ${r.tocou.erroDeMidia}` : 'nenhum erro de midia');
  console.log();
}

if (r.retrato) {
  console.log(`  crossfade: disponivel=${r.retrato.disponivel} mestre=${r.retrato.ganhoMestre}`);
}
if (pngPath) console.log(`  captura: ${pngPath}`);
if (erros.length) {
  console.log();
  erros.slice(0, 4).forEach((e) => console.log(`  erro de console: ${String(e).slice(0, 150)}`));
}
console.log();

console.log('='.repeat(92));
console.log(falhas.length === 0
  ? 'VEREDITO: o Audius toca pelo caminho do app.'
  : `VEREDITO: ${falhas.length} verificacao(oes) REPROVAM.`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
process.exit(falhas.length === 0 ? 0 : 1);
