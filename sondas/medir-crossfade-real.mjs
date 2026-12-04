// Sonda CDP: o CROSSFADE liga de verdade no app — o grafo monta e o fade roda?
//
// ===========================================================================
// O QUE ESTA SONDA MEDE — e por que ela e a que faltava
// ===========================================================================
// Seis modulos, 136 testes, o motor ligado ao app, o controle na interface — e
// **o grafo nunca montou em producao**. Tudo o que se mediu ate agora foi o
// estado INERTE (`disponivel: false`, `ganhoMestre: null`).
//
// **Esta sonda faz o crossfade ACONTECER**, pelo caminho do usuario: liga no
// `<select>`, clica em "Ouvir", pula para perto do fim, e le os ganhos dos dois
// nos enquanto o fade roda.
//
// **Os tres desfechos possiveis, e nenhum e "nao medido":**
//
//   - o grafo monta e o fade roda    -> a prova que faltava;
//   - o grafo NAO monta              -> o `motivo` do motor diz por que;
//   - o grafo monta e o fade nao roda -> a antecipacao ou a janela falhou.
//
// Roda com: node sondas/medir-crossfade-real.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CODIGO = readFileSync(join(AQUI, 'medir-crossfade-real.js'), 'utf8');

const PORTA_APP = 4173;
const PORTA_CDP = 9511;

const CANDIDATOS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  join(process.env.LOCALAPPDATA ?? '', 'Google\\Chrome\\Application\\chrome.exe'),
];
const navegador = CANDIDATOS.find((p) => p && existsSync(p));
if (!navegador) { console.error('  [XX] Chrome nao encontrado'); process.exit(1); }

// O servidor: so sobe se a porta estiver livre — a licao de 20/10/2026.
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

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-xfade-'));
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
  // O audio precisa poder TOCAR: sem isto o contexto fica suspenso, o
  // `AudioContext` nasce `suspended`, e o fade nao avanca.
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
  timeout: 240000,
});

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(92));
console.log('O CROSSFADE LIGA DE VERDADE?  (o grafo monta e o fade roda)');
console.log('='.repeat(92));
console.log();

if (!r) { console.log('  [XX] sem resultado:', JSON.stringify(saida).slice(0, 600)); process.exit(1); }
if (r.__erro) { console.log('  [XX] erro no navegador:', String(r.__erro).slice(0, 800)); process.exit(1); }

const falhas = [];
const marcar = (ok, texto, detalhe = '') => {
  console.log(`  ${ok ? '[ok]' : '[XX]'} ${texto}${detalhe ? `   ${detalhe}` : ''}`);
  if (!ok) falhas.push(texto);
};

console.log(`  servidor : ${jaHavia ? 'ja estava no ar (a sonda NAO subiu um novo)' : 'a sonda subiu e confirmou'}`);
console.log();

console.log('-'.repeat(92));
console.log('1. O CONTROLE EXISTE E LIGA?');
console.log('-'.repeat(92));
console.log(`  opcoes do seletor : ${(r.opcoes ?? []).join(' · ') || '(nenhuma)'}`);
console.log(`  valor inicial     : ${r.valorInicial}`);
console.log(`  depois de ligar   : ${r.valorDepoisDeLigar}`);
console.log(`  gravado           : ${JSON.stringify(r.persistido)}`);
marcar(r.tinhaSeletor === true, 'o controle do crossfade esta na interface');
marcar(r.valorDepoisDeLigar === '8', 'o seletor aceitou 8 s');
marcar(r.persistido?.segundos === 8, 'a preferencia foi GRAVADA com 8 s');
console.log();

console.log('-'.repeat(92));
console.log('2. A FAIXA TOCA PELO BOTAO?');
console.log('-'.repeat(92));
console.log(`  tocou     : ${r.tocou}`);
console.log(`  duracao   : ${r.duracao ?? '?'} s`);
console.log(`  fonte     : ${r.fonteInicial ?? '?'}`);
if (r.motivo) console.log(`  motivo    : ${r.motivo}`);
marcar(Boolean(r.tocou), 'a faixa tocou pelo caminho do usuario');
console.log();

