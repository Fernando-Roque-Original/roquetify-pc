// Medicao: a cadeia do EQ com ganho 0 e TRANSPARENTE?
//
// ===========================================================================
// A PERGUNTA, e por que ela importa para o usuario
// ===========================================================================
// `src/equalizador-audio.mjs` monta 10 BiquadFilter quando o EQ esta ativo.
// Se o usuario LIGA o EQ e nao mexe em nenhum ganho, ele espera ouvir
// exatamente o que ouvia antes.
//
// A sonda anterior comparou "plano" (10 filtros, ganho 0) contra "sem EQ" e
// achou 240 pontos de diferenca na regiao grave. Mas essa comparacao estava
// CONTAMINADA: o ramo "sem EQ" nao ligava o reprodutor a mangueira — ele so
// marcava uma flag e voltava. Ou seja, comparava duas topologias diferentes e
// chamava a diferenca de "efeito do EQ".
//
// ===========================================================================
// O QUE ESTA SONDA MONTA — quatro topologias, todas LIGADAS de verdade
// ===========================================================================
//   1. direto     reprodutor -> analisador
//   2. umGain     reprodutor -> gain(1.0) -> analisador
//   3. planoSemBiquad  reprodutor -> gain(1.0) -> filtros COM ganho 0 -> analisador
//   4. planoComGanho   reprodutor -> gain(1.0) -> filtros, 3 graves +12 -> analisador
//
// A comparacao que decide e (1) vs (3): "o usuario liga o EQ e nao mexe".
// Entre (2) e (3) esta so o efeito dos Biquad em ganho 0 — e se ele existir,
// o defeito nao e do usuario, e do desenho da cadeia.
//
// A FONTE e a mesma de antes (ruido branco, semente fixa, buffer em loop), e a
// leitura e a MEDIA de 24 amostras ao longo do ciclo — porque uma leitura so
// varia 39 pontos entre dois instantes do mesmo estado.
//
// Roda com: node sondas/equalizador-transparencia.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const FREQUENCIAS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

/** O codigo que roda NO NAVEGADOR, num arquivo separado (nunca em template). */
const CODIGO_DO_NAVEGADOR = readFileSync(join(AQUI, 'equalizador-transparencia.js'), 'utf8');

console.log('='.repeat(80));
console.log('A CADEIA COM GANHO 0 E TRANSPARENTE?');
console.log('='.repeat(80));
console.log();

const { spawn } = await import('node:child_process');
const { mkdtempSync, rmSync } = await import('node:fs');
const { tmpdir } = await import('node:os');

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-eq-transp-'));
const porta = 9333;

// Localiza o Chrome instalado.
const CANDIDATOS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  join(process.env.LOCALAPPDATA ?? '', 'Google\\Chrome\\Application\\chrome.exe'),
];
const { existsSync } = await import('node:fs');
const chrome = CANDIDATOS.find(p => p && existsSync(p));
if (!chrome) {
  console.error('  [XX] Chrome nao encontrado. Instale ou ajuste CANDIDATOS.');
  process.exit(1);
}

const url = `file:///${join(AQUI, '..', 'index.html').replace(/\\/g, '/')}`;
const proc = spawn(chrome, [
  `--remote-debugging-port=${porta}`,
  `--user-data-dir=${perfil}`,
  '--headless=new',
  '--no-first-run',
  '--no-default-browser-check',
  '--autoplay-policy=no-user-gesture-required',
  url,
], { stdio: 'ignore' });

const encerrar = () => { try { proc.kill(); } catch { /* ja morreu */ } try { rmSync(perfil, { recursive: true, force: true }); } catch { /* ok */ } };
process.on('exit', encerrar);

/** Espera o CDP subir. */
async function esperarCDP() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const r = await fetch(`http://127.0.0.1:${porta}/json/version`, { signal: AbortSignal.timeout(1000) });
      if (r.ok) return await r.json();
    } catch { /* ainda subindo */ }
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error('CDP nao subiu em 30 s');
}

const versao = await esperarCDP();
console.log(`  ${versao.Browser}`);

