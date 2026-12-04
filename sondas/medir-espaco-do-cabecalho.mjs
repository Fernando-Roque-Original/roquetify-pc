// Medicao: o cabecalho TEM ESPACO para o texto de status inteiro?
//
// ===========================================================================
// NAO CONFIAVEL — MEDIU UM ELEMENTO OCULTO E CONCLUIU "SEM CUSTO"
// ===========================================================================
// Rodada em 20/10, esta sonda reportou:
//
//     texto: "Selecao publica da semana."   <- o texto de REPOUSO, 26 chars
//     largura do status: 0px                <- o elemento estava OCULTO
//
//     [ok] QUEBRAR LINHA E A CORRECAO SEM CUSTO
//          o cabecalho cresce 0px e a busca perde 0px
//
// **Zero crescimento nos TRES arranjos porque o elemento nao tinha largura.**
// A sonda nao mediu nada e produziu um veredito de APROVACAO — o pior tipo de
// resultado, porque parece confirmacao.
//
// O texto que motivou a medicao (`src/app.js:1454`,
// "Carregando musica publica e radios ao vivo…") so aparece DURANTE o
// carregamento. A sonda leu a pagina em REPOUSO.
//
// **Quinto defeito da mesma familia nesta sessao: medir um estado e concluir
// sobre outro.**
//
// E o achado que motivou tudo isto era **FALSO**: a string JA TERMINA em `…`
// no codigo (`U+2026`), entao o "..." visto na captura nunca foi corte do CSS.
// Ver `ROQUEFITY/02 - Engenharia/Checklist de UX medido - e quatro sondas
// minhas que mentiram - 2026-10-20.md`, secao 3-B.
//
// **MANTIDO no repositorio como registro do erro.** Se alguem for medir o
// cabecalho de novo: primeiro ESPERE o estado de carregamento, e verifique que
// `getBoundingClientRect().width > 0` antes de acreditar em qualquer numero.
//
// Roda com: node sondas/medir-espaco-do-cabecalho.mjs
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const CODIGO = readFileSync(join(AQUI, 'medir-espaco-do-cabecalho.js'), 'utf8');

const PORTA = 9361;
const perfil = mkdtempSync(join(tmpdir(), 'roquetify-cab-'));
const CAND = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];
const chrome = CAND.find(p => existsSync(p));
if (!chrome) { console.error('Chrome nao encontrado'); process.exit(1); }

const proc = spawn(chrome, [
  `--remote-debugging-port=${PORTA}`, `--user-data-dir=${perfil}`,
  '--headless=new', '--no-first-run', `file:///${join(RAIZ, 'index.html').replace(/\\/g, '/')}`,
], { stdio: 'ignore' });
const sair = () => { try { proc.kill(); } catch {} try { rmSync(perfil, { recursive: true, force: true }); } catch {} };
process.on('exit', sair);

for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${PORTA}/json/version`, { signal: AbortSignal.timeout(1000) })).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); }
let t = null;
for (let i = 0; i < 40 && !t; i++) { const l = await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json(); t = l.find(x => x.type === 'page' && x.webSocketDebuggerUrl); if (!t) await new Promise(r => setTimeout(r, 500)); }

const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((ok, f) => { ws.onopen = ok; ws.onerror = () => f(new Error('ws')); });
let id = 1; const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const { ok, f } = pend.get(m.id); pend.delete(m.id); m.error ? f(new Error(JSON.stringify(m.error))) : ok(m.result); } };
const cmd = (method, params = {}) => new Promise((ok, f) => { const i = id++; pend.set(i, { ok, f }); ws.send(JSON.stringify({ id: i, method, params })); });

await cmd('Runtime.enable');
await new Promise(r => setTimeout(r, 2500));
const res = await cmd('Runtime.evaluate', { expression: `(async () => { ${CODIGO} })()`, awaitPromise: true, returnByValue: true });
ws.close(); sair();

const v = res?.result?.value;
console.log('='.repeat(90));
console.log('O CABECALHO TEM ESPACO PARA O TEXTO DE STATUS INTEIRO?');
console.log('='.repeat(90));
console.log();
if (!v || v.__erro) { console.log('  ' + JSON.stringify(v).slice(0, 400)); process.exit(1); }

console.log(`  texto de status atual: "${v.texto}"`);
console.log(`  caracteres           : ${v.caracteres}`);
console.log();
console.log(`  ARRANJO A — como esta hoje (nowrap, max-width 300px)`);
console.log(`    altura do cabecalho : ${v.a.alturaCabecalho}px`);
console.log(`    texto cortado       : ${v.a.cortado ? 'SIM' : 'nao'}`);
console.log(`    largura do status   : ${v.a.larguraStatus}px`);
console.log(`    largura da busca    : ${v.a.larguraBusca}px`);
console.log();
console.log(`  ARRANJO B — quebrando linha`);
console.log(`    altura do cabecalho : ${v.b.alturaCabecalho}px   (${v.b.alturaCabecalho - v.a.alturaCabecalho >= 0 ? '+' : ''}${v.b.alturaCabecalho - v.a.alturaCabecalho}px)`);
console.log(`    altura do status    : ${v.b.alturaStatus}px`);
console.log(`    texto cortado       : ${v.b.cortado ? 'SIM' : 'nao'}`);
console.log(`    largura da busca    : ${v.b.larguraBusca}px   (${v.b.larguraBusca - v.a.larguraBusca >= 0 ? '+' : ''}${v.b.larguraBusca - v.a.larguraBusca}px)`);
console.log();
console.log(`  ARRANJO C — quebra, no maximo 2 linhas`);
console.log(`    altura do cabecalho : ${v.c.alturaCabecalho}px`);
console.log(`    texto cortado       : ${v.c.cortado ? 'SIM' : 'nao'}`);
console.log();
console.log('='.repeat(90));
console.log('VEREDITO');
console.log('='.repeat(90));
console.log();

const cresceCabecalho = v.b.alturaCabecalho - v.a.alturaCabecalho;
const perdeBusca = v.a.larguraBusca - v.b.larguraBusca;

if (!v.b.cortado && cresceCabecalho <= 8 && perdeBusca <= 4) {
  console.log(`  [ok] QUEBRAR LINHA E A CORRECAO SEM CUSTO.`);
  console.log(`       o cabecalho cresce ${cresceCabecalho}px (toleravel) e a busca perde ${perdeBusca}px.`);
  console.log(`       O texto inteiro fica visivel.`);
} else if (v.b.cortado) {
  console.log(`  [--] quebrar linha NAO resolve — o texto continua cortado.`);
  console.log(`       A mensagem e maior que o espaco disponivel em qualquer arranjo.`);
  console.log(`       -> a correcao certa e ENCURTAR A MENSAGEM, nao o CSS.`);
} else {
  console.log(`  [!!] quebrar linha resolve o texto MAS custa layout:`);
  console.log(`       cabecalho +${cresceCabecalho}px, busca -${perdeBusca}px.`);
  console.log(`       -> decidir com o operador, nao sozinho.`);
}
console.log();
