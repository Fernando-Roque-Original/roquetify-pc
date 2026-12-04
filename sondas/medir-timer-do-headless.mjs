// MEDICAO: o `setTimeout` do Chrome headless e estrangulado?
//
// ===========================================================================
// A DUVIDA, e por que ela importa
// ===========================================================================
// A sonda `medir-crossfade-real` amostrou o fade por 8 s de audio mas as
// amostras PARARAM em 26% do caminho — com um laco de 25 s de orcamento.
//
// **Duas hipoteses, e elas levam a correcoes OPOSTAS:**
//
//   A) o fade nao conclui  -> o `crossfade-controle` tem um defeito
//   B) o LACO da sonda e lento -> a sonda mede menos do que acha que mede
//
// **Nao vou escolher uma.** Este script mede o `setTimeout` deste navegador.
//
// Se `setTimeout(fn, 150)` levar ~1 s, a hipotese B esta certa e a sonda
// percorreu menos amostras do que o orcamento permitia.
//
// Roda com: node sondas/medir-timer-do-headless.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CANDIDATOS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  join(process.env.LOCALAPPDATA ?? '', 'Google\\Chrome\\Application\\chrome.exe'),
];
const navegador = CANDIDATOS.find((p) => p && existsSync(p));
if (!navegador) { console.error('  [XX] Chrome nao encontrado'); process.exit(1); }

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-timer-'));
const PORTA_CDP = 9521;

// Dois modos, para comparar: `new` (o que as sondas usam) e o antigo.
const modo = process.argv[2] ?? 'new';
const flags = [
  `--remote-debugging-port=${PORTA_CDP}`,
  `--user-data-dir=${perfil}`,
  `--headless=${modo}`,
  '--no-first-run',
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  'about:blank',
];

const chrome = spawn(navegador, flags, { stdio: 'ignore' });
const encerrar = () => {
  try { chrome.kill(); } catch { /* ok */ }
  try { rmSync(perfil, { recursive: true, force: true }); } catch { /* ok */ }
};
process.on('exit', encerrar);

async function pegarAlvo(tentativas = 60) {
  for (let i = 0; i < tentativas; i += 1) {
    try {
      const alvos = await (await fetch(`http://127.0.0.1:${PORTA_CDP}/json/list`)).json();
      const p = alvos.find((a) => a.type === 'page' && a.webSocketDebuggerUrl);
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
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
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
// Uma pagina REAL do app — o estrangulamento depende da visibilidade da aba.
await cdp('Page.navigate', { url: 'http://127.0.0.1:4173/' });
await ESPERA(3000);

const saida = await cdp('Runtime.evaluate', {
  expression: `(async () => {
    const medir = async (ms, vezes) => {
      const tempos = [];
      for (let i = 0; i < vezes; i += 1) {
        const t0 = performance.now();
        await new Promise((r) => setTimeout(r, ms));
        tempos.push(performance.now() - t0);
      }
      tempos.sort((a, b) => a - b);
      return {
        pedido: ms,
        mediana: Math.round(tempos[Math.floor(tempos.length / 2)] * 10) / 10,
        minimo: Math.round(tempos[0] * 10) / 10,
        maximo: Math.round(tempos[tempos.length - 1] * 10) / 10,
      };
    };
    return {
      visibilidade: document.visibilityState,
      temFoco: document.hasFocus(),
      // O laço da sonda usa 150 ms. Se ele virar ~1000 ms, o estrangulamento
      // explica as 49 amostras em vez das ~165 que 25 s permitiriam.
      t150: await medir(150, 12),
      t27: await medir(27, 12),
    };
  })()`,
  awaitPromise: true,
  returnByValue: true,
  timeout: 120000,
});

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(88));
console.log(`O \`setTimeout\` DESTE CHROME (\`--headless=${modo}\`) E ESTRANGULADO?`);
console.log('='.repeat(88));
console.log();
if (!r) { console.log('  [XX] sem resultado'); process.exit(1); }

console.log(`  visibilityState : ${r.visibilidade}`);
console.log(`  hasFocus        : ${r.temFoco}`);
console.log();
for (const [nome, t] of [['150 ms (o laco da sonda)', r.t150], ['27 ms (o tick do motor)', r.t27]]) {
  const atraso = t.mediana / t.pedido;
  console.log(`  ${nome}`);
  console.log(`    pedido  : ${t.pedido} ms`);
  console.log(`    mediana : ${t.mediana} ms`);
  console.log(`    faixa   : ${t.minimo} - ${t.maximo} ms`);
  console.log(`    atraso  : ${atraso.toFixed(2)}x`);
  console.log(`    ${atraso < 1.5 ? '[ok] sem estrangulamento relevante' : `[!!] ${atraso.toFixed(1)}x mais lento que o pedido`}`);
  console.log();
}

console.log('='.repeat(88));
