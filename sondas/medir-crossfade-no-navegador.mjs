// Sonda CDP: o crossfade e a curva MEDEM ganho de verdade num navegador real?
//
// ===========================================================================
// POR QUE ESTA SONDA EXISTE, e por que ela vem ANTES de ligar o motor
// ===========================================================================
// O plano do projeto diz: *"NAO dizer que algo esta pronto sem ter provado em
// execucao"*. E o motor de audio tem um defeito caracteristico que **nao da
// erro**: um grafo montado errado deixa a musica MUDA, sem excecao, sem aviso.
//
// Os 51 testes de `crossfade.test.js` e `volume.test.js` provam a MATEMATICA.
// **Nenhum deles prova que um `GainNode` obedece.** Esta sonda prova.
//
// ===========================================================================
// O QUE ELA MEDE — com CONTROLES, nao so com o alvo
// ===========================================================================
// A regra do projeto (erro nº 6 do historico) e: **nunca afrouxar uma tolerancia
// sem medir os controles**. Entao cada medida tem o seu controle:
//
//   1. UM `GainNode` com ganho 1 produz o mesmo sinal que sem no nenhum?
//      (transparencia — se nao for, a medida toda nao vale)
//   2. ganho sqrt(0.5) ATENUA pela metade da potencia?
//   3. dois ganhos somados no barramento dao a potencia combinada ~1?
//   4. o fade completo leva o ganho de 1 a 0 sem pular?
//   5. um destino que lanca nao impede o outro de receber?
//
// Roda com: node sondas/medir-crossfade-no-navegador.mjs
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
const CODIGO = readFileSync(join(AQUI, 'medir-crossfade-no-navegador.js'), 'utf8');

const CANDIDATOS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  join(process.env.LOCALAPPDATA ?? '', 'Google\\Chrome\\Application\\chrome.exe'),
];
const navegador = CANDIDATOS.find((p) => p && existsSync(p));
if (!navegador) { console.error('  [XX] Chrome nao encontrado'); process.exit(1); }

const porta = 9411;
const perfil = mkdtempSync(join(tmpdir(), 'roquetify-xfade-'));

const chrome = spawn(navegador, [
  `--remote-debugging-port=${porta}`,
  `--user-data-dir=${perfil}`,
  '--headless=new',
  '--no-first-run',
  '--no-default-browser-check',
  // O AudioContext em headless precisa de uma saida. Sem isto o contexto fica
  // em 'suspended' e NADA e medido — a sonda passaria sem medir nada.
  '--autoplay-policy=no-user-gesture-required',
  '--disable-features=AudioServiceOutOfProcess',
  `file:///${join(RAIZ, 'index.html').replace(/\\/g, '/')}`,
], { stdio: 'ignore' });

const encerrar = () => {
  try { chrome.kill(); } catch { /* ja morreu */ }
  try { rmSync(perfil, { recursive: true, force: true }); } catch { /* ok */ }
};
process.on('exit', encerrar);

