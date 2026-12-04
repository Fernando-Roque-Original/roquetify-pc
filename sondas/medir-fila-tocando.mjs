// Sonda CDP: A FILA AVANCA SOZINHA, PELO CAMINHO DO USUARIO?
//
// ===========================================================================
// POR QUE ESTA SONDA E DIFERENTE DAS OUTRAS
// ===========================================================================
// As outras apontam o `<audio>` para uma rota e medem o elemento. **Esta toca o
// app inteiro** â€” catalogo, fila, interface, volume, fim de faixa.
//
// E onde aparecem os defeitos que `node --check` NAO pega. MEDIDO hoje: eu
// escrevi `musicService.resolve(...)` â€” que **nao existe** â€” e o `node --check`
// passou, porque e sintaxe valida. Seria `ReferenceError` so quando a janela
// abrisse. **E o defeito que o ADR-004 descreve.**
//
// Roda com: node sondas/medir-app-tocando.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

// O codigo de navegador vive em arquivo separado. NUNCA em template literal.
const CODIGO = readFileSync(join(AQUI, 'medir-fila-tocando.js'), 'utf8');

const PORTA_APP = 4173;
const PORTA_CDP = 9471;

const CANDIDATOS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  join(process.env.LOCALAPPDATA ?? '', 'Google\\Chrome\\Application\\chrome.exe'),
];
const navegador = CANDIDATOS.find((p) => p && existsSync(p));
if (!navegador) { console.error('  [XX] Chrome nao encontrado'); process.exit(1); }

const servidor = spawn(process.execPath, ['server.mjs'], { cwd: RAIZ, stdio: 'ignore' });
const perfil = mkdtempSync(join(tmpdir(), 'roquetify-fila-'));
let chrome = null;
const encerrar = () => {
  try { chrome?.kill(); } catch { /* ja morreu */ }
  try { servidor.kill(); } catch { /* ja morreu */ }
  try { rmSync(perfil, { recursive: true, force: true }); } catch { /* ok */ }
};
process.on('exit', encerrar);

let servidorOk = false;
for (let i = 0; i < 40 && !servidorOk; i += 1) {
  try { servidorOk = (await fetch(`http://127.0.0.1:${PORTA_APP}/`, { signal: AbortSignal.timeout(1500) })).ok; } catch { /* subindo */ }
  if (!servidorOk) await ESPERA(250);
}
if (!servidorOk) { console.error('  [XX] o servidor do app nao subiu'); encerrar(); process.exit(1); }

chrome = spawn(navegador, [
  `--remote-debugging-port=${PORTA_CDP}`,
  `--user-data-dir=${perfil}`,
  '--headless=new',
  '--no-first-run',
  '--autoplay-policy=no-user-gesture-required',
  'about:blank',
], { stdio: 'ignore' });

async function pegarAlvo(tentativas = 60) {
  for (let i = 0; i < tentativas; i += 1) {
    try {
      const alvos = await (await fetch(`http://127.0.0.1:${PORTA_CDP}/json/list`)).json();
      const pagina = alvos.find((a) => a.type === 'page' && a.webSocketDebuggerUrl);
      if (pagina) return pagina;
    } catch { /* ainda subindo */ }
    await ESPERA(250);
  }
  return null;
}

const alvo = await pegarAlvo();
if (!alvo) { console.error('  [XX] nenhuma pagina CDP'); encerrar(); process.exit(1); }

const ws = new WebSocket(alvo.webSocketDebuggerUrl);
await new Promise((ok, falha) => { ws.onopen = ok; ws.onerror = () => falha(new Error('ws falhou')); });

let proximo = 1;
const pendentes = new Map();
// ERROS DE CONSOLE. O `ReferenceError` do `musicService` apareceria aqui â€” e
// **so** aqui, porque a sintaxe e valida.
const errosDeConsole = [];
ws.addEventListener('message', (evento) => {
  const msg = JSON.parse(evento.data);
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params?.exceptionDetails;
    errosDeConsole.push(d?.exception?.description ?? d?.text ?? 'excecao sem descricao');
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
    errosDeConsole.push(msg.params.args?.map((a) => a.value ?? a.description).join(' ') ?? 'console.error');
  }
  if (msg.id && pendentes.has(msg.id)) {
    const { resolver, rejeitar } = pendentes.get(msg.id);
    pendentes.delete(msg.id);
    if (msg.error) rejeitar(new Error(msg.error.message));
    else resolver(msg.result);
  }
});
const cdp = (metodo, params = {}) => new Promise((resolver, rejeitar) => {
  const id = proximo++;
  pendentes.set(id, { resolver, rejeitar });
  ws.send(JSON.stringify({ id, method: metodo, params }));
});

await cdp('Runtime.enable');
await cdp('Page.enable');
await cdp('Page.navigate', { url: `http://127.0.0.1:${PORTA_APP}/` });
// O app resolve o catalogo de forma assincrona; 4 s cobrem a abertura.
await ESPERA(4000);

