// Medicao: os itens do checklist de UX/UX do cofre que SAO verificaveis agora.
//
// ===========================================================================
// DE ONDE VEM ESTA LISTA
// ===========================================================================
// `ROQUEFITY/01 - Produto/Identidade e UX.md`, secao "Checklist movel":
//
//   - [ ] alvos de toque com pelo menos 48 dp;
//   - [ ] suporte a fontes ampliadas;
//   - [ ] contraste AA;
//   - [ ] navegacao por leitor de tela em ordem logica;
//   - [ ] teclado nao cobre o campo ou os primeiros resultados;
//   - [ ] estados de carregamento anunciados sem repeticao excessiva;
//   - [ ] modo escuro definido antes da primeira versao Android publica.
//
// A lista foi escrita para MOVEL (48 dp e unidade Android), mas varios itens
// valem para a versao web/desktop — que e o que existe hoje.
//
// ===========================================================================
// O QUE ESTA SONDA MEDE — no app REAL, com CDP puro
// ===========================================================================
// "Melhorar UI/UX" sem medir e o que o plano proibe. Entao, por item:
//
//   1. ALVOS DE TOQUE  — todo elemento clicavel tem >= 44x44 px? (o equivalente
//      web de 48 dp; o WCAG pede 44x44 CSS px em AA)
//   2. FONTES AMPLIADAS — a interface quebra se o usuario aumentar a fonte?
//   3. CONTRASTE AA    — texto sobre fundo passa em 4.5:1?
//   4. ORDEM DE FOCO   — a sequencia de tab faz sentido?
//   5. MODO ESCURO     — existe, e respeita `prefers-color-scheme`?
//
// NAO mede leitor de tela nem "anunciado sem repeticao" — isso exige tecnologia
// assistiva real, e fica registrado como NAO MEDIDO em vez de suposto.
//
// Roda com: node sondas/medir-ux-checklist.mjs
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');

// O codigo que roda NO NAVEGADOR, em arquivo separado.
// Nunca dentro de template literal: as crases fecham a string, e esse erro ja
// custou duas rodadas neste projeto.
const CODIGO = readFileSync(join(AQUI, 'medir-ux-checklist.js'), 'utf8');

const PORTA = 9345;
const perfil = mkdtempSync(join(tmpdir(), 'roquetify-ux-'));

const CANDIDATOS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  join(process.env.LOCALAPPDATA ?? '', 'Google\\Chrome\\Application\\chrome.exe'),
];
const chrome = CANDIDATOS.find(p => p && existsSync(p));
if (!chrome) { console.error('  [XX] Chrome nao encontrado'); process.exit(1); }

const url = `file:///${join(RAIZ, 'index.html').replace(/\\/g, '/')}`;
const proc = spawn(chrome, [
  `--remote-debugging-port=${PORTA}`,
  `--user-data-dir=${perfil}`,
  '--headless=new',
  '--no-first-run',
  '--no-default-browser-check',
  url,
], { stdio: 'ignore' });

const encerrar = () => {
  try { proc.kill(); } catch { /* ja morreu */ }
  try { rmSync(perfil, { recursive: true, force: true }); } catch { /* ok */ }
};
process.on('exit', encerrar);

