// A SONDA LIMPA O ESTADO QUE ELA MESMA CRIA?
//
// ===========================================================================
// O DEFEITO QUE ESTE TESTE IMPEDE
// ===========================================================================
// MEDIDO em 20/10/2026: **duas sondas "reprovaram" o app por causa de um
// `localStorage` que elas mesmas poluiram.**
//
// A sonda da sequencia reportou `PAROU EM: faixa 2` com os nomes
// **"Jah Army"** e **"Medication"** — e **nenhum dos dois esta na playlist
// importada**, que comeca com "Welcome To Jamrock".
//
// **A causa:** cada execucao anterior deixava uma playlist em
// `roquetify:playlists`. Quando a sonda clicava em "Ouvir", **o app continuava a
// fila daquele storage acumulado.**
//
// **Eu quase registrei "defeito de sequencia na antecipacao do crossfade".**
//
// > Uma sonda que nao limpa o estado que ela mesma criou mede a soma de todas
// > as execucoes anteriores.
//
// ===========================================================================
// O QUE ESTE TESTE FAZ
// ===========================================================================
// Ele le o codigo-fonte das sondas de navegador e confere que **toda sonda que
// escreve no `localStorage` tambem limpa antes.**
//
// **Nao e um teste de comportamento — e um teste de disciplina.** E o unico
// jeito de a licao nao se perder na proxima sonda que alguem escrever.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const SONDAS = join(AQUI, '..', 'sondas');

/** As chaves que uma sonda pode semear e que precisam sair antes. */
const CHAVES_SEMEAVEIS = /localStorage\.setItem\(\s*['"`](roquetify:(?:playlists|favorites|queue|historico))/;

/** O que conta como "limpou antes". */
const LIMPA_ANTES = /limparEstadoDaSonda\(|localStorage\.clear\(\)|removeItem\(\s*['"`]roquetify:/;

test('toda sonda que semeia o localStorage LIMPA antes de semear', () => {
  const arquivos = readdirSync(SONDAS).filter((f) => f.endsWith('.js'));
  const ruins = [];

  for (const f of arquivos) {
    const codigo = readFileSync(join(SONDAS, f), 'utf8');

    // So interessa a sonda que SEMEIA estado de app.
    if (!CHAVES_SEMEAVEIS.test(codigo)) continue;

    // E ela limpa? O `limparEstadoDaSonda` OU um `clear`/`removeItem` explicito.
    if (!LIMPA_ANTES.test(codigo)) ruins.push(f);
  }

  assert.deepEqual(ruins, [], [
    '',
    '  Estas sondas SEMEIAM estado no `localStorage` sem limpar antes:',
    ...ruins.map((f) => `    - ${f}`),
    '',
    '  **O que isso causa:** a sonda mede a soma de TODAS as execucoes',
    '  anteriores, e nao o app. Foi assim que duas sondas minhas reprovaram o',
    '  app por causa de um `localStorage` que elas mesmas poluiram — e eu quase',
    '  registrei "defeito de sequencia na antecipacao do crossfade".',
    '',
    '  **O conserto:** antes de semear, chame',
    '    await import("/sondas/limpar-estado.js").then(m => m.limparEstadoDaSonda())',
    '  ou `localStorage.removeItem("roquetify:...")` na chave que voce usa.',
    '',
  ].join('\n'));
});

test('o modulo de limpeza preserva o que e preferencia do usuario', async () => {
  // **A DISTINCAO QUE IMPORTA, e ela e de desenho:**
  //
  //   estado que a SONDA criou (playlists de teste)  -> LIMPAR
  //   estado que o USUARIO criaria (EQ, volume)      -> PRESERVAR
  //
  // **Uma sonda que mede o app "do zero" mede um app que ninguem usa.**
  const caminho = join(SONDAS, 'limpar-estado.js');
  const fonte = readFileSync(caminho, 'utf8');

  // O modulo existe e exporta o que promete.
  assert.match(fonte, /export function limparEstadoDaSonda/, 'exporta `limparEstadoDaSonda`');
  assert.match(fonte, /export function semearUMA/, 'exporta `semearUMA`');
  assert.match(fonte, /export const CHAVES_DE_SONDA/, 'exporta `CHAVES_DE_SONDA`');

  // Ele lista exatamente as chaves de SONDA — e o equalizador NAO esta entre elas.
  const bloco = fonte.match(/CHAVES_DE_SONDA\s*=\s*\[([\s\S]*?)\]/)?.[1] ?? '';
  assert.ok(bloco.includes('roquetify:playlists'), 'a lista inclui as playlists de teste');
  assert.ok(!bloco.includes('equalizador'),
    'o equalizador NAO pode estar na lista — e preferencia do usuario, nao estado de sonda');
  assert.ok(!bloco.includes('volume'),
    'o volume NAO pode estar na lista — e preferencia do usuario');
});

test('a limpeza DIZ o que removeu — limpeza silenciosa e indistinguivel de nada', () => {
  // Se a limpeza falhar em silencio, a sonda mede o lixo e **nao sabe**. O
  // retorno com `removidas`/`preservadas` e o que permite a sonda REPORTAR.
  const fonte = readFileSync(join(SONDAS, 'limpar-estado.js'), 'utf8');
  assert.match(fonte, /return \{ removidas, preservadas, antes \}/,
    'a limpeza devolve o que removeu, o que ficou, e o que havia antes');
});
