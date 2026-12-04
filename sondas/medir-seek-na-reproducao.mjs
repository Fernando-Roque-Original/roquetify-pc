// Sonda CDP: o SEEK funciona na REPRODUCAO real?
//
// ===========================================================================
// O QUE FALTAVA, e por que a sonda anterior nao bastava
// ===========================================================================
// `sondas/medir-seek-da-faixa.mjs` provou que o CDN entrega o byte pedido
// (HTTP 206, `Content-Range` exato, trechos distintos). **Isso e a condicao
// NECESSARIA do seek** — e e o que o `seekable: true` da tabela afirma.
//
// **A condicao SUFICIENTE** e outra: o `<audio>` busca, e o `currentTime` vai
// para onde o usuario arrastou. Entre uma e outra ha o navegador, o buffer, e o
// proprio app (`seekActive`, `clampSeekTarget`, `seekController`).
//
// **Esta sonda mede a suficiente.**
//
// ===========================================================================
// COMO ELA MEDE — instrumentando o elemento, nao supondo
// ===========================================================================
// O modelo vem do `validar-player-performance.mjs:59-61`, que intercepta
// `HTMLMediaElement.prototype.currentTime` para OBSERVAR. Aqui a tecnica e a
// mesma, com um objetivo diferente: **contar quantas vezes o `<audio>` busca, e
// para onde**.
//
// A tabela de faixas e do projeto — musicas reais, as mesmas dos outros
// corpus. **A sonda toca de verdade**: ela espera o `loadedmetadata` do app,
// pede o seek pelo CAMINHO DO USUARIO (a barra de progresso), e confere.
//
// Roda com: node sondas/medir-seek-na-reproducao.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

// O codigo de navegador vive em arquivo separado. NUNCA em template literal.
const CODIGO = readFileSync(join(AQUI, 'medir-seek-na-reproducao.js'), 'utf8');

const PORTA_APP = 4173;
const PORTA_CDP = 9451;

const CANDIDATOS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  join(process.env.LOCALAPPDATA ?? '', 'Google\\Chrome\\Application\\chrome.exe'),
];
const navegador = CANDIDATOS.find((p) => p && existsSync(p));
if (!navegador) { console.error('  [XX] Chrome nao encontrado'); process.exit(1); }

const servidor = spawn(process.execPath, ['server.mjs'], { cwd: RAIZ, stdio: 'ignore' });
const perfil = mkdtempSync(join(tmpdir(), 'roquetify-seek-'));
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
  // O audio precisa poder TOCAR: sem isto o contexto fica suspenso e o
  // `currentTime` nunca avanca — a sonda mediria o vazio.
  '--autoplay-policy=no-user-gesture-required',
  // `--mute-audio` NAO e usado: `currentTime` avanca mesmo mudo, e medir o
  // tempo e o ponto. Mutar esconderia uma falha de carregamento.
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
await cdp('Page.navigate', { url: `http://127.0.0.1:${PORTA_APP}/` });
await ESPERA(3000);

const saida = await cdp('Runtime.evaluate', {
  expression: `(async () => { ${CODIGO} })()`,
  awaitPromise: true,
  returnByValue: true,
  // O seek envolve esperar o buffer, e isso pode passar dos 5 s padrao.
  timeout: 90000,
});

ws.close();
encerrar();

const r = saida?.result?.value;
console.log('='.repeat(92));
console.log('O SEEK FUNCIONA NA REPRODUCAO REAL?');
console.log('='.repeat(92));
console.log();

if (!r) { console.log('  [XX] sem resultado:', JSON.stringify(saida).slice(0, 500)); process.exit(1); }
if (r.__erro) { console.log('  [XX] erro no navegador:', String(r.__erro).slice(0, 700)); process.exit(1); }

console.log(`  faixa    : ${r.faixa ?? '(nenhuma)'}`);
console.log(`  duracao  : ${r.duracao ?? '?'} s`);
console.log(`  estado   : readyState=${r.readyState}  paused=${r.pausado}`);
console.log();

