// Sonda CDP: a faixa TERMINA na reproducao — o `ended` no fim do arquivo?
//
// ===========================================================================
// A LACUNA — e por que as sondas anteriores NAO a fecham
// ===========================================================================
// O `P0 evidencia` pedia *"reproducao/seek/EOF ate o fim"*. Ja estao fechados:
//
//   - EOF do ARQUIVO       -> prova tripla (bytes, container, catalogo)
//   - seek da FONTE        -> HTTP 206, offset exato
//   - seek na REPRODUCAO   -> erro de 0,020 s
//
// **Falta o EOF NA REPRODUCAO** — a faixa tocar ate o fim e o `ended` disparar.
//
// As sondas existentes NAO podem fechar isto:
//
//   1. A `medir-fila-tocando` **pula para perto do fim** com um seek antes de
//      esperar o `ended`. **Pular nao e tocar ate o fim.** Um defeito que vive
//      nos ultimos segundos — buffer que nao completa, decodificador que para —
//      seria perdido.
//
//   2. A `medir-app-tocando` consulta `audio.ended` como PROPRIEDADE. E
//      **MEDIDO hoje:** `ended` e um EVENTO — quando a proxima faixa comeca, a
//      propriedade volta a `false`. Dependendo do momento da leitura, o
//      resultado muda.
//
// **Esta sonda toca a faixa INTEIRA, do zero, sem seek** — e ouve o EVENTO.
//
// Roda com: node sondas/medir-eof-na-reproducao.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CODIGO = readFileSync(join(AQUI, 'medir-eof-na-reproducao.js'), 'utf8');

const PORTA_APP = 4173;
const PORTA_CDP = 9501;

const CANDIDATOS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  join(process.env.LOCALAPPDATA ?? '', 'Google\\Chrome\\Application\\chrome.exe'),
];
const navegador = CANDIDATOS.find((p) => p && existsSync(p));
if (!navegador) { console.error('  [XX] Chrome nao encontrado'); process.exit(1); }

// ===========================================================================
// O SERVIDOR: SO SOBE SE A PORTA ESTIVER LIVRE — a licao de 20/10/2026
// ===========================================================================
// MEDIDO hoje: declarei *"a correcao nao pegou"* quando o servidor novo **nunca
// tinha subido** — `EADDRINUSE`, e o "no ar" era o processo ANTIGO.
//
// **"Esta no ar" nao diz QUAL processo esta no ar.**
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
  if (!ok) { console.error('  [XX] o servidor nao subiu E nao havia um na porta'); try { servidor.kill(); } catch { /* ok */ } process.exit(1); }
}

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-eof-'));
let chrome = null;
const encerrar = () => {
  try { chrome?.kill(); } catch { /* ja morreu */ }
  try { servidor?.kill(); } catch { /* ja morreu */ }
  try { rmSync(perfil, { recursive: true, force: true }); } catch { /* ok */ }
};
process.on('exit', encerrar);

