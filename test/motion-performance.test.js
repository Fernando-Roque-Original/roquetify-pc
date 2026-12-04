import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const css = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
const themeCss = await readFile(new URL('../src/theme.css', import.meta.url), 'utf8');

// ===========================================================================
// E O `semComentarios` — porque um regex que le comentarios mede a PROSA
// ===========================================================================
// **MEDIDO em 22/10/2026, e o teste acusou o proprio comentario que o explica:**
//
//     AssertionError: animation must settle
//
// ***E o `infinite` que ele achou estava aqui:***
//
//     *     animation: brilho-da-letra **5.4s linear infinite**;
//     ^
//     o `*` no inicio: esta DENTRO de um comentario CSS
//
// > ***Era a citacao da versao ERRADA que eu tinha acabado de corrigir** — *o
// > comentario existe precisamente para registar o erro.*
// >
// > ***E o regex nao o sabia distinguir do codigo.***
//
// ***E e a TERCEIRA vez hoje que um comentario faz um teste disparar:***
//
//     1. o contador de `<details>` que contava os que estavam em comentarios
//     2. o `split(',')` que comeu um import por causa da virgula num comentario
//     3. **e este** — o `/infinite/` que leu a prosa
//
// > ### ***"Um teste que le comentarios mede a prosa, e nao o codigo."***
// >
// > ***E a correccao e no TESTE, e nao no comentario:*** *o comentario esta
// > certo — ele registra o erro.* *O que estava errado era o regex a olhar
// > para ele.*
//
// ***E o `@keyframes` do `keyframes()` ja ignorava comentarios por acidente** —
// *o padrao `[^{}]*` nao deixa um `{` passar, e um comentario com chaves dentro
// o partiria.* *Agora os dois olham para o mesmo texto limpo.*
// ===========================================================================
function semComentarios(fonte) {
  return fonte.replace(/\/\*[\s\S]*?\*\//g, '');
}

const cssLimpo = semComentarios(css);
const themeLimpo = semComentarios(themeCss);

// Structural performance contracts, complemented by computed-style browser checks.
// These catch repaint-heavy/perpetual animations before a runtime trace is needed.
function keyframes(source) {
  return [...source.matchAll(/@keyframes\s+[\w-]+\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)].map((match) => match[1]);
}

test('loading feedback is finite and keyframes never animate layout or paint properties', () => {
  assert.equal(
    /animation\s*:[^;}]*\binfinite\b/.test(cssLimpo + themeLimpo), false,
    'animation must settle — e o regex ja ignora comentarios'
  );
  for (const frames of keyframes(cssLimpo + themeLimpo)) {
    const declarations = [...frames.matchAll(/([\w-]+)\s*:/g)].map((match) => match[1]);
    assert.ok(declarations.length > 0);
    assert.ok(declarations.every((property) => ['transform', 'opacity'].includes(property)), declarations.join(', '));
  }
  assert.doesNotMatch(cssLimpo, /will-change\s*:/, 'do not retain GPU layers for every card');
});