if (!r.tocou) {
  console.log('-'.repeat(92));
  console.log('A FAIXA NAO CARREGOU — nada abaixo pode ser medido');
  console.log('-'.repeat(92));
  console.log(`  motivo: ${r.motivo ?? 'desconhecido'}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('1. A FAIXA TEM DURACAO CONHECIDA?  (sem isso nao ha seek)');
console.log('-'.repeat(92));
const temDuracao = Number.isFinite(r.duracao) && r.duracao > 0;
console.log(`  duration do elemento : ${r.duracao}`);
console.log(`  seekable.end(0)      : ${r.seekableFim}`);
const seekable = r.seekableFim > 0;
console.log(`  ${temDuracao && seekable ? '[ok]' : '[XX]'} ${temDuracao && seekable
  ? 'a faixa declara duracao e o navegador diz que ela busca'
  : 'a faixa nao declara duracao, ou nao e buscavel'}`);
console.log();

// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('2. O currentTime ANDA?  (a faixa esta mesmo tocando)');
console.log('-'.repeat(92));
console.log(`  t0 : ${r.andou.de}`);
console.log(`  t1 : ${r.andou.para}   (depois de ${r.andou.ms} ms)`);
const avancou = r.andou.para > r.andou.de;
console.log(`  ${avancou ? '[ok]' : '[XX]'} ${avancou
  ? `avancou ${(r.andou.para - r.andou.de).toFixed(2)} s — a reproducao e real`
  : 'NAO avancou — o audio nao esta tocando'}`);
console.log();

// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('3. O SEEK VAI PARA ONDE FOI PEDIDO?');
console.log('-'.repeat(92));
console.log('   (o caminho do usuario: a barra de progresso do app)');
console.log();
for (const s of r.buscas) {
  const marca = s.ok ? '[ok]' : '[XX]';
  console.log(`  ${marca} pediu ${String(s.pedido).padStart(8)} s  ->  ficou em ${String(s.chegou).padStart(8)} s   erro ${s.erro.toFixed(3)} s`);
}
const buscasOk = r.buscas.length > 0 && r.buscas.every((s) => s.ok);
console.log();
console.log(`  ${buscasOk ? '[ok]' : '[XX]'} ${buscasOk
  ? `todas as ${r.buscas.length} buscas chegaram ao destino`
  : 'alguma busca nao chegou ao destino'}`);
console.log();

// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('4. O SEEK ATRAVESSA A FAIXA — inclusive para TRAS e para o FIM?');
console.log('-'.repeat(92));
const paraTras = r.buscas.filter((s) => s.pedido < s.de).length;
const paraFim = r.buscas.filter((s) => s.pedido > r.duracao - 10).length;
console.log(`  buscas para TRAS  : ${paraTras}`);
console.log(`  buscas para o FIM : ${paraFim}`);
const variado = paraTras > 0 && paraFim > 0;
console.log(`  ${variado ? '[ok]' : '[~~]'} ${variado
  ? 'a busca funciona nos dois sentidos e ate o fim'
  : 'a amostra nao cobriu os dois sentidos'}`);
console.log();

// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('5. O SEEK NAO REINICIA A FAIXA  (o sintoma classico de Range ignorado)');
console.log('-'.repeat(92));
const reiniciou = r.buscas.filter((s) => s.pedido > 30 && s.chegou < 1).length;
console.log(`  buscas que voltaram ao inicio: ${reiniciou}`);
const naoReinicia = reiniciou === 0;
console.log(`  ${naoReinicia ? '[ok]' : '[XX]'} ${naoReinicia
  ? 'nenhuma busca voltou ao byte 0'
  : `${reiniciou} busca(s) voltaram ao inicio — o Range nao esta sendo honrado no player`}`);
console.log();

// ---------------------------------------------------------------------------
console.log('='.repeat(92));
const falhas = [!temDuracao, !seekable, !avancou, !buscasOk, !naoReinicia].filter(Boolean).length;
console.log(falhas === 0
  ? 'VEREDITO: o seek funciona na REPRODUCAO. O P0 evidencia fecha a metade do seek.'
  : `VEREDITO: ${falhas} de 5 REPROVAM.`);
console.log('='.repeat(92));
console.log();
process.exit(falhas === 0 ? 0 : 1);
