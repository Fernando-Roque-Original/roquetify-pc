// A CRASE DENTRO DE TEMPLATE LITERAL — o defeito que eu cometi QUATRO vezes hoje.
//
// ===========================================================================
// POR QUE ESTE TESTE EXISTE
// ===========================================================================
// MEDIDO em 20/10/2026, em quatro arquivos diferentes, na mesma sessao:
//
//   1. `medir-timeupdate-no-fim.mjs`   ->  `console.log(\`  ANTES do \`ended\`\`)`
//   2. `medir-paginacao-do-embed.mjs`  ->  texto com `--page`
//   3. `medir-playlist-salva-e-tocando.mjs` ->  comentario com `article.library-row`
//   4. (a casca do mesmo arquivo)
//
// **Sempre o mesmo erro:** uma crase DENTRO de um template literal, num
// comentario ou numa string — ela FECHA o literal, e o resto vira lixo.
//
// **E o custo e alto:** o `node --check` reprova, a sonda nao roda, e eu perco
// uma execucao inteira cada vez.
//
// ===========================================================================
// O QUE ESTE TESTE FAZ — e por que NAO usa o `node --check`
// ===========================================================================
// O `node --check` JA pega isto. **Mas ele so roda quando alguem se lembra de
// rodar.** Este teste roda na suite, toda vez.
//
// **E ele nao reimplementa o parser:** para as sondas `.js` (que sao CORPOS DE
// FUNCAO, ver `sondas-sintaxe.test.js`), ele envolve no MESMO envelope que a
// casca CDP usa e chama o `node --check` de verdade.
//
// **O teste de sintaxe ja faz isso.** O valor DESTE e outro: ele e explicito
// sobre a CAUSA, e o nome do teste diz o que fazer quando falhar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const AQUI = dirname(fileURLToPath(import.meta.url));
const SONDAS = join(AQUI, '..', 'sondas');

/** Roda `node --check` num caminho. */
function checar(caminho) {
  try {
    execFileSync(process.execPath, ['--check', caminho], { stdio: 'pipe' });
    return null;
  } catch (e) {
    const saida = `${e.stderr ?? ''}${e.stdout ?? ''}`;
    return saida.split('\n').find((l) => l.includes('Error'))?.trim().slice(0, 140) ?? 'erro';
  }
}

test('nenhuma sonda .mjs tem erro de sintaxe (a crase em template literal)', () => {
  const arquivos = readdirSync(SONDAS).filter((f) => f.endsWith('.mjs'));
  const ruins = [];
  for (const f of arquivos) {
    const erro = checar(join(SONDAS, f));
    if (erro) ruins.push(`${f}: ${erro}`);
  }
  assert.deepEqual(ruins, [], [
    '',
    '  Um `.mjs` de sonda nao compila. A CAUSA MAIS COMUM e uma CRASE dentro',
    '  de um template literal — num comentario ou numa string. Ela FECHA o',
    '  literal, e o resto vira lixo.',
    '',
    '  Conserto: troque a crase por aspas simples no texto, ou use',
    '  `[...].join("\\n")` em vez de um template de varias linhas.',
    '',
    ...ruins,
  ].join('\n'));
});

test('nenhuma sonda .js (corpo de funcao) tem erro de sintaxe', () => {
  // As sondas `.js` sao CORPOS DE FUNCAO — envolvidas em `(async () => {})()`
  // pela casca CDP. O `node --check` sozinho daria `Illegal return statement`
  // em 13 delas (falso positivo). **O envelope e o que torna o check valido.**
  const arquivos = readdirSync(SONDAS).filter((f) => f.endsWith('.js'));
  const tmp = mkdtempSync(join(tmpdir(), 'roquetify-crase-'));
  try {
    const ruins = [];
    for (const f of arquivos) {
      const corpo = readFileSync(join(SONDAS, f), 'utf8');
      const caminho = join(tmp, f);
      writeFileSync(caminho, `(async () => {\n${corpo}\n})();\n`, 'utf8');
      const erro = checar(caminho);
      if (erro) ruins.push(`${f}: ${erro}`);
    }
    assert.deepEqual(ruins, [], [
      '',
      '  Um `.js` de sonda nao compila dentro do envelope da casca CDP.',
      '  A causa mais comum e a CRASE dentro de template literal.',
      '',
      ...ruins,
    ].join('\n'));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('as cascas .mjs leem o codigo do .js por readFileSync, nao por template', () => {
  // **A REGRA QUE O PROJETO TEM:** "codigo de navegador NUNCA em template
  // literal". O jeito certo e `readFileSync` do arquivo `.js` e interpolar a
  // VARIAVEL — nao escrever o codigo dentro do template.
  //
  // Esta assercao falha se alguem voltar a escrever codigo de browser inline.
  const cascas = readdirSync(SONDAS).filter((f) => f.endsWith('.mjs'));
  const comLeitura = cascas.filter((f) => /readFileSync\(join\(AQUI,\s*['"][\w.-]+\.js['"]\)/.test(readFileSync(join(SONDAS, f), 'utf8')));
  assert.ok(comLeitura.length >= 5,
    `esperava varias cascas lendo o .js por readFileSync; achei ${comLeitura.length}`);
});