chrome = spawn(navegador, [
  `--remote-debugging-port=${PORTA_CDP}`,
  `--user-data-dir=${perfil}`,
  '--headless=new',
  '--no-first-run',
  // O audio precisa poder TOCAR: sem isto o contexto fica suspenso e o
  // `currentTime` nunca avanca — a sonda mediria o vazio.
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
const errosDeConsole = [];
ws.addEventListener('message', (evento) => {
  const msg = JSON.parse(evento.data);
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params?.exceptionDetails;
    errosDeConsole.push(d?.exception?.description ?? d?.text ?? 'excecao');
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
await ESPERA(4000);

const saida = await cdp('Runtime.evaluate', {
  expression: `(async () => { ${CODIGO} })()`,
  awaitPromise: true,
  returnByValue: true,
  // A faixa toca inteira — 200 s + folga. O teto do CDP tem de cobrir.
  timeout: 400000,
});

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(92));
console.log('A FAIXA TERMINA NA REPRODUCAO?  (o `ended` no fim, sem pular)');
console.log('='.repeat(92));
console.log();

if (!r) { console.log('  [XX] sem resultado:', JSON.stringify(saida).slice(0, 500)); process.exit(1); }
if (r.__erro) { console.log('  [XX] erro no navegador:', String(r.__erro).slice(0, 700)); process.exit(1); }

const falhas = [];
const marcar = (ok, texto, detalhe = '') => {
  console.log(`  ${ok ? '[ok]' : '[XX]'} ${texto}${detalhe ? `   ${detalhe}` : ''}`);
  if (!ok) falhas.push(texto);
};

console.log(`  servidor : ${jaHavia ? 'ja estava no ar (a sonda NAO subiu um novo)' : 'a sonda subiu e confirmou'}`);
console.log(`  faixa    : ${r.faixa ?? '?'}   escopo: ${r.escopo ?? '?'}`);
console.log();

console.log('-'.repeat(92));
console.log('1. A FAIXA CARREGOU E TEM DURACAO?');
console.log('-'.repeat(92));
const temDuracao = Number.isFinite(r.duracao) && r.duracao > 0;
console.log(`  duracao : ${r.duracao ?? '?'} s`);
if (r.motivo) console.log(`  motivo  : ${r.motivo}`);
marcar(temDuracao, 'a faixa declarou duracao');
console.log();

console.log('-'.repeat(92));
console.log('2. O EVENTO `ended` DISPAROU?  (o teste do EOF na reproducao)');
console.log('-'.repeat(92));
// ESTE E O TESTE. Ele ouve o EVENTO, nao consulta a propriedade — porque
// `audio.ended` volta a `false` quando a proxima faixa comeca.
if (r.fim) {
  console.log(`  evento disparou   : ${r.fim.eventoDisparou}   (${r.fim.quantasVezes}x)`);
  console.log(`  propriedade ended : ${r.fim.propriedadeEnded}`);
  console.log(`  currentTime final : ${Number(r.fim.currentTime).toFixed(2)} s`);
  console.log(`  duracao declarada : ${Number(r.fim.duracao).toFixed(2)} s`);
  console.log(`  diferenca         : ${Number(r.fim.diferenca).toFixed(2)} s`);
  console.log(`  tempo ate o fim   : ${((r.msAteOFim ?? 0) / 1000).toFixed(1)} s`);
  if (r.fim.erroDeMidia) console.log(`  ERRO DE MIDIA     : codigo ${r.fim.erroDeMidia}`);
  if (r.fim.erroCapturado) console.log(`  erro capturado    : ${r.fim.erroCapturado}`);
  console.log();

  marcar(Boolean(r.fim.eventoDisparou), 'o evento `ended` disparou — a faixa TERMINOU');
  marcar(!r.fim.erroDeMidia, r.fim.erroDeMidia ? `erro de midia ${r.fim.erroDeMidia}` : 'nenhum erro de midia');
  // A DIFERENCA e o que separa "terminou" de "cortou": um `ended` que chega
  // muito antes do fim e um CORTE, nao um fim.
  const perto = Number(r.fim.diferenca) < 2.0;
  marcar(perto, perto
    ? `a posicao final esta a ${Number(r.fim.diferenca).toFixed(2)} s da duracao — fim real`
    : `a posicao final ficou ${Number(r.fim.diferenca).toFixed(2)} s da duracao — PODE SER CORTE`);
  if (r.razaoFinal !== null && r.razaoFinal !== undefined) {
    console.log(`  razao final       : ${(r.razaoFinal * 100).toFixed(1)}% da duracao`);
  }
}
console.log();

console.log('-'.repeat(92));
console.log('3. O APP SOBREVIVE AO FIM?');
console.log('-'.repeat(92));
if (r.depoisDoFim) {
  console.log(`  readyState : ${r.depoisDoFim.readyState}`);
  console.log(`  pausado    : ${r.depoisDoFim.paused}`);
  console.log(`  src mudou  : ${r.depoisDoFim.srcMudou}`);
  marcar(r.depoisDoFim.readyState >= 1, 'o elemento continua em estado valido depois do fim');
}
console.log();

console.log('-'.repeat(92));
console.log('4. O CROSSFADE NAO MEXEU EM NADA?');
console.log('-'.repeat(92));
if (r.crossfade) {
  console.log(`  disponivel : ${r.crossfade.disponivel}   ganhoMestre : ${r.crossfade.ganhoMestre}   emFade : ${r.crossfade.emFade}`);
  marcar(r.crossfade.disponivel === false && r.crossfade.ganhoMestre === null,
    'o grafo NAO montou — o audio segue o caminho nativo');
}
console.log();

if (errosDeConsole.length) {
  console.log('-'.repeat(92));
  console.log('ERROS DE CONSOLE');
  console.log('-'.repeat(92));
  errosDeConsole.slice(0, 5).forEach((e) => console.log(`  ${String(e).slice(0, 160)}`));
  console.log();
}

console.log('='.repeat(92));
console.log(falhas.length === 0
  ? 'VEREDITO: a faixa toca ATE O FIM, o `ended` dispara, e a posicao final bate com a duracao.'
  : `VEREDITO: ${falhas.length} verificacao(oes) REPROVAM.`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
process.exit(falhas.length === 0 ? 0 : 1);