const saida = await cdp('Runtime.evaluate', {
  expression: `(async () => { ${CODIGO} })()`,
  awaitPromise: true,
  returnByValue: true,
  timeout: 180000,
});

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(92));
console.log('A FILA AVANCA SOZINHA, PELO CAMINHO DO USUARIO?');
console.log('='.repeat(92));
console.log();

if (!r) { console.log('  [XX] sem resultado:', JSON.stringify(saida).slice(0, 500)); process.exit(1); }
if (r.__erro) { console.log('  [XX] erro no navegador:', String(r.__erro).slice(0, 700)); process.exit(1); }

const falhas = [];
const marcar = (ok, texto, detalhe = '') => {
  console.log(`  ${ok ? '[ok]' : '[XX]'} ${texto}${detalhe ? `   ${detalhe}` : ''}`);
  if (!ok) falhas.push(texto);
};
// ---------------------------------------------------------------------------
console.log(`  pagina : ${r.url}`);
console.log(`  cartoes: ${r.cartoes ?? 0}   botao: ${r.primeiroBotao ?? '?'}`);
console.log();

console.log('-'.repeat(92));
console.log('1. O CLIQUE EM "OUVIR" TOCA?  (o caminho do usuario)');
console.log('-'.repeat(92));
// Este e o caminho que `createPlayButton` monta (`app.js:951-956`): o clique
// chama `playTrack(item, visiblePlayableTracks)` — e a partir dai o app INTEIRO
// funciona (currentTrack, queueTracks, ended, antecipacao).
marcar(Boolean(r.tocou), r.tocou
  ? `tocou — duracao ${Number(r.duracao).toFixed(1)} s`
  : 'NAO tocou');
if (r.fonte) console.log(`        fonte: ${r.fonte}`);
if (!r.tocou && r.motivos?.length) r.motivos.forEach((m) => console.log(`        ${m}`));
console.log();

if (!r.tocou) {
  console.log('='.repeat(92));
  console.log('VEREDITO: o clique nao tocou — nada abaixo pode ser medido.');
  console.log('='.repeat(92));
  console.log();
  process.exit(1);
}

console.log('-'.repeat(92));
console.log('2. A FAIXA TERMINA E A FILA AVANCA SOZINHA?');
console.log('-'.repeat(92));
// ESTE E O TESTE QUE A SONDA ANTERIOR NAO PODE FAZER.
// La, o `audio.src` era apontado direto e o `currentTrack` ficava null — o
// `handleTrackEnded` saia na guarda (`app.js:3004`), corretamente. Aqui o
// `playTrack` rodou, entao a fila do app CONHECE a faixa.
if (r.fila) {
  const f = r.fila;
  console.log(`  terminou a atual : ${f.terminouAAtual}`);
  console.log(`  src mudou        : ${f.srcMudou}`);
  console.log(`  posicao          : ${Number(f.posicaoNoFim).toFixed(1)} s -> ${Number(f.posicaoDepois).toFixed(1)} s`);
  console.log(`  nova duracao     : ${f.novaDuracao === null ? '?' : Number(f.novaDuracao).toFixed(1) + ' s'}`);
  console.log();
  marcar(Boolean(f.terminouAAtual), 'a faixa chegou ao fim (o `ended` disparou)');
  marcar(Boolean(f.avancou), f.avancou
    ? 'a fila avancou sozinha — o app trocou de faixa'
    : 'a fila NAO avancou depois do fim');
  marcar(Boolean(f.tocouDeNovo), f.tocouDeNovo
    ? 'e a proxima esta tocando'
    : 'a proxima NAO esta tocando');
}
console.log();

console.log('-'.repeat(92));
console.log('3. O CROSSFADE CONTINUA INERTE?  (a prova de que nada mudou)');
console.log('-'.repeat(92));
if (r.crossfade) {
  console.log(`  disponivel : ${r.crossfade.disponivel}   ganhoMestre : ${r.crossfade.ganhoMestre}   emFade : ${r.crossfade.emFade}`);
  marcar(r.crossfade.disponivel === false && r.crossfade.ganhoMestre === null,
    'o grafo NAO montou — o audio segue o caminho nativo');
}
console.log();

console.log('-'.repeat(92));
console.log('4. O APP FICOU SEM SOM DEPOIS DA TROCA?');
console.log('-'.repeat(92));
if (r.tempoDeTroca) {
  marcar(!r.tempoDeTroca.ficouSemSom, r.tempoDeTroca.ficouSemSom
    ? 'o app ficou PAUSADO depois de trocar de faixa'
    : 'o app continua tocando depois da troca');
}
console.log();

if (r.erros?.length) {
  console.log('-'.repeat(92));
  console.log('ERROS DE CONSOLE');
  console.log('-'.repeat(92));
  r.erros.slice(0, 6).forEach((e) => console.log(`  ${String(e).slice(0, 160)}`));
  console.log();
}

console.log('='.repeat(92));
console.log(falhas.length === 0
  ? 'VEREDITO: o clique toca, a faixa termina e a fila avanca sozinha.'
  : `VEREDITO: ${falhas.length} verificacao(oes) REPROVAM.`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
process.exit(falhas.length === 0 ? 0 : 1);