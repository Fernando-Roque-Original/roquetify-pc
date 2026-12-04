// Sonda CDP: o MODO OFFLINE guarda a faixa INTEIRA, e recusa o que nao e faixa?
//
// ===========================================================================
// O QUE ESTA SONDA MEDE
// ===========================================================================
// O modo offline do Roquetify ja existe, tem duas camadas (arquivo real no
// desktop + `CacheStorage` no navegador) e 20 testes de modulo. **O que nunca
// foi medido e o COMPORTAMENTO REAL:**
//
//   1. O cache `roquetify-audio-v1` existe e responde?
//   2. Uma faixa COMPLETA pode ser guardada nele?
//   3. O download retoma? (o servidor aceita `Range`)
//   4. Uma fonte SEM audio direto e RECUSADA?  <- o ADR-003
//
// ===========================================================================
// O DEFEITO REAL QUE ESTA SONDA ACHOU, em 20/10/2026
// ===========================================================================
//     Failed to execute 'put' on 'Cache':
//     Partial response (status code 206) is unsupported
//
// O servidor respondia **`206` mesmo sem `Range` no pedido** — e `Cache.put()`
// **recusa respostas 206** por especificacao.
//
// **O botao "Baixar" falhava sempre** neste caminho, e os 20 testes de
// `offline-audio` nao pegaram porque usam um `caches` **falso**, que aceita
// qualquer coisa.
//
// A correcao esta em `server.mjs` (`youTubeByteRange` devolve `parcial`, e o
// `writeHead` usa `range.status`). Esta sonda e a prova de que ela funciona.
//
// Roda com: node sondas/medir-offline.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

// O codigo de navegador vive em arquivo separado. NUNCA em template literal.
const CODIGO = readFileSync(join(AQUI, 'medir-offline.js'), 'utf8');

const PORTA_APP = 4173;
const PORTA_CDP = 9481;

const CANDIDATOS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  join(process.env.LOCALAPPDATA ?? '', 'Google\\Chrome\\Application\\chrome.exe'),
];
const navegador = CANDIDATOS.find((p) => p && existsSync(p));
if (!navegador) { console.error('  [XX] Chrome nao encontrado'); process.exit(1); }

const servidor = spawn(process.execPath, ['server.mjs'], { cwd: RAIZ, stdio: 'ignore' });
const perfil = mkdtempSync(join(tmpdir(), 'roquetify-offline-'));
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
console.log('O MODO OFFLINE GUARDA A FAIXA INTEIRA, E RECUSA O QUE NAO E FAIXA?');
console.log('='.repeat(92));
console.log();

if (!r) { console.log('  [XX] sem resultado:', JSON.stringify(saida).slice(0, 500)); process.exit(1); }
if (r.__erro) { console.log('  [XX] erro no navegador:', String(r.__erro).slice(0, 700)); process.exit(1); }

const falhas = [];
const marcar = (ok, texto, detalhe = '') => {
  console.log(`  ${ok ? '[ok]' : '[XX]'} ${texto}${detalhe ? `   ${detalhe}` : ''}`);
  if (!ok) falhas.push(texto);
};

console.log(`  pagina : ${r.url}`);
console.log();

console.log('-'.repeat(92));
console.log('1. O CACHE DE AUDIO EXISTE?');
console.log('-'.repeat(92));
console.log(`  caches disponiveis : ${(r.caches ?? []).join(', ') || '(nenhum)'}`);
marcar(Boolean(r.temCaches), 'CacheStorage disponivel');
marcar(Boolean(r.temCacheDeAudio), 'o cache de audio existe');
console.log();

console.log('-'.repeat(92));
console.log('2. A FAIXA COMPLETA FOI GUARDADA?');
console.log('-'.repeat(92));
console.log(`  faixa          : ${r.faixa ?? '?'}   escopo: ${r.escopo ?? '?'}`);
console.log(`  contentLength  : ${r.contentLength ?? '(nao declarado)'} B`);
console.log(`  bytes guardados: ${r.bytesGuardados ?? 0} B`);
if (r.passos?.length) r.passos.forEach((p) => console.log(`  passo: ${p}`));
marcar(Boolean(r.estaNoCache), 'a faixa esta no CacheStorage');
marcar(Boolean(r.cacheBateComDownload), 'a segunda leitura devolve o mesmo tamanho');
if (r.completo !== null && r.completo !== undefined) {
  marcar(Boolean(r.completo),
    r.completo ? 'os bytes batem com o contentLength - FAIXA COMPLETA'
      : `os bytes NAO batem: ${r.bytesGuardados} != ${r.contentLength}`);
}
console.log();

console.log('-'.repeat(92));
console.log('3. O DOWNLOAD RETOMA?  (Range no servidor)');
console.log('-'.repeat(92));
if (r.range) {
  console.log(`  HTTP          : ${r.range.status}`);
  console.log(`  Content-Range : ${r.range.contentRange ?? '(ausente)'}`);
  marcar(r.range.status === 206, 'o servidor aceita Range - o download pode retomar');
}
console.log();

console.log('-'.repeat(92));
console.log('4. O QUE NAO E FAIXA COMPLETA E RECUSADO?  (o ADR-003 no download)');
console.log('-'.repeat(92));
// =========================================================================
// CORRECAO DE UM ERRO MEU NESTE RELATORIO
// =========================================================================
// A primeira versao fazia
//
//     if (!rec.temRotaDeStream) falhas.push(`${rec.nome} NAO tem rota - correto`)
//
// **empurrando para `falhas` exatamente quando o comportamento esta CERTO.** A
// mensagem dizia "correto" e a linha era uma reprovacao - o veredito acusou o
// app de tres defeitos que nao existem.
//
// **Um relatorio que confunde "passou" com "falhou" e pior que nao ter
// relatorio:** ele manda procurar o defeito no lugar onde esta a garantia.
for (const rec of (r.recusas ?? [])) {
  const recusadoCorretamente = !rec.temRotaDeStream;
  console.log(`  ${recusadoCorretamente ? '[ok]' : '[XX]'} ${rec.nome.padEnd(16)} tem rota de stream direta: ${rec.temRotaDeStream}`);
  if (!recusadoCorretamente) {
    falhas.push(`${rec.nome} TEM rota de stream direta - o offline poderia guardar algo que nao e a faixa`);
  }
}
console.log();

if (errosDeConsole.length) {
  console.log('-'.repeat(92));
  console.log('ERROS DE CONSOLE NO NAVEGADOR');
  console.log('-'.repeat(92));
  errosDeConsole.slice(0, 5).forEach((e) => console.log(`  ${String(e).slice(0, 160)}`));
  console.log();
}

console.log('='.repeat(92));
console.log(falhas.length === 0
  ? 'VEREDITO: o offline guarda a faixa INTEIRA, retoma, e recusa o que nao tem audio direto.'
  : `VEREDITO: ${falhas.length} verificacao(oes) REPROVAM.`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
process.exit(falhas.length === 0 ? 0 : 1);