// Descobre uma pagina.
let alvo = null;
for (let i = 0; i < 40 && !alvo; i += 1) {
  const r = await fetch(`http://127.0.0.1:${porta}/json/list`);
  const lista = await r.json();
  alvo = lista.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
  if (!alvo) await new Promise(r => setTimeout(r, 500));
}
if (!alvo) throw new Error('nenhuma pagina CDP');

// WebSocket cru, sem dependencia: o Node 24 tem WebSocket global.
const ws = new WebSocket(alvo.webSocketDebuggerUrl);
await new Promise((ok, falha) => { ws.onopen = ok; ws.onerror = () => falha(new Error('ws falhou')); });

let proximoId = 1;
const pendentes = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pendentes.has(msg.id)) {
    const { ok, falha } = pendentes.get(msg.id);
    pendentes.delete(msg.id);
    if (msg.error) falha(new Error(JSON.stringify(msg.error)));
    else ok(msg.result);
  }
};
const comandar = (method, params = {}) => new Promise((ok, falha) => {
  const id = proximoId++;
  pendentes.set(id, { ok, falha });
  ws.send(JSON.stringify({ id, method, params }));
});

await comandar('Runtime.enable');

// Injeta o codigo e roda.
const resultado = await comandar('Runtime.evaluate', {
  expression: `(async () => { ${CODIGO_DO_NAVEGADOR} })()`,
  awaitPromise: true,
  returnByValue: true,
});

ws.close();
encerrar();

const r = resultado?.result?.value;
if (!r) {
  console.log('  [XX] sem resultado:', JSON.stringify(resultado).slice(0, 400));
  process.exit(1);
}
if (r.__erro) {
  console.log('  [XX] erro no navegador:', String(r.__erro).slice(0, 400));
  process.exit(1);
}

const linha = (rotulo, m) => console.log(
  `  ${rotulo.padEnd(26)} soma=${String(m.grave).padStart(5)}  ${m.porBin.map(v => String(v).padStart(4)).join('')}`
);

console.log();
console.log('  DISTRIBUICAO POR BIN (0..8, ~0 a 211 Hz)');
linha('1. direto', r.direto);
linha('2. um gain(1.0)', r.umGain);
linha('3. + 10 biquad ganho 0', r.plano);
linha('4. + 3 graves +12 dB', r.realcado);

console.log();
console.log('='.repeat(80));
console.log('VEREDITO');
console.log('='.repeat(80));
console.log();

const difBiquad = r.plano.grave - r.direto.grave;
const difGain = r.umGain.grave - r.direto.grave;
const difRealce = r.realcado.grave - r.plano.grave;

const pct = (a, b) => (Math.abs(a - b) / Math.max(1, b) * 100).toFixed(1) + '%';

console.log(`  direto -> um gain(1.0)        ${difGain >= 0 ? '+' : ''}${difGain} pontos   (${pct(r.umGain.grave, r.direto.grave)})`);
console.log(`  direto -> 10 biquad ganho 0   ${difBiquad >= 0 ? '+' : ''}${difBiquad} pontos   (${pct(r.plano.grave, r.direto.grave)})`);
console.log(`  plano  -> 3 graves +12 dB     ${difRealce >= 0 ? '+' : ''}${difRealce} pontos`);
console.log();

// A tolerancia de 5% vem do ruido residual medido: o mesmo estado medido duas
// vezes variou 28 pontos em 1694 (1,7%). 5% da folga sem esconder efeito real.
const TOLERANCIA = 0.05;
const transparente = Math.abs(difBiquad) / Math.max(1, r.direto.grave) <= TOLERANCIA;
const realcaBem = difRealce >= 100;

console.log(`  ${transparente ? '[ok]' : '[XX]'} ligar o EQ com ganho 0 NAO altera o som (${difBiquad} pontos, tolerancia 5%)`);
console.log(`  ${realcaBem ? '[ok]' : '[XX]'} com +12 dB nos graves a regiao sobe (${difRealce} pontos)`);
console.log();
console.log(transparente && realcaBem
  ? '  VEREDITO: a cadeia e transparente em ganho 0 e efetiva quando ha ganho.'
  : '  VEREDITO: ha diferenca a investigar.');
console.log();

if (!(transparente && realcaBem)) process.exitCode = 1;
