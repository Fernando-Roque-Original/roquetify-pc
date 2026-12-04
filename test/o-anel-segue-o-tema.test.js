/**
 * O `#1544` — *o anel do equalizador tem de seguir a cor do tema.*
 *
 * ===========================================================================
 * A QUEIXA DO OPERADOR, e a regra que dela sai
 * ===========================================================================
 *     > ### ***"o app é altamente modificável em temas, então essas coisas têm
 *     > ### de acompanhar"***
 *
 * ***E ate' 2026-10-26 o estilo `circular` NAO acompanhava.***
 *
 * ===========================================================================
 * O DEFEITO — *uma matiz fixa, escrita à mao*
 * ===========================================================================
 *     // src/visualizador-desenho.mjs, ate' 26/10
 *     const hue = 340 - 20 * progress;
 *     return `hsl(${hue.toFixed(0)} 85% ${(52 + 12 * progress).toFixed(0)}%)`;
 *
 * ***`340°` e' rosa.*** *Nao vem do tema, nao e' lido de variavel nenhuma — *e
 * o comentario ao lado dizia «aqui apertamos para a familia do tema».*
 * **Num tema `mint` (verde) ou `ocean` (azul), o anel pintava rosas.**
 *
 * ---------------------------------------------------------------------------
 * E ELE ESTAVA MASCARADO — *por isso e' que ninguem deu por ele*
 * ---------------------------------------------------------------------------
 * *A matriz de 18 celulas (`sondas/as-combinacoes-medidas.mjs`) mediu a tinta
 * das 6 combinacoes contra o `--brand` e deu distancia `1..3` em `765`.*
 *
 * > ### ***"A tinta medida É a cor do tema — porque o halo, pintado com o
 * > ### `cor`, é a maior parte dos pixels. Os 48 traços rosa ficam por baixo."***
 *
 * ***Os testes abaixo medem os traços, e nao a media da tinta.*** *E' a
 * diferenca entre medir o sujeito e medir o que o tapa.*
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { corDaBarraDoAnel, matizDe } from '../src/visualizador-desenho.mjs';

// ===========================================================================
// AS SEMENTES — *as cores reais dos temas do app*
// ===========================================================================
// *Os tres destaques nomeados do `theme-bootstrap.js`, e mais dois que o
// operador pode escrever à mao no campo `#rrggbb`.*
const SEMENTES = Object.freeze({
  green: '#1ED760',
  blue: '#66B3FF',
  amber: '#F5BD4F',
  roxo: '#8B5CF6',
  vermelho: '#E5484D',
});

/** *Le' a matiz de um `hsl(h s% l%)` — *o inverso do que a funcao escreve.* */
function matizDeHsl(texto) {
  const m = /^hsl\(\s*([\d.]+)\s/.exec(texto);
  assert.ok(m, `nao e' um hsl() legivel: ${texto}`);
  return Number(m[1]);
}

/** *A menor distancia angular entre dois matizes, em graus `0..180`.* */
function distanciaDeMatiz(a, b) {
  const d = Math.abs(((a - b) % 360) + 360) % 360;
  return d > 180 ? 360 - d : d;
}

const N = 48;

// ===========================================================================
// 1. O TESTE QUE FALTAVA — *a queixa, virada em numero*
// ===========================================================================
test('o anel MUDA de cor quando o tema muda', () => {
  // ***Este e' o teste que faltava.*** *Antes do conserto, as cinco sementes
  // davam o MESMO `hsl(340°)` — *cinco temas, uma cor.*
  //
  // > ### ***"Um numero que nao muda quando a variavel muda nao esta' a medir
  // > ### nada."***
  const primeira = Object.entries(SEMENTES).map(([nome, cor]) => {
    const hsl = corDaBarraDoAnel(0, N, cor);
    return [nome, matizDeHsl(hsl), hsl];
  });

  for (let i = 1; i < primeira.length; i++) {
    const [nomeA, matizA] = primeira[i - 1];
    const [nomeB, matizB] = primeira[i];
    assert.ok(distanciaDeMatiz(matizA, matizB) > 10,
      `o tema ${nomeA} e o ${nomeB} pintam o anel com a mesma matiz `
      + `(${matizA.toFixed(1)}° e ${matizB.toFixed(1)}°) — o anel nao segue o tema`);
  }
});

test('a matiz das PONTAS e a matiz do tema, sem desvio', () => {
  // ***E o contrato com o `swiftify`:*** *o `progress` (`1 − |2t − 1|`) faz as
  // extremidades valerem `1` — *e ali a cor tem de ser **o `--brand` tal e
  // qual**, e nao um parente proximo.*
  //
  // *Se isto falhar, o anel «quase» acompanha o tema — e «quase» e' o que ja'
  // tinhamos.*
  for (const [nome, cor] of Object.entries(SEMENTES)) {
    const semente = matizDe(cor);
    assert.ok(semente !== null, `${nome} (${cor}) devia ter matiz legivel`);

    const inicio = matizDeHsl(corDaBarraDoAnel(0, N, cor));
    const fim = matizDeHsl(corDaBarraDoAnel(N - 1, N, cor));
    for (const [onde, matiz] of [['inicio', inicio], ['fim', fim]]) {
      const desvio = distanciaDeMatiz(matiz, semente);
      assert.ok(desvio < 1,
        `no ${nome}, a ponta do ${onde} devia estar em ${semente.toFixed(1)}° `
        + `e esta' em ${matiz.toFixed(1)}° (desvio de ${desvio.toFixed(1)}°)`);
    }
  }
});

test('a cor do meio do anel fica DENTRO da familia do tema', () => {
  // ***2026-10-27 — ESTE TESTE EXIGIA `120°`, QUE ERA O DEFEITO.***
  //
  // *O operador apontou-o com as palavras dele:*
  //
  // > ### ***«nossas cores tem que respeitar aos temas — *esse ja' e' um erro
  // > ### do circular com barras que nao estao seguindo a cor do tema»***
  //
  // -------------------------------------------------------------------------
  // O QUE O TESTE ANTIGO FAZIA, e porque estava errado
  // -------------------------------------------------------------------------
  //     assert.ok(Math.abs(desvio - 120) < 2, ...)
  //
  // *Ele EXIGIA a traicao.* *E `120°` e' **um terco da roda de cor**:*
  //
  //     tema magenta (300) .. 300 -> 0   -> 60    *magenta, VERMELHO, AMARELO*
  //     tema azul    (210) .. 210 -> 270 -> 330   *azul, PUPURA, rosa*
  //
  // > ### ***«Um teste que descreve um comportamento nao o justifica —
  // > ### *e este descrevia o defeito com a autoridade de uma regra.»***
  //
  // -------------------------------------------------------------------------
  // MEDIDO em oito temas (`sondas/a-cor-do-anel-contra-o-tema.mjs`)
  // -------------------------------------------------------------------------
  //     ANTES (SALTO 120) .. dist.max 117°   dist.media 59°   *em TODOS os oito*
  //     DEPOIS (SALTO  34) . dist.max  34°   dist.media 17°   *idem*
  //
  // *E a referencia confirma-o:* *o `audioMotion-analyzer` tem o gradiente
  // `prism` (o arco-iris) como **OPCAO**, e o `classic` — o PADRAO — vai de
  // `red` a `yellow` a `lime`, *todos quentes, vizinhos na roda.*
  //
  // **A regra certa:** *o meio do anel varia, mas fica **dentro da familia** —
  // e nunca perde a saturacao.*
  for (const [nome, cor] of Object.entries(SEMENTES)) {
    const semente = matizDe(cor);
    const meio = corDaBarraDoAnel((N - 1) / 2, N, cor);
    const matiz = matizDeHsl(meio);
    const desvio = distanciaDeMatiz(matiz, semente);

    // *`35` e nao `34`:* *o `SALTO` do codigo e' `34`, mas o `hsl()` do
    // retorno arredonda a matiz a **1 decimal** — *e meio grau desse
    // arredondamento nao e' violacao, e' precisao.*
    assert.ok(desvio <= 35,
      `no ${nome}, o meio do anel saiu da familia do tema: `
      + `${desvio.toFixed(1)}° de distancia (o limite e' 35°) (${meio})`);
    assert.ok(/85%/.test(meio),
      `no ${nome}, o meio do anel perdeu a saturacao: ${meio}`);
  }
});

// ===========================================================================
// 2. AS GARANTIAS QUE O CONSERTO NAO PODE PERDER
// ===========================================================================
test('os temas SEM matiz continuam a desenhar — *em cinzento, e nao em NaN*', () => {
  // ***Um tema neutro (o `soft`, o `paper`, um `#808080` escrito à mao) nao tem
  // matiz.*** *A roda de matizes nao tem resposta para o cinzento.*
  //
  // ***E um `null` a entrar num `hsl()` da' `hsl(NaN …)` — *que e' uma cor
  // invalida: o canvas pinta o traco a preto, ou nao o pinta.***
  //
  // *E' o `#1293` ao contrario: *o valor chega ao destino, e o destino nao o
  // sabe ler.*
  for (const neutro of ['#808080', '#000000', '#FFFFFF', 'rgb(128,128,128)']) {
    const hsl = corDaBarraDoAnel(0, N, neutro);
    assert.ok(!/NaN/.test(hsl), `${neutro} produziu uma cor invalida: ${hsl}`);
    assert.match(hsl, /^hsl\(0 0% \d+%\)$/,
      `${neutro} devia cair no caminho neutro e deu ${hsl}`);
  }
});

test('uma semente ILEGIVEL nao lanca e nao pinta NaN', () => {
  // *O `cor` vem do `--brand`, que vem do `getComputedStyle`.*
  // ***Se o tema ainda nao estiver aplicado, o `--brand` chega vazio*** *— e o
  // `visualizador-runtime.mjs` ja' tem um `|| 'rgba(255,255,255,1)'` para esse
  // caso.* **Este teste prende o segundo cinto: mesmo que ele falte, isto nao
  // pode lancar nem pintar `NaN`.**
  for (const lixo of [undefined, null, '', '   ', 'nao-e-cor', 'color(display-p3 1 0 0)', 42, {}]) {
    const hsl = corDaBarraDoAnel(3, N, lixo);
    assert.ok(!/NaN/.test(hsl), `${JSON.stringify(lixo)} produziu ${hsl}`);
    assert.match(hsl, /^hsl\(/, `${JSON.stringify(lixo)} produziu ${hsl}`);
  }
});

test('o `matizDe` le os formatos que o app produz de facto', () => {
  // ***Os tres formatos que aparecem no `--brand`***, *medidos no
  // `theme-bootstrap.js` e no `getComputedStyle` do Chromium:*
  //
  //     `#1ED760`   <- o `ACCENTS` do bootstrap
  //     `#abc`      <- um `#rgb` escrito à mao no campo do tema
  //     `rgb(30, 215, 96)`  <- o que o `getComputedStyle` DEVOLVE
  // ***`141`, e nao `142`.*** *O primeiro valor que escrevi aqui foi `142`, de
  // cabeca — e o `g` e' o canal maximo, `(B−R)/d + 2`, que da' `141,405°`.
  //
  // > ### ***"A terceira conta de cabeca a cair perante um `assert`."***
  assert.equal(Math.round(matizDe('#1ED760')), 141);
  assert.equal(Math.round(matizDe('rgb(30, 215, 96)')), 141);
  // *E o `#rgb` curto expande para o mesmo — `#0F0` e' verde puro, `120°`.*
  assert.equal(Math.round(matizDe('#0F0')), 120);
  // *E os neutros devolvem `null`, que e' o sinal de «nao ha' matiz».*
  assert.equal(matizDe('#808080'), null);
  assert.equal(matizDe('nao-e-cor'), null);
});
