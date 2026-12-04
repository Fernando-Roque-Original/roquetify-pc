// MEDICAO: o Roquetify esta pronto para virar app de CELULAR?
//
// ===========================================================================
// POR QUE ESTA SONDA EXISTE
// ===========================================================================
// O operador foi explicito:
//
//   "o que estamos fazendo e bom porem temos que ter ciencia que futuramente
//    sera um app tanto desktop quanto mobile"
//
// **"Ter ciencia" exige MEDIR o acoplamento de plataforma, nao supor.** As
// perguntas concretas:
//
//   1. O app do NAVEGADOR usa algo que so existe no desktop?
//   2. O SERVIDOR depende de binario externo? (o que inviabilizaria o celular)
//   3. Quanto do codigo e NAVEGADOR e quanto e SERVIDOR?
//   4. O app funciona sozinho, sem servidor? (offline no celular)
//
// ===========================================================================
// A CLASSIFICACAO E POR GRAFO DE IMPORTS, NAO POR CONTEUDO
// ===========================================================================
// MEDIDO, e foi um erro meu: classifiquei `spotify-auth.mjs` como "modulo de
// navegador que importa node:crypto" — **porque o conteudo dele tem `node:`**.
//
// O grafo mostra o contrario: **so o `server.mjs` o carrega.** O modulo nunca
// chega ao navegador.
//
// > **Classificar por conteudo mede o que o arquivo TEM. Classificar por grafo
// > mede o que o arquivo ALCANCA.** Sao coisas diferentes, e a segunda e a que
// > importa para portabilidade.
//
// Roda com: node sondas/medir-portabilidade.mjs
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '..');

