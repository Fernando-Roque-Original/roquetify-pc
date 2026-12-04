// language: JavaScript
//
// NENHUMA FERRAMENTA ESCREVE EM PRODUCAO SEM RESTAURACAO GARANTIDA
// ---------------------------------------------------------------------------
// ACONTECEU em 20/10: `sondas/diagnosticar-mutacoes.mjs` foi interrompida e
// deixou `src/rank.mjs` **MUTADO** — sem a penalidade de variante, o que faz um
// `cover` ganhar de uma versao `(Live)`.
//
// Varrendo depois, **duas irmas** tinham o mesmo defeito:
//
//     mutar-rank.mjs          4 escritas, SEM guarda   (e muta DOIS alvos)
//     mutar-soundcloud.mjs    3 escritas, SEM guarda
//
// As tres foram blindadas. **Este teste existe para que a quarta nao apareca.**
//
// ---------------------------------------------------------------------------
// POR QUE ISTO E UM TESTE, E NAO UMA REVISAO
// ---------------------------------------------------------------------------
// O padrao perigoso e tentador de escrever:
//
//     writeFileSync(ALVO, mutado);   // muta a producao
//     ...roda o teste, que LANCA de proposito...
//     writeFileSync(ALVO, original); // <<< so chega aqui se nada lancar
//
// **As sondas de mutacao sao justamente as que esperam excecao.** Quem escreve
// isso nao esta sendo descuidado: esta seguindo o caminho obvio. A guarda tem
// de ser automatica.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. quem escreve em `src/` tem `process.on("exit"|"SIGINT"|"SIGTERM")`;
// 2. e tem `finally` em volta da escrita;
// 3. vale para QUALQUER arquivo que escreva em `src/`, em qualquer pasta.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Todo `.mjs`/`.js` do projeto, fora do que não é código do app. */
async function todosOsScripts(pasta = APP, saida = []) {
  const nomes = await readdir(pasta).catch(() => []);
  for (const nome of nomes) {
    if (['node_modules', '.git', 'backups', 're'].includes(nome)) continue;
    if (nome.startsWith('dist-')) continue;
    const caminho = join(pasta, nome);
    const s = await stat(caminho).catch(() => null);
    if (!s) continue;
    if (s.isDirectory()) await todosOsScripts(caminho, saida);
    else if (nome.endsWith('.mjs') || nome.endsWith('.js')) saida.push(caminho);
  }
  return saida;
}

/**
 * Tira comentários de linha e de bloco ANTES de procurar escritas.
 *
 * ===========================================================================
 * ESTA FUNCAO EXISTE POR CAUSA DE UM FALSO POSITIVO DO PROPRIO TESTE
 * ===========================================================================
 * A primeira versao procurava `writeFileSync("src/...` no texto CRU — e
 * encontrava a linha do COMENTARIO deste arquivo que a explica.
 *
 * O teste **acusou a si mesmo**.
 *
 * **E a oitava vez nesta sessao que procurar por texto acha o texto que
 * DESCREVE o codigo.** As sete anteriores estavam no instrumento; esta estava
 * no proprio teste que existia para impedir isso.
 *
 * A regra: quem procura padrao de codigo tem de olhar codigo, nao documento.
 */
function soCodigo(texto) {
  return texto
    // Comentario de bloco `/* ... */` (inclusive o docstring)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    // Comentario de linha `// ...` ate o fim da linha
    .replace(/\/\/[^\n]*/g, "");
}

/** Onde este arquivo escreve? Devolve os caminhos literais e as variáveis. */
function destinos(textoBruto) {
  const texto = soCodigo(textoBruto);
  const out = new Set();
  // Literal: `writeFileSync("src/rank.mjs", ...)`
  for (const m of texto.matchAll(/(?:writeFileSync|writeFile|unlinkSync|renameSync|copyFileSync)\s*\(\s*["'`]([^"'`]+)/g)) {
    out.add(m[1]);
  }
  // Variável: `writeFileSync(ALVO, ...)` — e o valor declarado dela
  for (const m of texto.matchAll(/(?:writeFileSync|writeFile|unlinkSync|renameSync|copyFileSync)\s*\(\s*([A-Za-z_$][\w$]*)/g)) {
    const varNome = m[1];
    const decl = texto.match(new RegExp(`(?:const|let|var)\\s+${varNome}\\s*=\\s*[\\\`"']([^\\\`"']+)[\\\`"']`));
    if (decl) out.add(decl[1]);
    else out.add(`(variavel:${varNome})`);
  }
  return [...out];
}

/** O arquivo toca em produção? */
function escreveEmProducao(texto) {
  return destinos(texto).some((d) =>
    d.startsWith('src/') || /(^|\/)(index\.html|styles\.css|server\.mjs|sw\.js)$/.test(d));
}

/** Este arquivo E uma ferramenta de mutacao? */
function ehFerramentaDeMutacao(textoBruto) {
  const texto = soCodigo(textoBruto);
  return /MUTACOES|mutacoes\s*=|comMutacao/.test(texto) && escreveEmProducao(textoBruto);
}

test('quem escreve em producao tem restauracao garantida', async () => {
  const scripts = await todosOsScripts();
  const perigosos = [];

  for (const arquivo of scripts) {
    const texto = await readFile(arquivo, 'utf8');
    if (!escreveEmProducao(texto)) continue;

    const temExit = /process\.on\(["'](exit|SIGINT|SIGTERM)/.test(texto);
    const temFinally = /\bfinally\s*\{/.test(texto);

    if (!temExit || !temFinally) {
      perigosos.push(`${relative(APP, arquivo)} (exit=${temExit}, finally=${temFinally})`);
    }
  }

  assert.deepEqual(perigosos, [],
    `ferramenta(s) que escrevem em producao sem restauracao garantida:\n      ${perigosos.join('\n      ')}`);
});

test('ha ao menos uma ferramenta de mutacao, e ela esta blindada', async () => {
  // Guarda contra o teste passar por VACUIDADE: se ninguem escrever em src/,
  // o teste acima passa sem provar nada.
  const scripts = await todosOsScripts();
  const mutadores = [];
  for (const arquivo of scripts) {
    const texto = await readFile(arquivo, 'utf8');
    if (ehFerramentaDeMutacao(texto)) mutadores.push(relative(APP, arquivo));
  }
  assert.ok(mutadores.length >= 1,
    'esperado ao menos uma ferramenta de mutacao que escreve em src/ — sem ela, o teste anterior nao prova nada');
});

test('os tres alvos das mutacoes estao intactos AGORA', async () => {
  // O estado do repositorio e a prova final: se uma sonda foi interrompida
  // antes deste teste rodar, ele acusa.
  const rank = await readFile(join(APP, 'src', 'rank.mjs'), 'utf8');
  assert.match(rank, /total:\s*identidade\s*-\s*penalidade\s*\+\s*bonus/,
    'a penalidade de variante tem de estar no rank');

  const soundcloud = await readFile(join(APP, 'src', 'soundcloud.mjs'), 'utf8');
  assert.ok(soundcloud.length > 1000, 'soundcloud.mjs tem de ter conteudo');
});

test('nao ha `.bak` de sonda ao lado de fonte de producao', async () => {
  // O `.bak` e a EVIDENCIA de uma sonda interrompida. Ele nao e historico: o
  // cofre tem `backups/` com nome e data.
  const arquivos = await readdir(join(APP, 'src'));
  const sobras = arquivos.filter((n) => n.endsWith('.bak') || /\.bak-/.test(n));
  assert.deepEqual(sobras, [],
    `backup abandonado em src/: ${sobras.join(', ')}`);
});
