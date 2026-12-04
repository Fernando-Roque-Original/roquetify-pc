// Sonda CDP: o APP toca uma musica de verdade, do inicio ao fim?
//
// ===========================================================================
// POR QUE ESTA SONDA E DIFERENTE DAS OUTRAS
// ===========================================================================
// As outras apontam o `<audio>` para uma rota e medem o elemento. **Esta toca o
// app inteiro** — catalogo, fila, interface, volume, fim de faixa.
//
// E onde aparecem os defeitos que `node --check` NAO pega. MEDIDO hoje: eu
// escrevi `musicService.resolve(...)` — que **nao existe** — e o `node --check`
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
const CODIGO = readFileSync(join(AQUI, 'medir-app-tocando.js'), 'utf8');

const PORTA_APP = 4173;
const PORTA_CDP = 9461;

const CANDIDATOS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  join(process.env.LOCALAPPDATA ?? '', 'Google\\Chrome\\Application\\chrome.exe'),
];
const navegador = CANDIDATOS.find((p) => p && existsSync(p));
if (!navegador) { console.error('  [XX] Chrome nao encontrado'); process.exit(1); }

const servidor = spawn(process.execPath, ['server.mjs'], { cwd: RAIZ, stdio: 'ignore' });
const perfil = mkdtempSync(join(tmpdir(), 'roquetify-toca-'));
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
// ERROS DE CONSOLE. O `ReferenceError` do `musicService` apareceria aqui — e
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
console.log('O APP TOCA UMA MUSICA DE VERDADE, DO INICIO AO FIM?');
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
console.log(`  faixa  : ${r.faixa ?? '(nenhuma)'}   escopo: ${r.escopo ?? '?'}`);
console.log();

console.log('-'.repeat(92));
console.log('1. O APP ABRIU SEM ERRO DE CONSOLE?');
console.log('-'.repeat(92));
// ESTE E O TESTE DO `ReferenceError`. Se `musicService` nao existisse, a
// excecao apareceria aqui — e so aqui.
const semErros = (r.erros ?? []).length === 0;
marcar(semErros, semErros ? 'nenhuma excecao nao tratada' : `${r.erros.length} erro(s) no console`);
if (!semErros) (r.erros ?? []).slice(0, 5).forEach((e) => console.log(`        ${String(e).slice(0, 150)}`));
console.log();

console.log('-'.repeat(92));
console.log('2. O CATALOGO E A FILA MONTARAM?');
console.log('-'.repeat(92));
marcar(Boolean(r.catalogo?.achou), `cartoes encontrados: ${r.catalogo?.cartoes ?? 0}`);
console.log();

console.log('-'.repeat(92));
console.log('3. A FAIXA TOCA DE VERDADE?');
console.log('-'.repeat(92));
marcar(Boolean(r.tocou), r.tocou ? `duracao ${Number(r.duracao).toFixed(1)} s` : (r.motivo ?? 'nao tocou'));
if (r.tocou) {
  const avancou = r.avancou.para > r.avancou.de;
  marcar(avancou, `currentTime ${r.avancou.de.toFixed(2)} -> ${r.avancou.para.toFixed(2)} s`);
}
console.log();

console.log('-'.repeat(92));
console.log('4. O VOLUME RESPONDE PELO DONO?');
console.log('-'.repeat(92));
if (r.volume) {
  console.log(`  antes : ${r.volume.antes}   depois : ${r.volume.depois}   ganho : ${Number(r.volume.ganhoDepois).toFixed(6)}`);
  marcar(r.volume.mudou, 'o dono respondeu a mudanca do slider');
  // A curva de 60 dB: 0,5 -> 10^(-30/20) = 0,031623
  const esperado = Math.pow(10, (-60 * (1 - 0.5)) / 20);
  const perto = Math.abs(r.volume.ganhoDepois - esperado) < 0.005;
  marcar(perto, `o ganho segue a curva de 60 dB`, `esperado ${esperado.toFixed(6)}`);
} else {
  console.log('  [--] sem barra de volume para medir');
}
console.log();

console.log('-'.repeat(92));
console.log('5. O CROSSFADE ESTA INERTE?  (a prova de que nada mudou)');
console.log('-'.repeat(92));
if (r.crossfadeInerte) {
  const c = r.crossfadeInerte;
  console.log(`  disponivel : ${c.disponivel}   ganhoMestre : ${c.ganhoMestre}   emFade : ${c.emFade}`);
  marcar(c.disponivel === false && c.ganhoMestre === null,
    'o grafo NAO montou — o audio segue o caminho nativo');
  marcar(c.volumeAindaVale, 'e `audio.volume` ainda reflete o que o usuario escolheu');
}
console.log();

console.log('-'.repeat(92));
console.log('6. A FAIXA TERMINA?');
console.log('-'.repeat(92));
if (r.fim) {
  console.log(`  chegou ao fim : ${r.fim.chegouAoFim}   ended : ${r.fim.ended}   currentTime : ${Number(r.fim.currentTimeFinal).toFixed(2)}`);
  marcar(Boolean(r.fim.chegouAoFim), 'a faixa chegou ao fim');
  // =========================================================================
  // O AVANCO DA FILA E **NAO MEDIDO** — e a sonda diz isso
  // =========================================================================
  // MEDIDO: `currentTrack` so e definido pelo `playTrack` (`app.js:2767`), e
  // esta sonda aponta o `audio.src` DIRETO. O `handleTrackEnded` sai na
  // primeira guarda (`if (!currentTrack ...) return`) — **corretamente**.
  //
  // A primeira versao desta sonda reprovava o app por isso, e a reprovacao era
  // **do instrumento**. Medir o avanco exige tocar pelo `playTrack` — fica
  // registrado como nao medido em vez de virar um falso defeito.
  console.log();
  console.log('  [--] o avanco da fila NAO FOI MEDIDO:');
  console.log('       a sonda aponta o `audio.src` direto, entao `currentTrack` fica null');
  console.log('       e o `handleTrackEnded` sai na guarda — corretamente.');
  console.log('       Medir isso exige o caminho do `playTrack` (a fila do app).');
}
console.log();

console.log('='.repeat(92));
console.log(falhas.length === 0
  ? 'VEREDITO: o app toca, do inicio ao fim, sem erro.'
  : `VEREDITO: ${falhas.length} verificacao(oes) REPROVAM.`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
process.exit(falhas.length === 0 ? 0 : 1);