/** Fecha o alcance de imports a partir de um ponto de entrada. */
function alcance(entrada) {
  const vistos = new Set();
  const fila = [resolve(entrada)];
  while (fila.length) {
    const f = fila.shift();
    if (vistos.has(f) || !existsSync(f)) continue;
    vistos.add(f);
    let texto;
    try { texto = readFileSync(f, 'utf8'); } catch { continue; }
    // =======================================================================
    // O `?v=` PRECISA ENTRAR NO PADRAO — e o primeiro erro desta sonda
    // =======================================================================
    // MEDIDO: a primeira versao usava `/from\s+['"](\.[^'"]+\.m?js)['"]/g`, que
    // exige `.mjs` colado na aspa. **Todo import do app tem `?v=73` no meio:**
    //
    //     import { ... } from "../src/volume.mjs?v=73";
    //                                 ↑ o regex nao casava
    //
    // Resultado: o alcance do NAVEGADOR deu **1 arquivo** — o proprio `app.js`.
    // **Um numero pequeno demais e o alarme, nao o resultado.**
    //
    // O padrao aceita a query e ignora na resolucao do caminho: o arquivo em
    // disco e `volume.mjs`, e o `?v=` e so a chave de cache.
    for (const m of texto.matchAll(/from\s+['"](\.[^'"]+?\.m?js)(?:\?[^'"]*)?['"]/g)) {
      fila.push(resolve(dirname(f), m[1]));
    }
  }
  return vistos;
}

/** O que cada arquivo ALCANCADO importa de `node:`. */
function importsDeNode(arquivos) {
  const achados = new Map();
  for (const f of arquivos) {
    let texto;
    try { texto = readFileSync(f, 'utf8'); } catch { continue; }
    for (const m of texto.matchAll(/from\s+['"]node:([\w/]+)['"]/g)) {
      const lista = achados.get(f) ?? [];
      lista.push(m[1]);
      achados.set(f, lista);
    }
  }
  return achados;
}

/** APIs que existem no desktop e NAO no celular. */
// Cada uma com o padrao JA ESCAPADO. Montar `RegExp` a partir de texto livre
// foi o segundo erro desta sonda: `require(` virou `/require(/g` e estourou
// `Unterminated group`.
const SO_DESKTOP = [
  ['showDirectoryPicker', /showDirectoryPicker/g],
  ['showSaveFilePicker', /showSaveFilePicker/g],
  ['showOpenFilePicker', /showOpenFilePicker/g],
  ['roquetifyDesktop', /roquetifyDesktop/g],
  ['require(', /\brequire\s*\(/g],
  ['process.platform', /process\.platform/g],
];

/** APIs que funcionam nos DOIS — e vale registrar quais ja sao usadas. */
const AMBOS = [
  ['mediaSession', /mediaSession/g],
  ['navigator.storage', /navigator\.storage/g],
  ['caches', /\bcaches\b/g],
  ['serviceWorker', /serviceWorker/g],
  ['AudioContext', /AudioContext/g],
];

console.log('='.repeat(90));
console.log('O ROQUETIFY ESTA PRONTO PARA VIRAR APP DE CELULAR?');
console.log('='.repeat(90));
console.log();

// ---------------------------------------------------------------------------
// 1. OS DOIS ALCANCES
// ---------------------------------------------------------------------------
const nav = alcance(join(RAIZ, 'src', 'app.js'));
const srv = alcance(join(RAIZ, 'server.mjs'));
const ele = alcance(join(RAIZ, 'electron', 'main.mjs'));

console.log('-'.repeat(90));
console.log('1. OS TRES ALCANCES');
console.log('-'.repeat(90));
console.log(`  NAVEGADOR (src/app.js)     : ${nav.size} arquivos`);
console.log(`  SERVIDOR  (server.mjs)     : ${srv.size} arquivos`);
console.log(`  DESKTOP   (electron/main)  : ${ele.size} arquivos`);
const soNoEle = [...ele].filter((f) => !nav.has(f) && !srv.has(f));
console.log(`  exclusivos do DESKTOP      : ${soNoEle.length}`);
soNoEle.forEach((f) => console.log(`      ${f.replace(RAIZ, '').replace(/\\/g, '/')}`));
console.log();

// ---------------------------------------------------------------------------
// 2. O APP DO NAVEGADOR E PORTATIL?
// ---------------------------------------------------------------------------
console.log('-'.repeat(90));
console.log('2. O APP DO NAVEGADOR USA ALGO DE NODE?  (quebraria no celular)');
console.log('-'.repeat(90));
const nodeNoNav = importsDeNode(nav);
if (nodeNoNav.size === 0) {
  console.log('  [ok] NENHUM dos ' + nav.size + ' arquivos importa node:');
  console.log('       O app do navegador e 100% portatil para celular.');
} else {
  for (const [f, libs] of nodeNoNav) {
    console.log(`  [XX] ${f.replace(RAIZ, '')} -> ${libs.join(', ')}`);
  }
}
console.log();

// ---------------------------------------------------------------------------
// 3. O SERVIDOR DEPENDE DE BINARIO EXTERNO?
// ---------------------------------------------------------------------------
console.log('-'.repeat(90));
console.log('3. O SERVIDOR DEPENDE DE BINARIO EXTERNO?  (inviabilizaria o celular)');
console.log('-'.repeat(90));
const fonteServidor = readFileSync(join(RAIZ, 'server.mjs'), 'utf8');
// Procura USO, nao mencao: `spawn(`, `execFile(`, `execSync(`.
const usaBinario = /\b(?:spawn|execFile|execFileSync|execSync|fork)\s*\(/.test(fonteServidor);
console.log(`  chama spawn/exec/fork?  ${usaBinario ? 'SIM' : 'NAO'}`);
const libs = importsDeNode(srv);
const todasLibs = new Set([...libs.values()].flat());
console.log(`  libs node: do alcance do servidor: ${[...todasLibs].sort().join(', ') || '(nenhuma)'}`);
const pesadas = [...todasLibs].filter((l) => /^(?:child_process|worker_threads|net|dgram|cluster)$/.test(l));
console.log(`  ${pesadas.length === 0 ? '[ok]' : '[XX]'} libs problematicas em mobile: ${pesadas.join(', ') || 'nenhuma'}`);
console.log();

// ---------------------------------------------------------------------------
// 4. APIs SO-DESKTOP NO APP
// ---------------------------------------------------------------------------
console.log('-'.repeat(90));
console.log('4. O APP USA APIs QUE SO EXISTEM NO DESKTOP?');
console.log('-'.repeat(90));
let achouAlguma = false;
for (const f of nav) {
  let texto;
  try { texto = readFileSync(f, 'utf8'); } catch { continue; }
  // Sem os comentarios: uma MENCAO num comentario nao e uso.
  const codigo = texto.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [nome, re] of SO_DESKTOP) {
    const n = [...codigo.matchAll(re)].length;
    if (n > 0) {
      achouAlguma = true;
      console.log(`  [!!] ${f.replace(RAIZ, '')}: "${nome}" ${n}x`);
    }
  }
}
if (!achouAlguma) console.log('  [ok] nenhuma API so-desktop no alcance do navegador');
console.log();

// ---------------------------------------------------------------------------
// 5. APIs QUE FUNCIONAM NOS DOIS — o app ja usa?
// ---------------------------------------------------------------------------
console.log('-'.repeat(90));
console.log('5. APIs QUE FUNCIONAM EM DESKTOP **E** CELULAR — o app ja usa?');
console.log('-'.repeat(90));
for (const [nome, re] of AMBOS) {
  let total = 0;
  for (const f of nav) {
    let texto;
    try { texto = readFileSync(f, 'utf8'); } catch { continue; }
    const codigo = texto.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    re.lastIndex = 0;
    total += [...codigo.matchAll(re)].length;
  }
  console.log(`  ${total > 0 ? '[ok]' : '[--]'} ${nome.padEnd(20)} ${total} uso(s)`);
}
console.log();

// ---------------------------------------------------------------------------
// 6. O APP FUNCIONA SEM SERVIDOR?
// ---------------------------------------------------------------------------
console.log('-'.repeat(90));
console.log('6. O APP DEPENDE DO SERVIDOR PARA TOCAR?');
console.log('-'.repeat(90));
const app = readFileSync(join(RAIZ, 'src', 'app.js'), 'utf8');
const chamadasApi = [...app.matchAll(/['"`]\/api\/([\w-]+)/g)].map((m) => m[1]);
const unicas = [...new Set(chamadasApi)].sort();
console.log(`  rotas /api/ usadas pelo app: ${unicas.length}`);
console.log(`  ${unicas.join(', ')}`);
console.log();
const sw = readFileSync(join(RAIZ, 'sw.js'), 'utf8');
// =========================================================================
// O `SHELL` TEM `.mjs` **E** `.js` — e o filtro de um so acusou cinco ausencias
// =========================================================================
// MEDIDO: o regex era `\.mjs`, e o `SHELL` lista os dois tipos:
//
//     L21: "./src/app.js?v=138",           <- .js
//     L22: "./src/data.js",               <- .js
//     L23: "./src/search.js",             <- .js
//     L24: "./src/session.js",            <- .js
//     L25: "./src/spicetify-compat.js"    <- .js
//
// **Cinco "ausencias" que eram o filtro, nao o app.** A sonda acusou um defeito
// que nao existe, e custou tres rodadas para descobrir.
//
// **A LICAO, e e a nona vez no mesmo dia:** um filtro que cobre PARTE do
// conjunto, e uma conclusao sobre o TODO. O `sw.test.js` sempre soube que os
// cinco estao la (5/5 passando) — **o teste certo ja existia, e eu escrevi
// outro pior em paralelo.**
const noShell = [...sw.matchAll(/"(\.\/src\/[\w.-]+\.(?:m?js))(?:\?v=\d+)?"/g)].map((m) => m[1]);
console.log(`  modulos no pre-cache do service worker: ${noShell.length}`);
// =========================================================================
// A COMPARACAO PRECISA NORMALIZAR A BARRA — e este foi o OITAVO erro do dia
// =========================================================================
// MEDIDO: a primeira versao fazia
//
//     navRel.filter((f) => !noShell.some((s) => f.endsWith(s.replace('./', ''))))
//
// com `navRel` produzindo `/src/app.js` (barra INICIAL, do `replace(RAIZ,'')`)
// e `noShell` produzindo `src/app.js` (sem barra). **O `endsWith` nunca casava**
// — e a sonda acusou **5 modulos fora do pre-cache** que **estavam todos la**.
//
// **Comparacao de string que sempre falha e indistinguivel de "nao existe".**
// Normalizar os dois lados e o minimo.
const normalizar = (p) => p.replace(/\\/g, '/').replace(/^\.?\//, '');
const shellNorm = noShell.map(normalizar);
const navRel = [...nav].map((f) => f.replace(RAIZ, ''));
const faltamNoShell = navRel
  .map(normalizar)
  .filter((f) => !shellNorm.includes(f));
console.log(`  ${faltamNoShell.length === 0 ? '[ok] todos no pre-cache' : `[!!] ${faltamNoShell.length} FORA do pre-cache`}`);
faltamNoShell.slice(0, 12).forEach((f) => console.log(`      /${f}`));
console.log();

console.log('='.repeat(90));
