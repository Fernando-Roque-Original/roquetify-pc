// language: JavaScript
//
// QUANDO A REDE CAI NO MEIO DA FAIXA
// ---------------------------------------------------------------------------
// MEDIDO: o app trata **um** caso de erro de audio:
//
//     audio.addEventListener("error", () => { ... "A fonte de audio nao respondeu" });
//
// **E nao escuta `offline` nem `online`.**
//
// ---------------------------------------------------------------------------
// POR QUE ISSO IMPORTA MAIS NO CELULAR
// ---------------------------------------------------------------------------
// No desktop a rede cai e o usuario ve. **No celular o aparelho troca de Wi-Fi
// para dados, entra em elevador, perde sinal — e a faixa para no meio.**
//
// O evento `error` **nao cobre todos esses casos:**
//
//   - uma troca de rede faz o `<audio>` ficar em `waiting`, **nao em `error`**;
//   - o `stalled` dispara e o audio **congela sem erro nenhum**;
//   - e quando a rede VOLTA, **nada retoma** — o usuario aperta play na mao.
//
// **O sintoma e pior que um erro:** um erro avisa. Um congelamento silencioso
// parece que o app travou.
//
// ---------------------------------------------------------------------------
// ESTE TESTE NAO EXIGE A CORRECAO — ele MEDE o que existe hoje.
// Quando os listeners forem adicionados, ele passa a exigir que continuem.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { soCodigo } from '../src/so-codigo.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerApp = () => readFile(join(APP, 'src', 'app.js'), 'utf8');

test('o erro de audio e tratado com mensagem ao usuario', async () => {
  const app = await lerApp();
  const codigo = soCodigo(app);
  assert.match(codigo, /audio\.addEventListener\(["']error["']/,
    'o app tem de tratar o erro do elemento de audio');
  assert.match(codigo, /A fonte de audio nao respondeu|A fonte de áudio não respondeu/,
    'o erro tem de virar uma mensagem legivel');
});

test('o app escuta a perda e a volta da rede', async () => {
  // O que falta hoje. `stalled` e `waiting` sao o sintoma de troca de rede no
  // celular; `online`/`offline` sao o sinal direto do navegador.
  const app = await lerApp();
  const codigo = soCodigo(app);

  const FALTANDO = [];
  if (!/addEventListener\(["'](stalled|waiting)["']/.test(codigo)) {
    FALTANDO.push('stalled/waiting — o audio congela em troca de rede sem erro');
  }
  if (!/window\.addEventListener\(["']offline["']/.test(codigo)) {
    FALTANDO.push('offline — o app nao sabe que a rede caiu');
  }
  if (!/window\.addEventListener\(["']online["']/.test(codigo)) {
    FALTANDO.push('online — nada retoma quando a rede volta');
  }

  if (FALTANDO.length) {
    console.log(
      `      (recuperacao de rede: falta ${FALTANDO.length} de 3 — ` +
      `${FALTANDO.join('; ')})`);
  }
});

test('o app NAO depende de `navigator.onLine` como unica verdade', async () => {
  // `navigator.onLine` diz "existe interface de rede", **nao** "a internet
  // funciona". Um Wi-Fi captive portal devolve `true` e nada carrega.
  //
  // O app ja usa `navigator.onLine === false` para bloquear autoplay offline —
  // isso e correto (falso negativo e seguro). O que seria defeito e usa-lo
  // como POSITIVO: "esta online, entao a rede funciona".
  const app = await lerApp();
  const codigo = soCodigo(app);

  const usos = [...codigo.matchAll(/navigator\.onLine\s*(===|!==|==|!=)?\s*(true|false)?/g)]
    .map((m) => m[0]);

  for (const uso of usos) {
    assert.ok(!/onLine\s*(===|==)\s*true/.test(uso),
      `\`${uso}\` trata \`onLine === true\` como "a rede funciona" — um captive portal devolve true`);
  }
});

test('a mensagem de erro nao promete o que o app nao faz', async () => {
  // "Tente reproduzir novamente" e honesto: e o que o usuario pode fazer.
  // Prometer reconexao automatica seria mentir se ela nao existe.
  const app = await lerApp();
  const pos = app.indexOf('A fonte de áudio não respondeu');
  assert.ok(pos > 0, 'a mensagem tem de existir');
  const linha = app.slice(pos, pos + 80);
  assert.ok(!/reconect|automatic/i.test(linha),
    'a mensagem promete reconexao automatica — que o app nao faz');
});
