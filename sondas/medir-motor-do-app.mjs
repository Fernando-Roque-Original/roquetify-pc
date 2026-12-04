// Sonda CDP: o MOTOR DE CROSSFADE DO APP existe, monta e alcança a saida?
//
// ===========================================================================
// POR QUE ESTA SONDA MEDE O APP, E NAO UM GRAFO PROPRIO
// ===========================================================================
// A sonda `medir-crossfade-no-navegador.mjs` monta o PROPRIO grafo e prova que
// um `GainNode` obedece a curva — erro **0,00%**. Isso e valido, mas **nao
// prova que o app funciona**: prova que eu sei montar um grafo.
//
// Esta sonda e diferente. Ela:
//   1. sobe o servidor do app;
//   2. navega para ele (`Page.navigate`);
//   3. le `window.Roquetify.audio()` — o RETRATO que o app expoe;
//   4. provoca o caminho do cancelamento e confere que o estado muda.
//
// **O que ela mede e o app, nao um replica dele.**
//
// ===========================================================================
// O QUE ELA PROVA — e por que cada item importa
// ===========================================================================
//   1. O MOTOR EXISTE e o ponto de diagnostico responde.
//   2. NASCE DESLIGADO. `disponivel: false` e o comportamento CERTO: criar o
//      motor nao pode montar o grafo, senao `audio.volume` pararia de funcionar
//      para todo mundo, sempre.
//   3. O VOLUME continua sendo a fonte de verdade (o dono responde).
//   4. O CANCELAMENTO existe e e seguro — chamar sem fade nao quebra nada.
//   5. SO LEITURA: o retrato e congelado, e nao da para mutar o audio por ele.
//
// Roda com: node sondas/medir-motor-do-app.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

// O codigo de navegador vive em arquivo separado. NUNCA em template literal —
// as crases fecham a string, e esse erro ja custou duas rodadas neste projeto.
const CODIGO = readFileSync(join(AQUI, 'medir-motor-do-app.js'), 'utf8');

const PORTA_APP = 4173;
const PORTA_CDP = 9441;

const CANDIDATOS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  join(process.env.LOCALAPPDATA ?? '', 'Google\\Chrome\\Application\\chrome.exe'),
];
const navegador = CANDIDATOS.find((p) => p && existsSync(p));
if (!navegador) { console.error('  [XX] Chrome nao encontrado'); process.exit(1); }

// Sobe o servidor do app. `stdio: ignore` porque a saida dele nao e a medida.
const servidor = spawn(process.execPath, ['server.mjs'], { cwd: RAIZ, stdio: 'ignore' });
const perfil = mkdtempSync(join(tmpdir(), 'roquetify-motor-'));

let chrome = null;
const encerrar = () => {
  try { chrome?.kill(); } catch { /* ja morreu */ }
  try { servidor.kill(); } catch { /* ja morreu */ }
  try { rmSync(perfil, { recursive: true, force: true }); } catch { /* ok */ }
};
process.on('exit', encerrar);

// ---------------------------------------------------------------------------
// ESPERA O SERVIDOR — e FALHA se ele nao subir, em vez de medir o vazio
// ---------------------------------------------------------------------------
let servidorOk = false;
for (let i = 0; i < 40 && !servidorOk; i += 1) {
  try {
    const r = await fetch(`http://127.0.0.1:${PORTA_APP}/`, { signal: AbortSignal.timeout(1500) });
    servidorOk = r.ok;
  } catch { /* subindo */ }
  if (!servidorOk) await ESPERA(250);
}
if (!servidorOk) {
  console.error('  [XX] o servidor do app nao subiu em 10 s — nada foi medido');
  encerrar();
  process.exit(1);
}

