// Sonda CDP: a playlist do operador SALVA, PERSISTE e TOCA?
//
// ===========================================================================
// AS QUATRO PERGUNTAS QUE FALTAVAM
// ===========================================================================
//   "faz o teste de colocar o link de uma playlist de ela tocar todas as
//    musicas e SALVAR ELA EM PLAYLIST SALVAS no nosso app para tocar nele"
//
// **Ja medido fora do navegador:** 98/100 resolvem `full`, zero previas.
//
// **Falta o que so acontece DENTRO do app:**
//
//   1. a playlist PERSISTE na biblioteca?
//   2. ela REABRE depois de recarregar?
//   3. as faixas TOCAM?
//   4. a ORDEM se mantem ao avancar?
//
// Roda com: node sondas/medir-playlist-salva-e-tocando.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CODIGO = readFileSync(join(AQUI, 'medir-playlist-salva-e-tocando.js'), 'utf8');
const PORTA_APP = 4173;
const PORTA_CDP = 9571;

const CANDIDATOS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  join(process.env.LOCALAPPDATA ?? '', 'Google\\Chrome\\Application\\chrome.exe'),
];
const navegador = CANDIDATOS.find((p) => p && existsSync(p));
if (!navegador) { console.error('  [XX] Chrome nao encontrado'); process.exit(1); }

// O servidor: so sobe se a porta estiver livre â€” a licao do EADDRINUSE.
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

const perfil = mkdtempSync(join(tmpdir(), 'roquetify-salva-'));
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
  '--window-size=1384,805',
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

const r = saida?.result?.value;

// ===========================================================================
// A PERGUNTA 2 â€” ela REABRE depois de recarregar?
// ===========================================================================
// A sonda ja gravou no localStorage. Agora RECARREGA e verifica de novo â€”
// **sem isso, "persistiu" so prova que a variavel esta viva.**
let reabriu = null;
if (r && !r.__erro && r.gravou?.existeNoStorage) {
  await cdp('Page.reload');
  await ESPERA(4000);
  const depois = await cdp('Runtime.evaluate', {
    expression: `(async () => {
      const bruto = JSON.parse(localStorage.getItem('roquetify:playlists') ?? '[]');
      const m = await import('/src/playlists.mjs?v=77');
      const limpo = m.sanearPlaylists(bruto);
      const minha = limpo.find((p) => p.id === 'p-do-operador');
      location.hash = '#/playlist/p-do-operador';
      await new Promise((r) => setTimeout(r, 1500));
      const titulo = document.getElementById('playlist-title')?.textContent ?? null;
      // O seletor CERTO: article.library-row (app.js:1803). SEM crase aqui â€”
      // ela fecha o template literal. Quarta vez hoje.
      const linhas = document.querySelectorAll('#playlist-tracks article.library-row').length;
      return {
        estaNoStorage: bruto.some((p) => p.id === 'p-do-operador'),
        sobreviveuAoSaneador: Boolean(minha),
        faixas: minha?.faixas?.length ?? 0,
        abriuDepoisDoReload: Boolean(titulo && /Piratas/i.test(titulo)),
        titulo,
        linhasDesenhadas: linhas,
      };
    })()`,
    awaitPromise: true, returnByValue: true, timeout: 60000,
  }).catch(() => null);
  reabriu = depois?.result?.value ?? null;
}

let pngPath = null;
try {
  const shot = await cdp('Page.captureScreenshot', { format: 'png' });
  if (shot?.data) {
    pngPath = join(AQUI, 'playlist-salva-e-tocando.png');
    writeFileSync(pngPath, Buffer.from(shot.data, 'base64'));
  }
} catch { /* sem captura */ }

ws.close();
encerrar();

console.log('='.repeat(92));
console.log('A PLAYLIST DO OPERADOR SALVA, PERSISTE E TOCA?');
console.log('='.repeat(92));
console.log();

if (!r) { console.log('  [XX] sem resultado:', JSON.stringify(saida).slice(0, 500)); process.exit(1); }
if (r.__erro) { console.log('  [XX] erro:', String(r.__erro).slice(0, 700)); process.exit(1); }

const falhas = [];
const marcar = (ok, texto, detalhe = '') => {
  console.log(`  ${ok ? '[ok]' : '[XX]'} ${texto}${detalhe ? `   ${detalhe}` : ''}`);
  if (!ok) falhas.push(texto);
};

console.log(`  servidor : ${jaHavia ? 'ja estava no ar (a sonda NAO subiu um novo)' : 'a sonda subiu e confirmou'}`);
console.log();

console.log('-'.repeat(92));
console.log('1. A IMPORTACAO');
console.log('-'.repeat(92));
if (r.importou) {
  console.log(`  nome       : ${r.importou.nome}`);
  console.log(`  faixas     : ${r.importou.faixas}`);
  console.log(`  completude : ${r.importou.completude}`);
  marcar(r.importou.faixas > 0, 'a importacao devolveu faixas');
}
console.log();

console.log('-'.repeat(92));
console.log('2. A PLAYLIST SALVA NO APP?   (o pedido: "salvar em playlists salvas")');
console.log('-'.repeat(92));
if (r.gravou) {
  console.log(`  gravou no storage       : ${r.gravou.existeNoStorage}`);
  console.log(`  faixas gravadas         : ${r.gravou.faixas}`);
  console.log(`  o SANEADOR aceitou      : ${r.gravou.aceitoPeloSaneador}`);
  console.log(`  faixas apos o saneador  : ${r.gravou.faixasDepoisDoSaneador}`);
  marcar(r.gravou.existeNoStorage, 'a playlist ficou gravada');
  // O SANEADOR E O TESTE REAL: ele e quem o app usa para ler. Se ele recusa, o
  // dado esta la e o app nao ve.
  marcar(r.gravou.aceitoPeloSaneador, 'o saneador do app ACEITA a playlist gravada');
  marcar(r.gravou.faixas === r.gravou.faixasDepoisDoSaneador,
    'o saneador nao perdeu faixas', `${r.gravou.faixas} -> ${r.gravou.faixasDepoisDoSaneador}`);
}
console.log();