console.log('-'.repeat(92));
console.log('3. O GRAFO MONTou?  (a pergunta que nunca foi respondida)');
console.log('-'.repeat(92));
if (r.retratoAposMontar) {
  console.log(`  montou        : ${r.montou}`);
  console.log(`  disponivel    : ${r.retratoAposMontar.disponivel}`);
  console.log(`  motivo        : ${r.retratoAposMontar.motivo ?? '(sem falha)'}`);
  console.log(`  ganhoMestre   : ${r.retratoAposMontar.ganhoMestre}`);
  console.log(`  saida         : ${JSON.stringify(r.retratoAposMontar.saida)}`);
  console.log(`  vol ainda vale: ${r.retratoAposMontar.volume}`);
  marcar(r.retratoAposMontar.disponivel === true,
    r.retratoAposMontar.disponivel ? 'o grafo do Web Audio MONTou'
      : `o grafo NAO montou — motivo: ${r.retratoAposMontar.motivo ?? '(nao informado)'}`);
  // O mestre NUNCA pode nascer em 0: seria silencio absoluto sem erro.
  marcar(r.retratoAposMontar.ganhoMestre === 1 || r.retratoAposMontar.ganhoMestre === null,
    `o mestre esta em ${r.retratoAposMontar.ganhoMestre} (1 = cheio, null = nao montou)`);
}
console.log();

console.log('-'.repeat(92));
console.log('4. O FADE RODOU?  (as amostras dos dois ganhos)');
console.log('-'.repeat(92));
const amostras = (r.amostras ?? []).filter((s) => s.a !== null || s.b !== null);
console.log(`  amostras com ganho : ${amostras.length}`);
if (amostras.length) {
  console.log();
  console.log('    t(s)     ganhoA   ganhoB   emFade  concluido');
  for (const s of amostras.slice(0, 14)) {
    console.log(`    ${String(s.t).padStart(6)}   ${String(s.a).padStart(6)}   ${String(s.b).padStart(6)}   ${String(s.emFade).padEnd(6)}  ${s.concluido}`);
  }
  if (amostras.length > 14) console.log(`    ... e mais ${amostras.length - 14} amostra(s)`);
}
console.log();
marcar(amostras.length > 0, 'o fade produziu ganhos observaveis');
console.log();

console.log('-'.repeat(92));
console.log('5. A CURVA E EQUAL-POWER?  (a soma das potencias fica em 1)');
console.log('-'.repeat(92));
if (r.potencia?.length) {
  console.log(`  amostras com os DOIS ganhos : ${r.potencia.length}`);
  console.log(`  soma minima : ${Number(r.potenciaMin).toFixed(4)}`);
  console.log(`  soma maxima : ${Number(r.potenciaMax).toFixed(4)}`);
  // sqrt(x)^2 + sqrt(1-x)^2 = 1. Um desvio grande significa curva errada.
  const perto = r.potenciaMin > 0.9 && r.potenciaMax < 1.1;
  marcar(perto, perto
    ? 'a potencia combinada fica em ~1 — a curva equal-power esta certa'
    : `a potencia saiu de 1 (${Number(r.potenciaMin).toFixed(3)} a ${Number(r.potenciaMax).toFixed(3)})`);
} else {
  console.log('  [--] o fade nao chegou a ter os DOIS ganhos ativos');
}
console.log();

console.log('-'.repeat(92));
console.log('6. `audio.volume` PAROU DE TER EFEITO?  (a consequencia real)');
console.log('-'.repeat(92));
console.log(`  escrever 0.123 pegou? : ${r.volumeAindaFunciona}`);
// Depois do `createMediaElementSource`, o audio sai pela AudioContext. Se
// escrever em `audio.volume` NAO pega, e a prova de que o grafo assumiu.
console.log(`  ${r.volumeAindaFunciona ? '[--] o elemento ainda aceita volume (o grafo pode nao ter assumido)' : '[ok] o elemento NAO aceita mais volume — o grafo assumiu a saida'}`);
console.log();

console.log('-'.repeat(92));
console.log('7. DESLIGAR VOLTA AO REPOUSO?');
console.log('-'.repeat(92));
console.log(`  gravado depois : ${JSON.stringify(r.persistidoDepois)}`);
marcar(r.persistidoDepois?.segundos === 0, 'desligar gravou 0');
console.log();

if (errosDeConsole.length) {
  console.log('-'.repeat(92));
  console.log('ERROS DE CONSOLE');
  console.log('-'.repeat(92));
  errosDeConsole.slice(0, 6).forEach((e) => console.log(`  ${String(e).slice(0, 180)}`));
  console.log();
}

console.log('='.repeat(92));
console.log(falhas.length === 0
  ? 'VEREDITO: o crossfade liga, o grafo monta, e o fade roda com a curva certa.'
  : `VEREDITO: ${falhas.length} verificacao(oes) REPROVAM.`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
process.exit(falhas.length === 0 ? 0 : 1);
