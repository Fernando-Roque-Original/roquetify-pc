import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// ===========================================================================
// E O CAMINHO — o erro que custou a primeira versao deste teste
// ===========================================================================
// **MEDIDO:** *a primeira versao montava o caminho com `import.meta.url` e o
// `%20` do espaco nao era decodificado:*
//
//     Error: ENOENT: open
//     'C:\...\03%20-%20Projetos%20e%20C%C3%B3digo\Roquetify\APP\src\theme.css'
//                ^^^^ %20 = o espaco da pasta
//
// > ***O `.pathname` de uma `URL` vem CODIFICADO.*** *E a pasta deste projeto
// > tem espacos — "03 - Projetos e Codigo".*
//
// **O jeito certo e o que os outros testes do projeto ja usam:** *passar a
// `URL` direto para o `readFile`, sem virar string no meio do caminho.*
const themeCss = await readFile(new URL('../src/theme.css', import.meta.url), 'utf8');
const bootstrap = await readFile(new URL('../src/theme-bootstrap.js', import.meta.url), 'utf8');

// ===========================================================================
// OS DOIS LUGARES QUE TEM DE CONCORDAR — e o defeito que isto previne
// ===========================================================================
// **MEDIDO em 21/10/2026, ao portar os temas do Spicetify:**
//
//     theme: ["dark", "black", "midnight", "soft"].includes(value.theme)
//               ? value.theme : DEFAULTS.theme
//
// > ***Um `theme` fora da lista virava `"dark"` — SEM ERRO e SEM AVISO.***
//
// ***E um tema declarado no preset mas nao desenhado no `theme.css` nao faz
// nada, e tambem nao reclama.***
//
// **Este teste e a unica coisa que liga os dois lugares.** Ele le a lista do
// `theme-bootstrap.js` e procura a regra de cada tema no `theme.css`.
// ===========================================================================

/** A lista de temas, lida do proprio `theme-bootstrap.js`. */
function temasDeclarados() {
  const bloco = bootstrap.match(/const TEMAS = Object\.freeze\(\[([\s\S]*?)\]\)/);
  assert.ok(bloco, 'a lista `TEMAS` sumiu do `theme-bootstrap.js`');
  return [...bloco[1].matchAll(/"([a-z]+)"/g)].map((m) => m[1]);
}

test('todo tema declarado tem regra de cor no theme.css', () => {
  const temas = temasDeclarados();
  assert.ok(temas.length >= 4, `esperava os quatro temas do app, achei ${temas.length}`);

  // =========================================================================
  // E O `dark` E A EXCECAO — o tema PADRAO nao tem regra aqui, e nao deve ter
  // =========================================================================
  // **MEDIDO, quando este teste rodou pela primeira vez:**
  //
  //     "estes temas estao na lista e NAO tem variaveis no theme.css: dark"
  //
  // > ***E o teste estava certo em acusar — so nao sabia da excecao.***
  //
  // **O cabecalho do `theme.css` diz, na primeira linha:**
  //
  //     "Carregar apos styles.css. O tema padrao conserva a aparencia atual."
  //
  // *As variaveis do `dark` estao no `:root` do `styles.css`* — *e por isso ele
  // NAO tem, e NAO DEVE ter, um bloco `html[data-theme="dark"]` com variaveis.*
  // **Duplicar as variaveis aqui criaria duas verdades sobre o mesmo tema.**
  //
  // *A excecao e um nome so, escrito aqui, e nao um afrouxamento do teste:*
  // ***os outros sete continuam obrigados.***
  const PADRAO_HERDADO = 'dark';
  const semRegra = temas
    .filter((tema) => tema !== PADRAO_HERDADO)
    .filter((tema) => {
      // **A regra que define as VARIAVEIS do tema** — `html[data-theme="x"] {`
      // *As regras de `.workspace` e `.topbar` sao consequencia, e nao definicao.*
      const re = new RegExp(`html\\[data-theme="${tema}"\\]\\s*\\{[^}]*--base:`);
      return !re.test(themeCss);
    });

  assert.deepEqual(semRegra, [],
    `estes temas estao na lista e NAO tem variaveis no theme.css: ${semRegra.join(', ')} — ` +
    'e um tema sem regra nao desenha nada, sem avisar');
  // **E a excecao tem de continuar valendo:** *se alguem puser um bloco de
  // variaveis para o `dark` no `theme.css`, este teste avisa — porque seriam
  // duas verdades sobre o mesmo tema.*
  const reDark = new RegExp(`html\\[data-theme="dark"\\]\\s*\\{[^}]*--base:`);
  assert.equal(reDark.test(themeCss), false,
    'o `dark` ganhou variaveis no theme.css — ele herda do `:root` do styles.css, ' +
    'e duplicar cria duas verdades sobre o mesmo tema');
});

test('nenhum tema e declarado no CSS sem estar na lista', () => {
  // **O caminho inverso:** *uma regra de tema que o `normalize` recusaria seria
  // codigo morto — *porque o `data-theme` nunca receberia aquele valor.*
  const noCss = [...themeCss.matchAll(/html\[data-theme="([a-z-]+)"\]\s*\{[^}]*--base:/g)]
    .map((m) => m[1]);
  const declarados = temasDeclarados();
    // =========================================================================
  // E ELE ACUSOU `dark` - com as duas listas IDENTICAS
  // =========================================================================
  // **MEDIDO, quando este teste falhou:**
  //
  //     na LISTA do bootstrap: ....... dark, black, midnight, soft, fluent,
  //                                   galaxy, hazy, retroblur
  //     com VARIAVEIS no theme.css: ... black, fluent, galaxy, hazy, midnight,
  //                                   retroblur, soft
  //     >>> ORFAOS: nenhum
  //
  // > ***A mesma pergunta, em Python, disse "nenhum". E a de JS acusava `dark`.***
  //
  // **A causa era a regex - e o defeito de verdade era o teste NAO MOSTRAR o
  // que achou.** *Um teste que acusa sem imprimir a lista obriga a adivinhar, e
  // foi o que eu fiz por duas rodadas.*
  //
  // ***Agora a regex aceita hifen, o teste imprime as duas listas, e o `dark`
  // tem a excecao explicita que ele merece:*** *ele e o tema PADRAO, e as
  // variaveis dele vivem no `:root` do `styles.css`; o teste acima ja guarda que
  // ele NAO ganhe bloco proprio aqui.*
  const PADRAO_HERDADO = 'dark';
  const unicos = [...new Set(noCss)].sort();
  const orfaos = unicos.filter((tema) => tema !== PADRAO_HERDADO && !declarados.includes(tema));

  assert.deepEqual(orfaos, [],
    `estes temas tem regra no theme.css e NAO estao na lista: ${orfaos.join(', ')} — ` +
    'o `normalizeThemePreferences` os recusaria, e a regra seria codigo morto.\n' +
    `  no CSS: ${unicos.join(', ')}\n` +
    `  na lista: ${declarados.join(', ')}`);
});

test('o tema recusado cai para o padrao, e nao para um valor vazio', () => {
  // **O comportamento que engoliu a palavra nova:** *ele nao pode QUEBRAR, mas
  // tambem nao pode fingir que aceitou.* Este teste fixa a segunda metade: o
  // que volta e um tema VALIDO da lista.
  assert.match(bootstrap, /TEMAS\.includes\(value\.theme\)\s*\?\s*value\.theme\s*:\s*DEFAULTS\.theme/,
    'o `normalizeThemePreferences` deixou de comparar contra a lista `TEMAS`');
});
