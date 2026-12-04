// Sonda CDP: o DOWNLOAD funciona pela API do proprio app?
//
// ===========================================================================
// O QUE ESTA SONDA MEDE — e o que a `medir-offline` NAO media
// ===========================================================================
// A `medir-offline` provou que o `CacheStorage` aceita a faixa inteira, mas
// fazendo o `fetch` e o `cache.put` **por conta propria**. **Ela nao passou pelo
// codigo do app.**
//
// Esta **carrega o modulo real** (`/src/offline-audio.mjs`) e usa a **API dele**:
// `save · read · remove · usage`. E o caminho que o botao "Baixar" percorre.
//
// **O `read` e a prova mais forte:** ele compara o tamanho do blob com o
// `offlineBytes` guardado e devolve `null` se nao bate
// (`offline-audio.mjs:131`). **E verificacao de integridade, nao so presenca.**
//
// Roda com: node sondas/medir-download-do-app.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CODIGO = readFileSync(join(AQUI, 'medir-download-do-app.js'), 'utf8');

const PORTA_APP = 4173;
const PORTA_CDP = 9491;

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
// MEDIDO: eu declarei "a correcao nao pegou" quando o servidor novo **nunca
// tinha subido** — `EADDRINUSE`, e o "no ar" era o processo ANTIGO.
//
// **"Esta no ar" nao diz QUAL processo esta no ar.** Entao esta sonda:
//   1. tenta usar um servidor que JA esteja na porta (e aceita);
//   2. se nao houver, sobe o dela e **confere no log que subiu**.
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

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-download-'));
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
await ESPERA(3500);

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
console.log('O DOWNLOAD FUNCIONA PELA API DO PROPRIO APP?');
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
console.log(`  faixa    : ${r.faixa ?? '?'}`);
console.log();

console.log('-'.repeat(92));
console.log('1. A API DO APP ACEITA E GUARDA A FAIXA?');
console.log('-'.repeat(92));
console.log(`  ja estava baixada : ${r.jaEstavaBaixada}`);
console.log(`  tempo do download : ${r.msParaBaixar ?? '?'} ms`);
if (r.erroDoSave) console.log(`  erro do save      : ${r.erroDoSave}`);
marcar(Boolean(r.salvou), 'offlineAudio.save() devolveu sem erro');
console.log();

console.log('-'.repeat(92));
console.log('2. A FAIXA ESTA LA, E INTEGRA?  (o `read` confere o tamanho)');
console.log('-'.repeat(92));
if (r.depois) {
  console.log(`  esta no cache       : ${r.depois.estaLa}`);
  console.log(`  bytes do blob       : ${r.depois.bytesDoBlob ?? '(nenhum)'}`);
  console.log(`  bytes registrados   : ${r.depois.bytesRegistrados ?? '(nenhum)'}`);
  console.log(`  nome registrado     : ${r.depois.nomeRegistrado ?? '(nenhum)'}`);
  // O `read` do modulo devolve `null` quando `blob.size !== offlineBytes`
  // (`offline-audio.mjs:131`). Entao isto prova INTEGRIDADE.
  marcar(Boolean(r.depois.integro),
    r.depois.integro ? 'o `read` devolveu o blob — tamanho bate com o registrado'
      : 'o `read` devolveu null — o blob NAO bate com o tamanho registrado');
}
if (r.uso) console.log(`  uso do cache        : ${r.uso.count} faixa(s), ${r.uso.bytes} B`);
console.log();

console.log('-'.repeat(92));
console.log('3. O NAVEGADOR NAO PODE DESPEJAR O CACHE?  (`persist`)');
console.log('-'.repeat(92));
console.log(`  API disponivel    : ${r.storage?.temApi}`);
console.log(`  ja persistido     : ${r.storage?.jaPersistido}`);
console.log(`  persist concedido : ${r.persistConcedido}`);
// Sem `persist()`, o `CacheStorage` e cache comum: o navegador pode apaga-lo
// sob pressao de espaco, SEM avisar. O sintoma seria "os downloads sumiram
// depois de um tempo", sem erro.
marcar(r.storage?.temApi === true, 'a API de persistencia existe');
console.log();

console.log('-'.repeat(92));
console.log('4. REMOVER LIMPA SEM TOCAR NA BIBLIOTECA?');
console.log('-'.repeat(92));
if (r.remocao) {
  console.log(`  removeu  : ${r.remocao.removeu}`);
  console.log(`  ainda la : ${r.remocao.aindaTem}`);
  if (r.remocao.erro) console.log(`  erro     : ${r.remocao.erro}`);
  marcar(r.remocao.removeu !== false && !r.remocao.aindaTem,
    'o download foi removido e nao sobrou no cache');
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
  ? 'VEREDITO: o download pela API do app guarda a faixa INTEGRA e remove sem deixar resto.'
  : `VEREDITO: ${falhas.length} verificacao(oes) REPROVAM.`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
process.exit(falhas.length === 0 ? 0 : 1);