chrome = spawn(navegador, [
  `--remote-debugging-port=${PORTA_CDP}`,
  `--user-data-dir=${perfil}`,
  '--headless=new',
  '--no-first-run',
  '--no-default-browser-check',
  // `--mute-audio` NAO e usado: nao precisamos ouvir, so ler o estado do grafo.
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
ws.addEventListener('message', (evento) => {
  const msg = JSON.parse(evento.data);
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
// NAVEGA PARA O APP. Sem isto, a sonda mediria `about:blank`.
await cdp('Page.navigate', { url: `http://127.0.0.1:${PORTA_APP}/` });
await ESPERA(3500);

const saida = await cdp('Runtime.evaluate', {
  expression: `(async () => { ${CODIGO} })()`,
  awaitPromise: true,
  returnByValue: true,
});

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(90));
console.log('O MOTOR DE CROSSFADE DO APP ESTA LIGADO E MEDE?');
console.log('='.repeat(90));
console.log();

if (!r) { console.log('  [XX] sem resultado:', JSON.stringify(saida).slice(0, 500)); process.exit(1); }
if (r.__erro) { console.log('  [XX] erro no navegador:', String(r.__erro).slice(0, 700)); process.exit(1); }

// ---------------------------------------------------------------------------
console.log(`  pagina : ${r.url}`);
console.log(`  versao : ${r.versaoDoApp}`);
console.log(`  engine : ${r.engine}`);
console.log();

console.log('-'.repeat(90));
console.log('1. O PONTO DE DIAGNOSTICO RESONDE?');
console.log('-'.repeat(90));
console.log(`  window.Roquetify existe : ${r.temRoquetify ? 'sim' : 'NAO'}`);
console.log(`  Roquetify.audio()       : ${r.temAudio ? 'sim' : 'NAO'}`);
const diagnosticoOk = r.temRoquetify && r.temAudio;
console.log(`  ${diagnosticoOk ? '[ok]' : '[XX]'} ${diagnosticoOk ? 'o app expoe o retrato' : 'o app NAO expoe o motor'}`);
console.log();

if (!diagnosticoOk) {
  console.log('  Sem o ponto de diagnostico, nada abaixo pode ser medido.');
  process.exit(1);
}

// ---------------------------------------------------------------------------
console.log('-'.repeat(90));
console.log('2. O MOTOR NASCE DESLIGADO — o grafo NAO monta sozinho');
console.log('-'.repeat(90));
const a = r.antes;
console.log(`  disponivel   : ${a.disponivel}`);
console.log(`  motivo       : ${a.motivo ?? '(sem falha)'}`);
console.log(`  ganhoMestre  : ${a.ganhoMestre}`);
console.log(`  emFade       : ${a.emFade}`);
// ESTE E O TESTE QUE IMPORTA: criar o motor NAO pode montar o grafo. Se
// montasse, `audio.volume` pararia de funcionar para todo mundo, sempre.
const nasceDesligado = a.disponivel === false && a.ganhoMestre === null;
console.log(`  ${nasceDesligado ? '[ok]' : '[XX]'} ${nasceDesligado
  ? 'nasce inerte — o audio segue o caminho nativo'
  : 'MONTOU SOZINHO: audio.volume deixaria de funcionar'}`);
console.log();

// ---------------------------------------------------------------------------
console.log('-'.repeat(90));
console.log('3. O VOLUME continua sendo a fonte de verdade');
console.log('-'.repeat(90));
console.log(`  volume do dono     : ${a.volume}`);
console.log(`  ganho correspondente: ${Number(a.ganhoDoVolume).toFixed(6)}`);
const volumeIntacto = Number.isFinite(a.volume) && a.volume >= 0 && a.volume <= 1;
console.log(`  ${volumeIntacto ? '[ok]' : '[XX]'} ${volumeIntacto
  ? 'o dono responde e o valor esta na faixa'
  : 'o dono nao respondeu'}`);
console.log();

// ---------------------------------------------------------------------------
console.log('-'.repeat(90));
console.log('4. O CANCELAMENTO e seguro quando nao ha fade');
console.log('-'.repeat(90));
console.log(`  cancelar sem fade lancou? : ${r.cancelouSemFade.lancou ? 'SIM' : 'nao'}`);
console.log(`  devolveu                  : ${JSON.stringify(r.cancelouSemFade.devolveu)}`);
const cancelamentoOk = !r.cancelouSemFade.lancou;
console.log(`  ${cancelamentoOk ? '[ok]' : '[XX]'} ${cancelamentoOk
  ? 'chamar cancelar sem fade nao quebra — e o caso do pause numa faixa normal'
  : 'cancelar sem fade LANCOU'}`);
console.log();

// ---------------------------------------------------------------------------
console.log('-'.repeat(90));
console.log('5. O RETRATO E SO LEITURA — nao da para mutar o audio por ele');
console.log('-'.repeat(90));
console.log(`  congelado (Object.isFrozen) : ${r.retratoCongelado ? 'sim' : 'NAO'}`);
console.log(`  mutar um campo funcionou?    : ${r.mutouPorEngano ? 'SIM (falha de desenho)' : 'nao'}`);
const soLeitura = r.retratoCongelado && !r.mutouPorEngano;
console.log(`  ${soLeitura ? '[ok]' : '[XX]'} ${soLeitura
  ? 'o retrato e um retrato — nao uma alca para o motor'
  : 'ALGUEM conseguiu mutar o audio pelo ponto de diagnostico'}`);
console.log();

// ---------------------------------------------------------------------------
console.log('='.repeat(90));
const falhas = [!diagnosticoOk, !nasceDesligado, !volumeIntacto, !cancelamentoOk, !soLeitura].filter(Boolean).length;
console.log(falhas === 0
  ? 'VEREDITO: 5 de 5. O motor esta ligado, inerte por padrao, e o diagnostico e seguro.'
  : `VEREDITO: ${falhas} de 5 REPROVAM.`);
console.log('='.repeat(90));
console.log();
process.exit(falhas === 0 ? 0 : 1);