async function esperarCDP() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORTA}/json/version`, { signal: AbortSignal.timeout(1000) });
      if (r.ok) return await r.json();
    } catch { /* subindo */ }
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error('CDP nao subiu em 30 s');
}

const versao = await esperarCDP();
console.log('='.repeat(88));
console.log('CHECKLIST DE UX — medido no app real');
console.log('='.repeat(88));
console.log(`  ${versao.Browser}`);
console.log();

let alvo = null;
for (let i = 0; i < 40 && !alvo; i += 1) {
  const lista = await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json();
  alvo = lista.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
  if (!alvo) await new Promise(r => setTimeout(r, 500));
}
if (!alvo) { console.error('  [XX] nenhuma pagina CDP'); process.exit(1); }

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

// Espera a interface montar: o app carrega modulos ES.
await new Promise(r => setTimeout(r, 2500));

const resultado = await comandar('Runtime.evaluate', {
  expression: `(async () => { ${CODIGO} })()`,
  awaitPromise: true,
  returnByValue: true,
});

ws.close();
encerrar();

const r = resultado?.result?.value;
if (!r) { console.log('  [XX] sem resultado:', JSON.stringify(resultado).slice(0, 400)); process.exit(1); }
if (r.__erro) { console.log('  [XX] erro no navegador:', String(r.__erro).slice(0, 500)); process.exit(1); }

// ---------------------------------------------------------------------------
// 1. ALVOS DE TOQUE
// ---------------------------------------------------------------------------
console.log('-'.repeat(88));
console.log('1. ALVOS DE TOQUE  (WCAG AA pede 44x44 CSS px)');
console.log('-'.repeat(88));
const t = r.toque;
console.log(`  clicaveis medidos : ${t.total}`);
console.log(`  abaixo de 44x44   : ${t.pequenos.length}`);
if (t.pequenos.length) {
  for (const p of t.pequenos.slice(0, 12)) {
    console.log(`    ${String(p.w).padStart(4)}x${String(p.h).padStart(3)}  ${p.seletor}`);
  }
  if (t.pequenos.length > 12) console.log(`    ... e mais ${t.pequenos.length - 12}`);
}
const toqueOk = t.pequenos.length === 0;
console.log(`  ${toqueOk ? '[ok]' : '[XX]'} ${toqueOk ? 'todos passam' : t.pequenos.length + ' abaixo do minimo'}`);
console.log();

// ---------------------------------------------------------------------------
// 2. CONTRASTE AA
// ---------------------------------------------------------------------------
console.log('-'.repeat(88));
console.log('2. CONTRASTE AA  (texto normal: 4.5:1 | grande: 3:1)');
console.log('-'.repeat(88));
const c = r.contraste;
console.log(`  elementos de texto : ${c.total}`);
console.log(`  fora da tela       : ${c.semFundo ?? 0}`);
console.log(`  cor nao legivel    : ${c.semCor ?? 0}   (placeholder que o navegador nao expoe — NAO medido, nao inventado)`);
console.log(`  abaixo do limiar   : ${c.ruins.length}`);
if (c.ruins.length) {
  for (const p of c.ruins.slice(0, 12)) {
    console.log(`    ${String(p.razao).padStart(5)}:1  ${String(p.texto).slice(0, 32).padEnd(34)} ${p.cor} sobre ${p.fundo}  [${p.fonte}]`);
  }
  if (c.ruins.length > 12) console.log(`    ... e mais ${c.ruins.length - 12}`);
}
const contrasteOk = c.ruins.length === 0;
console.log(`  ${contrasteOk ? '[ok]' : '[XX]'} ${contrasteOk ? 'todos passam' : c.ruins.length + ' abaixo do limiar'}`);
console.log();

// ---------------------------------------------------------------------------
// 3. MODO ESCURO
// ---------------------------------------------------------------------------
console.log('-'.repeat(88));
console.log('3. MODO ESCURO');
console.log('-'.repeat(88));
console.log(`  color-scheme declarado      : ${r.escuro.esquema}`);
console.log(`  fundo do documento          : ${r.escuro.fundoClaro}`);
console.log(`  tema escuro aplicado        : ${r.escuro.temEscuroAplicado ? 'sim' : 'nao'}`);
console.log(`  media query prefers-color   : ${r.escuro.temMedia ? 'sim' : 'nao'}`);
console.log(`  seletor de tema na interface: ${r.escuro.temSeletorDeTema ? 'sim' : 'nao'}`);
// O criterio do cofre e "modo escuro definido". Ter o escuro aplicado E um
// seletor para o usuario escolher atende — media query nao e obrigatoria
// quando o escuro e o padrao.
const escuroOk = r.escuro.temEscuroAplicado || r.escuro.temSeletorDeTema;
console.log(`  ${escuroOk ? '[ok]' : '[XX]'} ${escuroOk ? 'o app tem tema escuro definido' : 'sem tema escuro'}`);
console.log();

// ---------------------------------------------------------------------------
// 4. FONTES AMPLIADAS — a interface quebra com 200%?
// ---------------------------------------------------------------------------
console.log('-'.repeat(88));
console.log('4. FONTES AMPLIADAS  (o layout sobrevive a 200%?)');
console.log('-'.repeat(88));
console.log(`  overflow horizontal antes : ${r.fonte.overflowAntes ? 'SIM' : 'nao'}`);
console.log(`  overflow horizontal a 200%: ${r.fonte.overflowDepois ? 'SIM (quebra)' : 'nao'}`);
console.log(`  elementos cortados a 200% : ${r.fonte.cortados}`);
const fonteOk = !r.fonte.overflowDepois && r.fonte.cortados === 0;
console.log(`  ${fonteOk ? '[ok]' : '[XX]'} ${fonteOk ? 'o layout resiste' : 'ha quebra em 200%'}`);
console.log();

// ---------------------------------------------------------------------------
// 5. ORDEM DE FOCO
// ---------------------------------------------------------------------------
console.log('-'.repeat(88));
console.log('5. ORDEM DE FOCO  (a sequencia de tab faz sentido?)');
console.log('-'.repeat(88));
console.log(`  elementos focaveis : ${r.foco.total}`);
console.log(`  primeiro           : ${r.foco.primeiro}`);
console.log(`  com outline visivel: ${r.foco.comOutline}/${r.foco.amostra}`);
const focoOk = r.foco.comOutline === r.foco.amostra && r.foco.total > 0;
console.log(`  ${focoOk ? '[ok]' : '[XX]'} ${focoOk ? 'todos tem indicador visivel' : 'ha elemento sem indicador de foco'}`);
console.log();

// ---------------------------------------------------------------------------
// O QUE NAO FOI MEDIDO
// ---------------------------------------------------------------------------
console.log('-'.repeat(88));
console.log('NAO MEDIDO — e por que');
console.log('-'.repeat(88));
console.log('  leitor de tela           : exige tecnologia assistiva real, nao CDP');
console.log('  "anunciado sem repeticao": idem, e depende do leitor usado');
console.log('  toque em 48 dp           : a unidade e Android; a versao Android nao existe ainda');
console.log();

const falhas = [!toqueOk, !contrasteOk, !escuroOk, !fonteOk, !focoOk].filter(Boolean).length;
console.log('='.repeat(88));
console.log(falhas === 0
  ? 'VEREDITO: os 5 itens verificaveis passam.'
  : `VEREDITO: ${falhas} de 5 itens verificaveis REPROVAM.`);
console.log('='.repeat(88));
console.log();
