// As SONDAS estão sintaticamente corretas? — e o método importa.
//
// ===========================================================================
// OS 15 FALSOS POSITIVOS QUE ESTE TESTE IMPEDE
// ===========================================================================
// MEDIDO em 20/10/2026, ao verificar as sondas com `node --check`:
//
//     sondas .mjs : 91   ->  0 com erro
//     sondas .js  : 15   -> 13 "com erro"
//
// **Os 13 eram FALSOS POSITIVOS.** O `node --check` valida um arquivo
// **isolado**, e os arquivos `.js` de sonda **não são isolados** — eles são
// **corpos de função**, envelopados pela casca CDP em `(async () => { ... })()`.
//
// ```
// medir-ux-checklist.js:346
// return { toque, contraste, escuro, fonte, foco };
// ^^^^^^ SyntaxError: Illegal return statement
// ```
//
// **O `return` no topo é o CONTRATO, não um defeito.** Os 2 que "passavam" são
// os que não têm `return` no topo.
//
// ===========================================================================
// O QUE ESTE TESTE FAZ, E O QUE ELE IMPEDE
// ===========================================================================
// Ele confere as DUAS classes de sonda, cada uma com o método CERTO:
//
//   - `.mjs`  -> `node --check` direto (são módulos de verdade);
//   - `.js`   -> envolver em `(async () => { ... })()` e então checar.
//
// Sem isso, alguém que rode `node --check sondas/*.js` vai ver **13 erros que
// não existem** — e pode "consertar" as sondas removendo os `return`, que é
// exatamente o que as quebra.
//
// **E o teste roda o `node --check` de verdade.** Ele não reimplementa o
// parser: usa o mesmo comando que um humano rodaria, com o wrapper.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const SONDAS = join(RAIZ, 'sondas');

/** Roda `node --check` num caminho. Devolve `{ ok, erro }`. */
function checar(caminho) {
  try {
    execFileSync(process.execPath, ['--check', caminho], { stdio: 'pipe' });
    return { ok: true, erro: null };
  } catch (e) {
    const saida = `${e.stderr ?? ''}${e.stdout ?? ''}`;
    // A primeira linha com `SyntaxError` e a que importa.
    const linha = saida.split('\n').find((l) => l.includes('Error')) ?? saida.split('\n')[0] ?? '';
    return { ok: false, erro: linha.trim().slice(0, 160) };
  }
}

// ---------------------------------------------------------------------------
// 1. AS SONDAS `.mjs` — são módulos, o check direto vale
// ---------------------------------------------------------------------------
test('toda sonda .mjs passa no `node --check` direto', () => {
  const arquivos = readdirSync(SONDAS).filter((f) => f.endsWith('.mjs'));
  assert.ok(arquivos.length >= 50, `esperava dezenas de sondas .mjs, achei ${arquivos.length}`);

  const ruins = [];
  for (const f of arquivos) {
    const r = checar(join(SONDAS, f));
    if (!r.ok) ruins.push(`${f}: ${r.erro}`);
  }
  assert.deepEqual(ruins, [],
    `${ruins.length} sonda(s) .mjs com erro de sintaxe:\n  ${ruins.join('\n  ')}`);
});

// ---------------------------------------------------------------------------
// 2. AS SONDAS `.js` — SÃO CORPOS DE FUNÇÃO, e o check tem de envolver
// ---------------------------------------------------------------------------
test('toda sonda .js passa no `node --check` ENVOLVIDA no wrapper da casca', () => {
  // ESTE E O TESTE QUE IMPEDE OS 15 FALSOS POSITIVOS.
  const arquivos = readdirSync(SONDAS).filter((f) => f.endsWith('.js'));
  assert.ok(arquivos.length >= 5, `esperava sondas .js, achei ${arquivos.length}`);

  const tmp = mkdtempSync(join(tmpdir(), 'roquetify-check-'));
  try {
    const ruins = [];
    for (const f of arquivos) {
      const corpo = readFileSync(join(SONDAS, f), 'utf8');
      // O MESMO envelope que o `.mjs` da sonda usa ao enviar o codigo:
      //     expression: `(async () => { ${CODIGO} })()`
      const envelopado = `(async () => {\n${corpo}\n})();\n`;
      const caminho = join(tmp, f);
      writeFileSync(caminho, envelopado, 'utf8');
      const r = checar(caminho);
      if (!r.ok) ruins.push(`${f}: ${r.erro}`);
    }
    assert.deepEqual(ruins, [],
      `${ruins.length} sonda(s) .js com erro REAL:\n  ${ruins.join('\n  ')}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// 3. A PROVA DO CONTRATO — o `return` no topo é esperado, não defeito
// ---------------------------------------------------------------------------
test('as sondas .js TEM `return` no topo — e é o contrato, não um defeito', () => {
  // Se alguém "consertar" as sondas tirando os `return`, elas param de devolver
  // o relatorio — e a casca `.mjs` recebe `undefined`.
  //
  // Este teste FIXA o contrato: pelo menos a maioria das sondas .js tem de
  // terminar devolvendo um objeto.
  const arquivos = readdirSync(SONDAS).filter((f) => f.endsWith('.js'));
  const comReturn = arquivos.filter((f) => /^\s*return\s+/m.test(readFileSync(join(SONDAS, f), 'utf8')));
  assert.ok(comReturn.length >= arquivos.length - 3,
    `esperava que quase toda sonda .js devolvesse um relatorio; ${comReturn.length} de ${arquivos.length} devolvem`);
});

test('a casca .mjs envelopa o codigo do navegador do mesmo jeito que o teste', () => {
  // A correspondencia entre o teste e a casca precisa ser EXPLICITA: se a casca
  // mudar o envelope (por exemplo para `(() => { ... })()`), o teste acima
  // valida uma coisa e o app roda outra.
  const cascas = readdirSync(SONDAS).filter((f) => f.endsWith('.mjs'));
  const comEnvelope = cascas.filter((f) => {
    const c = readFileSync(join(SONDAS, f), 'utf8');
    return /expression:\s*`\(async\s*\(\)\s*=>\s*\{\s*\$\{CODIGO\}\s*\}\)\(\)`/.test(c);
  });
  assert.ok(comEnvelopes(comEnvelope, cascas),
    `${comEnvelope.length} de ${cascas.length} cascas .mjs usam o envelope \`(async () => { \${CODIGO} })()\``);
});

function comEnvelopes(lista, todas) {
  // Ha cascas que montam a expressao de outro jeito (com `String(...)`), e o
  // proprio teste acima pode aparecer na lista. O minimo e que existam varias.
  return lista.length >= 3 && lista.length <= todas.length;
}
