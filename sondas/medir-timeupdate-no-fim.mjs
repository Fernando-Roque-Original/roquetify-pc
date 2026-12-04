// MEDICAO: o fade de 8 s TERMINA antes da faixa acabar?
//
// ===========================================================================
// O QUE A AMOSTRA MOSTROU, e o que ela NAO explica
// ===========================================================================
// A `medir-crossfade-real` amostrou o fade de `t=168.0` ate `t=170.1`:
//
//     t=168.0   A=0.9949   B=0.1000
//     t=170.1   A=0.8528   B=0.5222   <- o fade esta em ~26%
//
// **E a faixa tem 175,6 s.** Se o fade comecou aos 168 s, ele teria 7,6 s de
// janela para 8 s de fade — **nao caberia**. Mas paramos em 26%, com 5,5 s
// ainda por tocar.
//
// ===========================================================================
// AS HIPOTESES, e a correcao de cada uma
// ===========================================================================
//   A) o laco da sonda e lento        -> REPROVADA: `medir-timer-do-headless`
//                                        mediu 156,4 ms para um pedido de 150
//   B) o fade comeca TARDE            -> se `deveFazerCrossfade` abre a janela
//                                        em `d - p <= 8`, e o `timeupdate` roda
//                                        a cada ~250 ms, o fade comeca no
//                                        primeiro tick DENTRO da janela
//   C) o `timeupdate` PARA de rodar   -> se a faixa esta perto do fim, o
//                                        navegador pode reduzir a frequencia
//   D) o fade ESTA certo e a sonda
//      amostrou pouco                  -> o teto de 25 s do laco
//
// **Este script mede o que o APP ve**: quantas vezes o `timeupdate` dispara,
// com que frequencia, e em que instante o fade comeca e termina.
//
// Roda com: node sondas/medir-timeupdate-no-fim.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CODIGO = readFileSync(join(AQUI, 'medir-timeupdate-no-fim.js'), 'utf8');
const PORTA_APP = 4173;
const PORTA_CDP = 9531;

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

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-tu-'));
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

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(90));
console.log('O FADE DE 8 s TERMINA ANTES DA FAIXA ACABAR?');
console.log('='.repeat(90));
console.log();
if (!r) { console.log('  [XX] sem resultado:', JSON.stringify(saida).slice(0, 500)); process.exit(1); }
if (r.__erro) { console.log('  [XX] erro:', String(r.__erro).slice(0, 600)); process.exit(1); }

console.log(`  servidor : ${jaHavia ? 'ja estava no ar' : 'a sonda subiu'}`);
console.log(`  faixa    : ${r.faixa ?? '?'}   duracao: ${r.duracao ?? '?'} s`);
console.log();

console.log('-'.repeat(90));
console.log('1. QUANTAS VEZES O `timeupdate` DISPAROU PERTO DO FIM?');
console.log('-'.repeat(90));
console.log(`  total de timeupdates : ${r.totalTimeupdates}`);
console.log(`  nos ultimos 15 s     : ${r.timeupdatesNoFim}`);
if (r.intervaloMedioMs) console.log(`  intervalo medio      : ${r.intervaloMedioMs} ms`);
console.log();

console.log('-'.repeat(90));
console.log('2. QUANDO O FADE COMECOU E ATE ONDE FOI?');
console.log('-'.repeat(90));
if (r.fade) {
  console.log(`  comecou em       : ${r.fade.comecouEm} s   (faltavam ${r.fade.faltavaQuandoComecou} s)`);
  console.log(`  duracao pedida   : ${r.fade.duracaoPedida} s`);
  console.log(`  ultimo ganho A   : ${r.fade.ultimoA}`);
  console.log(`  ultimo ganho B   : ${r.fade.ultimoB}`);
  console.log(`  fracao alcancada : ${r.fade.fracaoAlcancada}%`);
  console.log(`  concluiu         : ${r.fade.concluiu}`);
  console.log(`  a faixa acabou em: ${r.fade.faixaAcabouEm} s`);
}
console.log();

console.log('-'.repeat(90));
console.log('3. O QUE A FAIXA FEZ NO FIM');
console.log('-'.repeat(90));
console.log(`  ultimo currentTime : ${r.ultimoCurrentTime}`);
console.log(`  ended disparou     : ${r.endedDisparou}`);
console.log(`  src mudou (a fila) : ${r.srcMudou}`);
console.log();

console.log('-'.repeat(90));
console.log('4. A TROCA DE FONTE — o principal recebeu o que o secundario tocou?');
console.log('-'.repeat(90));
if (r.troca) {
  const t = r.troca;
  console.log(`  src mudou DURANTE o fade    : ${t.srcMudouDuranteOFade}`);
  // NOTA: sem crase dentro do texto — ela FECHA o template literal. Foi
  // exatamente o erro que quebrou esta sonda na primeira versao, e e a mesma
  // regra que o projeto tem para codigo de navegador ("NUNCA em template
  // literal"). Vale para o relatorio tambem.
  console.log(`  src mudou ANTES do ended    : ${t.srcMudouAntesDoEnded}`);
  console.log();
  console.log(`  o audioB tocou       : ${t.srcDoSecundarioDuranteOFade ?? '(nao registrado)'}`);
  console.log(`  o principal recebeu  : ${t.srcDoPrincipalDepois ?? '(nao trocou)'}`);
  console.log(`  o principal esta com : ${t.srcFinal ?? '(vazio)'}`);
  console.log(`  o audioB foi limpo   : ${t.secundarioLimpo}`);
  console.log();
  // ESTA e a assercao que faltava: o crossfade poderia "funcionar" e trocar
  // para a faixa ERRADA.
  console.log(`  ${t.principalRecebeuOSecundario ? '[ok]' : '[--]'} o principal recebeu a MESMA fonte que o secundario tocou`);
  if (!t.srcDoSecundarioDuranteOFade) {
    console.log('       (a fonte do segundo elemento nao foi capturada — o fade pode ter');
    console.log('        terminado entre dois `timeupdate`)');
  }
}
console.log();

if (erros.length) {
  console.log('-'.repeat(90));
  console.log('ERROS DE CONSOLE');
  console.log('-'.repeat(90));
  erros.slice(0, 5).forEach((e) => console.log(`  ${String(e).slice(0, 170)}`));
  console.log();
}

console.log('='.repeat(90));