console.log('-'.repeat(92));
console.log('3. A BIBLIOTECA MOSTRA?');
console.log('-'.repeat(92));
if (r.sidebar) {
  console.log(`  apareceu na sidebar : ${r.sidebar.apareceu}`);
  console.log(`  links               : ${(r.sidebar.links ?? []).join('  ') || '(nenhum)'}`);
  marcar(r.sidebar.apareceu === true, 'a playlist aparece na barra lateral');
}
console.log();

console.log('-'.repeat(92));
console.log('4. A TELA DA PLAYLIST ABRE?');
console.log('-'.repeat(92));
if (r.abriu) {
  console.log(`  abriu         : ${r.abriu.conseguiu}`);
  console.log(`  titulo        : ${r.abriu.titulo}`);
  marcar(r.abriu.conseguiu === true, 'a tela da playlist abriu com o nome certo');
}
if (r.tela) {
  console.log(`  linhas        : ${r.tela.linhasDesenhadas}`);
  console.log(`  estado vazio  : ${r.tela.estadoVazio}`);
  console.log(`  resumo        : ${r.tela.resumo}`);
  console.log(`  com streamUrl : ${r.tela.comStreamUrl}  (o botao exige isto â€” app.js:1762,1773)`);
  console.log(`  botao tocar   : ${r.tela.temBotaoPlay}  habilitado: ${r.tela.botaoHabilitado}`);
  marcar(r.tela.linhasDesenhadas > 0, 'a tela DESENHOU as faixas da playlist',
    `${r.tela.linhasDesenhadas} linha(s)`);
  marcar(r.tela.estadoVazio === 0, 'a tela NAO mostrou o estado de vazio');
  marcar(r.tela.temBotaoPlay === true && r.tela.botaoHabilitado === true, 'o botao de tocar esta habilitado');
}
console.log();

console.log('-'.repeat(92));
console.log('5. AS FAIXAS TOCAM?   (o pedido: "tocar todas as musicas")');
console.log('-'.repeat(92));
if (r.tocou) {
  console.log(`  comecou       : ${r.tocou.comecou}`);
  console.log(`  currentTime   : ${r.tocou.currentTime} s`);
  console.log(`  duracao       : ${r.tocou.duracao} s`);
  console.log(`  readyState    : ${r.tocou.readyState}`);
  console.log(`  erro de midia : ${r.tocou.erroDeMidia ?? '(nenhum)'}`);
  marcar(r.tocou.comecou === true, 'a primeira faixa comecou a tocar');
  marcar(!r.tocou.erroDeMidia, r.tocou.erroDeMidia ? `erro de midia ${r.tocou.erroDeMidia}` : 'nenhum erro de midia');
}
console.log();

console.log('-'.repeat(92));
console.log('6. A SEQUENCIA AVANCA?');
console.log('-'.repeat(92));
if (r.sequencia) {
  console.log(`  avancou        : ${r.sequencia.avancou} de ${r.sequencia.maximoTentado}`);
  console.log(`  fontes distintas: ${r.sequencia.fontesDistintas}`);
  console.log(`  eventos        : ${JSON.stringify(r.sequencia.eventos)}`);
  marcar(r.sequencia.avancou > 0, 'a fila avancou pela playlist');
  // Se a fonte nao muda ao avancar, a fila esta presa na mesma faixa.
  marcar(r.sequencia.mudouDeFonte === true, 'a fonte MUDA a cada avanco (nao esta presa)');
}
console.log();

console.log('-'.repeat(92));
console.log('7. A PLAYLIST REABRE DEPOIS DE RECARREGAR?');
console.log('-'.repeat(92));
if (reabriu) {
  console.log(`  esta no storage       : ${reabriu.estaNoStorage}`);
  console.log(`  sobreviveu ao saneador: ${reabriu.sobreviveuAoSaneador}`);
  console.log(`  faixas                : ${reabriu.faixas}`);
  console.log(`  abriu                 : ${reabriu.abriuDepoisDoReload}`);
  console.log(`  titulo                : ${reabriu.titulo}`);
  console.log(`  linhas desenhadas     : ${reabriu.linhasDesenhadas}`);
  marcar(reabriu.estaNoStorage && reabriu.sobreviveuAoSaneador, 'a playlist sobreviveu ao reload');
  marcar(reabriu.abriuDepoisDoReload === true, 'a playlist REABRE depois de recarregar');
} else {
  console.log('  [--] nao foi possivel testar (a gravacao falhou antes)');
}
console.log();

if (r.crossfade) {
  console.log(`  crossfade: disponivel=${r.crossfade.disponivel} mestre=${r.crossfade.ganhoMestre}`);
}
if (pngPath) console.log(`  captura: ${pngPath}`);
if (erros.length) {
  console.log();
  erros.slice(0, 4).forEach((e) => console.log(`  erro de console: ${String(e).slice(0, 150)}`));
}
console.log();

console.log('='.repeat(92));
console.log(falhas.length === 0
  ? 'VEREDITO: a playlist SALVA, PERSISTE, REABRE e TOCA.'
  : `VEREDITO: ${falhas.length} verificacao(oes) REPROVAM.`);
if (falhas.length) falhas.forEach((f) => console.log(`  - ${f}`));
console.log('='.repeat(92));
console.log();
process.exit(falhas.length === 0 ? 0 : 1);