test('sticky surfaces do not blur scrolling content and controls use a short shared response', () => {
  assert.equal(/backdrop-filter\s*:\s*(?!none)[^;}]+/.test(cssLimpo + themeLimpo), false, 'avoid full-surface blur compositing');
  // =========================================================================
  // A RESPOSTA AO TOQUE - curta, e UMA so para todos os controles
  // =========================================================================
  // **O numero mudou, e o teste tinha de mudar junto.** Era `120ms`; virou
  // `150ms` porque o Spotify mede `0.15s` em **81 dos seus 191 botoes**:
  //
  //     74x  color 0.15s cubic-bezier(0.3, 0, 0, 1), transform 0.15s ...
  //      7x  background-color 0.15s cubic-bezier(0.3, 0, 0, 1), transform 0.15s ...
  //
  // > *Rapido demais nao parece responsivo: parece que o app nao esperou o dedo.*
  //
  // **A propriedade que este teste protege e "curta e compartilhada"**, e nao
  // um numero fixo: um controle que responde em 400ms parece quebrado, e um
  // que responde em 40ms nao parece ter respondido.
  //
  // Por isso ele aceita uma FAIXA - e a faixa e o que nao pode sair.
  const fast = Number(css.match(/--motion-fast:\s*(\d+)ms/)?.[1]);
  assert.ok(Number.isFinite(fast),
    'a `--motion-fast` sumiu do `:root` — os controles ficaram sem resposta compartilhada');
  assert.ok(fast >= 100 && fast <= 200,
    `a \`--motion-fast\` esta em ${fast}ms — fora da faixa de uma resposta a toque (100-200ms)`);

  assert.match(css, /--motion-panel:\s*180ms/);
  assert.match(css, /:active[^{}]*\{[^}]*transform:\s*scale\(\.96\)/);
  assert.doesNotMatch(cssLimpo + themeLimpo, /transition\s*:\s*all\b/);
});

test('panels open with finite compositor-only feedback and reduced motion fully disables it', () => {
  assert.match(css, /\.queue-panel:not\(\[hidden\]\)[\s\S]*?animation:\s*panel-enter var\(--motion-panel\)/);
  assert.match(css, /\.source-dialog\[open\][\s\S]*?animation:\s*panel-enter/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?animation:\s*none\s*!important/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.lyrics-line\.is-active\s*\{\s*transform:\s*none/);
  assert.match(css, /@media\s*\(hover:\s*none\)[\s\S]*?\.favorite-button\s*\{[^}]*opacity:\s*1/);
});

test('mobile player exposes seek and core tools without hiding previous or requiring hover', () => {
  const mobile = css.match(/@media\s*\(max-width:\s*760px\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';
  assert.ok(mobile.length > 0);
  assert.equal(/\.timeline[^{}]*\{[^}]*display:\s*none/.test(mobile), false, 'mobile seek must stay reachable');
  assert.match(mobile, /\.player-tools\s*\{[^}]*display:\s*flex/);
  assert.match(mobile, /\.player-tools\s*>\s*:not\(#player-download\):not\(#lyrics-toggle\):not\(#queue-toggle\)/);
  assert.match(mobile, /#player-previous[^{}]*\{[^}]*display:\s*grid/);
  assert.match(mobile, /\.timeline\s*\{[^}]*display:\s*grid/);
  assert.match(mobile, /\.player-dock\s*\{[^}]*safe-area-inset-bottom/);
  assert.match(mobile, /\.player-dock\s+\.icon-button[^{}]*\{[^}]*min-height:\s*44px/);
});

test('dialogs stay scrollable in short viewports and active controls keep a readable keyboard state', () => {
  // ***O `(4)` da nona lista juntou o `.import-dialog` ao `.source-dialog`*** —
  // *porque o importar tinha a margem a `1px` e as Preferencias a `42`.*
  //
  // **A regra passou a ter DOIS selectores**, e por isso o teste aceita os dois:
  // *o que ele guarda e a REGRA (max-height + overflow), e nao o nome sozinho.*
  assert.match(
    css,
    /(?:\.source-dialog|\.import-dialog)[^{}]*\{[^}]*max-height:\s*calc\(100dvh\s*-\s*32px\)[^}]*overflow-y:\s*auto/,
  );
  assert.match(css, /\.album-card:focus-within\s+\.favorite-button/);
  assert.match(css, /button:is\([^}]+:active:not\(:disabled\)\s*\{\s*transform:\s*scale\(\.96\)/);
});

test('lyrics controls reserve their real height instead of clipping the scroll area', () => {
  assert.match(css, /\.lyrics-panel\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column/);
  assert.match(css, /\.lyrics-content\s*\{[^}]*min-height:\s*0;[^}]*flex:\s*1/);
  assert.equal(/\.lyrics-content\s*\{[^}]*height:\s*calc\(100%\s*-/.test(css), false);
});