async function pegarAlvo(tentativas = 60) {
  for (let i = 0; i < tentativas; i += 1) {
    try {
      const alvos = await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json();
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
await ESPERA(1200);

const saida = await cdp('Runtime.evaluate', {
  expression: `(async () => { ${CODIGO} })()`,
  awaitPromise: true,
  returnByValue: true,
});

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(88));
console.log('O CROSSFADE MEDE GANHO DE VERDADE NO NAVEGADOR?');
console.log('='.repeat(88));
console.log();

if (!r) { console.log('  [XX] sem resultado:', JSON.stringify(saida).slice(0, 400)); process.exit(1); }
if (r.__erro) { console.log('  [XX] erro no navegador:', String(r.__erro).slice(0, 600)); process.exit(1); }

console.log(`  AudioContext : ${r.estadoDoContexto}`);
console.log(`  sampleRate   : ${r.sampleRate} Hz`);
console.log(`  baseLatency  : ${r.baseLatency} s`);
console.log();

// ---------------------------------------------------------------------------
// 1. TRANSPARENCIA — o controle sem o qual nada mais vale
// ---------------------------------------------------------------------------
console.log('-'.repeat(88));
console.log('1. TRANSPARENCIA — um GainNode com ganho 1 nao altera o sinal?');
console.log('-'.repeat(88));
console.log(`  sem nenhum no      : RMS ${r.transparencia.semNo.toFixed(6)}`);
console.log(`  com um no ganho 1  : RMS ${r.transparencia.comNo.toFixed(6)}`);
const deltaPct = r.transparencia.semNo > 0
  ? Math.abs(r.transparencia.comNo - r.transparencia.semNo) / r.transparencia.semNo * 100
  : 100;
console.log(`  diferenca          : ${deltaPct.toFixed(3)}%`);
const transparenciaOk = deltaPct < 0.5;
console.log(`  ${transparenciaOk ? '[ok]' : '[XX]'} ${transparenciaOk
  ? 'transparente — as medidas seguintes valem'
  : 'NAO e transparente — nenhum numero abaixo vale'}`);
console.log();

// ---------------------------------------------------------------------------
// 2. ATENUACAO — o ganho obedece ao que a matematica pediu?
// ---------------------------------------------------------------------------
console.log('-'.repeat(88));
console.log('2. ATENUACAO — o ganho aplicado corresponde ao calculado?');
console.log('-'.repeat(88));
let atenuacaoOk = true;
for (const m of r.atenuacao) {
  const marca = m.ok ? '[ok]' : '[XX]';
  if (!m.ok) atenuacaoOk = false;
  console.log(`  ${marca} ganho ${String(m.ganho).padEnd(9)} RMS ${m.rms.toFixed(6)}  esperado ${m.esperado.toFixed(6)}  erro ${(m.erroPct).toFixed(2)}%`);
}
console.log(`  ${atenuacaoOk ? '[ok] todos dentro da tolerancia' : '[XX] algum ganho nao foi aplicado como calculado'}`);
console.log();

// ---------------------------------------------------------------------------
// 3. A INVARIANTE — dois ganhos somados mantem a potencia
// ---------------------------------------------------------------------------
console.log('-'.repeat(88));
console.log('3. INVARIANTE — dois ganhos somados no barramento: potencia ~constante');
console.log('-'.repeat(88));
console.log('   (isto e o que evita o "buraco" de volume no meio do crossfade)');
console.log();
for (const p of r.potencia) {
  const marca = p.ok ? '[ok]' : '[XX]';
  console.log(`  ${marca} fracao ${String(p.fracao).padEnd(5)} RMS combinado ${p.rms.toFixed(6)}  potencia ${p.potencia.toFixed(4)}`);
}
const potenciaOk = r.potencia.every((p) => p.ok);
console.log(`  ${potenciaOk ? '[ok] a potencia nao afunda em nenhum ponto' : '[XX] a potencia afunda — haveria buraco audivel'}`);
console.log();

// ---------------------------------------------------------------------------
// 4. O FADE COMPLETO
// ---------------------------------------------------------------------------
console.log('-'.repeat(88));
console.log('4. FADE COMPLETO — o ganho vai de 1 a 0 sem pular?');
console.log('-'.repeat(88));
console.log(`  inicio : ${r.fade.inicio.toFixed(6)}`);
console.log(`  meio   : ${r.fade.meio.toFixed(6)}`);
console.log(`  fim    : ${r.fade.fim.toFixed(6)}`);
console.log(`  maior salto entre amostras: ${r.fade.maiorSalto.toFixed(6)}`);
const fadeOk = r.fade.inicio > 0.9 && r.fade.fim < 0.1 && r.fade.maiorSalto < 0.35;
console.log(`  ${fadeOk ? '[ok] fade continuo, sem salto' : '[XX] fade com salto — seria audivel como degrau'}`);
console.log();

// ---------------------------------------------------------------------------
// 5. O DEFEITO SILENCIOSO — um destino que lanca
// ---------------------------------------------------------------------------
console.log('-'.repeat(88));
console.log('5. DESTINO QUEBRADO — um destino que lanca impede os outros?');
console.log('-'.repeat(88));
console.log(`  destinos registrados : ${r.quebra.total}`);
console.log(`  receberam o volume   : ${r.quebra.receberam}`);
console.log(`  lancou para fora     : ${r.quebra.lancou ? 'SIM' : 'nao'}`);
const quebraOk = !r.quebra.lancou && r.quebra.receberam === r.quebra.total - 1;
console.log(`  ${quebraOk ? '[ok] o destino bom recebeu, o erro nao propagou' : '[XX] um destino quebrado derrubou os outros'}`);
console.log();

// ---------------------------------------------------------------------------
console.log('='.repeat(88));
const falhas = [!transparenciaOk, !atenuacaoOk, !potenciaOk, !fadeOk, !quebraOk].filter(Boolean).length;
console.log(falhas === 0
  ? 'VEREDITO: 5 de 5 provados num navegador real. O motor pode ser ligado com seguranca.'
  : `VEREDITO: ${falhas} de 5 REPROVAM. NAO ligar o motor de audio antes de resolver.`);
console.log('='.repeat(88));
console.log();
process.exit(falhas === 0 ? 0 : 1);
