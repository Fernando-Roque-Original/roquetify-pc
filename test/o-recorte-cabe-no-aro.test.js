// language: JavaScript
//
// O RECORTE TEM DE CABER NO ELEMENTO QUE O RECEBE
// ================================================
//
// ***A queixa do operador, com as palavras dele:***
//
//     > ### *"temos que pensar no que fazer tambem com o disco quadrado
//     > ### atualmente ele nao combina com os equalizadores fica
//     > ### esteticamente disforme"*
//
// ***E depois de eu o ver no ecra:*** *"E o `clip-path` com 472,79 num aro de
// 389 — **o recorte e' 22% maior que o elemento.**"*
//
// ---------------------------------------------------------------------------
// O QUE ESTA MEDIDO
// ---------------------------------------------------------------------------
//
//     o `.vitrine-capa-aro` ...... ** 389 px **
//     o `.vitrine-disco` ......... ** 475 px **
//     o `clip-path` aplicado ..... `path("M 470.54 237.5 L 472.18 ...")`
//     o maior numero do `path` ... ** 472,79 **
//     o `scale()` no `path` ...... ** NAO EXISTE **
//
// ***E ESTA LEITURA ESTAVA ERRADA — *corrigida em 26/10/2026.***
//
// ---------------------------------------------------------------------------
// ***O QUE A MEDICAO NO BROWSER MOSTROU, E QUE DESMENTE O ACIMA***
// ---------------------------------------------------------------------------
// *Sonda `o-probe-clip.mjs`, lendo o `clip-path` **mesmo aplicado** ao
// `.vitrine-capa-aro`, com a vitrine aberta:*
//
//     o aro mede ................. ** 458,63 x 458,63 **
//     o `clip-path` .............. ** 63 477 carateres **
//     o raio maximo do `path` .... ** 227,38 px **
//     o meio-aro ................. ** 229,31 px **
//     => o `path` CABE ............ ** SIM **  *(razao `0,9916`)*
//
// > ### ***"Os `472,79` nao sao deste elemento: *sao do **CANVAS** do***
// > ### ***visualizador, que desenha o anel por FORA do aro."***
// >
// > ### ***"Eu tinha comparado a moldura com o quadro — *e escrito um teste***
// > ### ***contra uma diferenca que era, ela propria, a medida de outra coisa."***
//
// ***O anel e' maior que o recorte de proposito:*** *ele desenha-se no canvas,
// que envolve a capa.* *O que os dois tem de partilhar nao e' o tamanho — *e' a
// **lei da onda**, *e essa esta' travada em `:290`.*
//
// ---------------------------------------------------------------------------
// A PROPRIEDADE QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// ***A que se pode exigir sem saber nada sobre o desenho:***
//
//     **todo o ponto do `path` tem de estar dentro da caixa do elemento**
//
// *E' uma propriedade **intrinseca**: nao depende do tamanho, do modo, nem das
// medidas do squiggle.* **Ela vale para um aro de 389, de 300 ou de 800** — *e
// e' por isso que ela distingue a cura do acaso, em vez de fixar um numero.*
//
// ***E ela e' verdadeira hoje*** — *foi o que a sonda mediu:* `227,38 < 229,31`.

import test from 'node:test';
import assert from 'node:assert/strict';
import { caminhoDaCapa, medidasDoSquiggle } from '../src/visualizador.mjs';

/**
 * *Le' os pontos de um `path()` e devolve a caixa que eles ocupam.*
 *
 * ***E le' os PARES, e nao todos os numeros.*** *A primeira versao desta
 * funcao pegava em `match(/[\d.]+/g)` — e o `toFixed(2)` de um `x` sozinho
 * (sem `y` ao lado) entrava na conta como se fosse uma coordenada.*
 * **Um numero fora do par nao e' um ponto: e' meio ponto.**
 */
function caixaDoCaminho(path) {
  const pontos = [...path.matchAll(/[ML]([\d.]+) ([\d.]+)/g)]
    .map(([, x, y]) => ({ x: Number(x), y: Number(y) }));
  assert.ok(pontos.length > 0, 'o `path` nao tem pontos nenhuns');
  return {
    minX: Math.min(...pontos.map((p) => p.x)),
    maxX: Math.max(...pontos.map((p) => p.x)),
    minY: Math.min(...pontos.map((p) => p.y)),
    maxY: Math.max(...pontos.map((p) => p.y)),
    n: pontos.length,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// 1. A PROPRIEDADE INTRINSECA
// ═══════════════════════════════════════════════════════════════════════════

test('***o caminho cabe dentro do elemento*** — em todos os tamanhos', () => {
  // ***Esta e' a propriedade que o defeito viola.***
  //
  // *O caminho e' gerado a partir de `(largura, altura)` e centrado em
  // `(largura/2, altura/2)`.* **Logo, por construcao, ele TEM de caber.** *Se
  // nao cabe, alguem o gerou para um tamanho e o aplicou a outro.*
  const falhas = [];
  // *Os tamanhos REAIS medidos, e mais alguns a volta deles.*
  for (const lado of [327, 389, 420, 475, 475.09, 543, 800, 246]) {
    const { path, medidas } = caminhoDaCapa(lado, lado);
    const c = caixaDoCaminho(path);
    const fora = {
      esquerda: c.minX < -0.01,
      topo: c.minY < -0.01,
      direita: c.maxX > lado + 0.01,
      fundo: c.maxY > lado + 0.01,
    };
    if (Object.values(fora).some(Boolean)) {
      falhas.push(
        `lado=${lado}: caixa do path [${c.minX.toFixed(2)}..${c.maxX.toFixed(2)}]`
        + ` x [${c.minY.toFixed(2)}..${c.maxY.toFixed(2)}]`
        + ` saiu ${JSON.stringify(fora)}`
        + ` — meio=${medidas.meio.toFixed(2)} raio+pico=${(medidas.meio + medidas.amplitude).toFixed(2)}`,
      );
    }
  }
  assert.deepEqual(falhas, [],
    'o `path` sai do elemento que o recebe:\n  ' + falhas.join('\n  '));
});

test('***e ele cabe com MARGEM*** — *o numero que a sonda mediu e ninguem guardava*', () => {
  // =========================================================================
  // ***MEDIDO no browser, em 26/10/2026, com o aro a `458,63`:***
  // =========================================================================
  //
  //     o raio maximo do `path` ...... ** 227,38 **
  //     o meio-aro ................... ** 229,31 **
  //     a folga ...................... ** 1,93 px **
  //
  // > ### ***"«Cabe» e «cabe por um triz» nao sao a mesma noticia.***
  // > ### ***O teste acima aceita os dois — *este separa-os."***
  //
  // -------------------------------------------------------------------------
  // ***E a folga TEM de ser maior que zero, mas nao pode ser grande:***
  // *se o `path` ficar muito dentro do aro, a onda deixa de tocar a borda e o
  // recorte vira um circulo — *o efeito desaparece em silencio.*
  // =======================================================================
  for (const lado of [389, 420, 458.63, 475, 800]) {
    const { path, medidas } = caminhoDaCapa(lado, lado);
    const c = caixaDoCaminho(path);
    const meioAro = lado / 2;
    // *O ponto mais distante do centro.*
    const cx = (c.minX + c.maxX) / 2, cy = (c.minY + c.maxY) / 2;
    const pontos = [...path.matchAll(/[ML]([\d.]+) ([\d.]+)/g)]
      .map(([, x, y]) => Number(x));
    // *A folga, medida pela caixa — *que e' o que o `overflow` ve'.*
    const folga = meioAro - Math.max(meioAro - c.minX, c.maxX - meioAro);

    assert.ok(folga > 0.2,
      `lado=${lado}: a folga e' ${folga.toFixed(3)} px — *o path encosta ao aro, `
      + 'e a borda fica crua*');
    assert.ok(folga < lado * 0.05,
      `lado=${lado}: a folga e' ${folga.toFixed(3)} px num lado de ${lado} `
      + `(${((folga / lado) * 100).toFixed(1)}%) — *o recorte encolheu, e a onda `
      + 'deixou de tocar a borda: o efeito desaparece em silencio*');
  }
});

test('***o caminho e CENTRADO*** — o centro do elemento e o centro do caminho', () => {
  // *Se o caminho cabe mas esta' deslocado, o recorte come de um lado e sobra do
  // outro — **e o sintoma e' o mesmo: uma borda crua de um lado.***
  const falhas = [];
  for (const lado of [327, 389, 475, 800]) {
    const { path } = caminhoDaCapa(lado, lado);
    const c = caixaDoCaminho(path);
    const cx = (c.minX + c.maxX) / 2;
    const cy = (c.minY + c.maxY) / 2;
    const erro = Math.max(Math.abs(cx - lado / 2), Math.abs(cy - lado / 2));
    // *A folga e' de meio pixel — o `toFixed(2)` e a amostragem em passos.*
    if (erro > 0.55) {
      falhas.push(`lado=${lado}: centro do path em ${cx.toFixed(2)},${cy.toFixed(2)}`
        + ` e o do elemento em ${(lado / 2).toFixed(2)} — erro ${erro.toFixed(2)} px`);
    }
  }
  assert.deepEqual(falhas, [], 'o recorte nao esta centrado:\n  ' + falhas.join('\n  '));
});

// ═══════════════════════════════════════════════════════════════════════════
// 2. E A CONSEQUENCIA DIRETA — *o que o operador VE*
// ═══════════════════════════════════════════════════════════════════════════

test('***o pico da onda nao passa do meio-lado*** — e o que causa o serrilhado', () => {
  // ***A onda mais funda e' `meio + amplitude`.*** *Se esse valor passar de
  // `lado/2`, o recorte sai do elemento e a onda e' **cortada a direito** pela
  // borda — *e e' exactamente isso que se ve' como serrilhado.*
  const falhas = [];
  for (const lado of [246, 327, 389, 475, 800]) {
    const { medidas } = caminhoDaCapa(lado, lado);
    const pico = medidas.meio + medidas.amplitude;
    if (pico > lado / 2 + 0.01) {
      falhas.push(`lado=${lado}: pico da onda em ${pico.toFixed(2)}`
        + ` e a metade do lado e' ${(lado / 2).toFixed(2)}`
        + ` — a onda sai ${(pico - lado / 2).toFixed(2)} px para fora`);
    }
  }
  assert.deepEqual(falhas, [], 'a onda passa da borda do elemento:\n  ' + falhas.join('\n  '));
});

test('as medidas do squiggle escalam com o lado — *e nao sao fixas*', () => {
  // ***Se as medidas fossem fixas, um aro de `246` e um de `800` teriam a mesma
  // onda em px — e um deles ficaria errado.*** *O `medidasDoSquiggle` normaliza
  // por `menor`, logo os tres numeros tem de crescer com o lado.*
  const a = medidasDoSquiggle(246, 246);
  const b = medidasDoSquiggle(800, 800);
  assert.ok(b.meio > a.meio, 'o `meio` nao cresce com o lado');
  assert.ok(b.amplitude > a.amplitude, 'a `amplitude` nao cresce com o lado');
  assert.ok(b.espessura > a.espessura, 'a `espessura` nao cresce com o lado');
  // *E a razao tem de ser a do lado — `800/246`.*
  const razao = b.meio / a.meio;
  assert.ok(Math.abs(razao - 800 / 246) < 0.5,
    `a razao do meio e' ${razao.toFixed(3)} e a do lado e' ${(800 / 246).toFixed(3)}`);
});

// ═══════════════════════════════════════════════════════════════════════════
// 3. O CONTROLE — *a prova de que este teste distingue a cura do defeito*
// ═══════════════════════════════════════════════════════════════════════════
test('***O CONTROLE***: o defeito real — *um caminho de 475 num aro de 389*', () => {
  // ***Reproduz o defeito MEDIDO***, e confirma que a propriedade do teste 1 o
  // apanha. *Sem isto, o teste 1 podia estar a passar por a funcao nunca ser
  // chamada com um numero mau — e nao por estar certa.*
  //
  // *O defeito: o caminho e' gerado para 475 e aplicado a um elemento de 389.*
  const para475 = caminhoDaCapa(475, 475);
  const c = caixaDoCaminho(para475.path);
  const ARO = 389;

  // *O defeito existe de facto na caixa:*
  assert.ok(c.maxX > ARO,
    `o controlo nao reproduziu o defeito: o path de 475 so' vai a ${c.maxX.toFixed(2)},`
    + ` e o aro tem ${ARO}`);

  // *E agora a asserção do teste 1, aplicada a ESTE caminho — tem de FALHAR.*
  const cabe = c.minX >= -0.01 && c.maxX <= ARO + 0.01
    && c.minY >= -0.01 && c.maxY <= ARO + 0.01;
  assert.equal(cabe, false,
    'o controlo nao reproduziu o defeito: o path de 475 "cabe" num aro de 389');

  // *E o numero tem de bater com o que foi MEDIDO no browser — `472,79`.*
  assert.ok(Math.abs(c.maxX - 472.79) < 1.5,
    `o maior x do path e' ${c.maxX.toFixed(2)} e a medicao no browser deu 472,79`);
});

// ═══════════════════════════════════════════════════════════════════════════
// 4. O PONTO DE CHAMADA — *e era AQUI que o defeito vivia*
// ═══════════════════════════════════════════════════════════════════════════
// ***Os testes 1 a 3 provam que a `caminhoDaCapa` esta' CERTA.***
//
// *E foi por isso que eles passaram a' primeira: **o defeito nao estava na
// funcao, estava no argumento.*** *Ela recebia `ladoDoDisco` (475) e o
// resultado era aplicado ao aro (389).*
//
// > ### ***"Uma correccao que nao chega ao ponto de chamada nao e' correccao.***
// > ### ***E um teste que so' mede a funcao pura nao ve' o ponto de chamada."***
//
// *Este teste le' o FICHEIRO CRU, porque o que se quer travar e' **qual
// variavel foi passada** — e isso nao se ve' de dentro da funcao.*

test('***o `path` e gerado com o lado do ARO*** — o do elemento que o recebe', async () => {
  const { readFile } = await import('node:fs/promises');
  const { join, dirname, resolve } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const fonte = await readFile(join(APP, 'src', 'app.js'), 'utf8');

  // *Só a chamada, e não o comentário que a explica — `#192` aplicado ao teste.*
  const semCom = fonte
    .replace(/\/\*[\s\S]*?\*\//g, '\u0000B\u0000')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/\u0000B\u0000/g, ' ');
  const i = semCom.indexOf('const { path } = caminhoDaCapa(');
  assert.ok(i > 0, 'nao achei a chamada `caminhoDaCapa` no `app.js`');
  const chamada = semCom.slice(i, i + 120);

  assert.match(chamada, /caminhoDaCapa\(ladoDoRecorte, ladoDoRecorte/,
    'o `path` nao e gerado com o lado do aro — *um recorte maior que o elemento '
    + 'nao recorta: ele desaparece com o elemento inteiro*');

  // ***O CONTROLE:*** *o defeito era passar `ladoDoDisco`.*
  assert.doesNotMatch(chamada, /caminhoDaCapa\(ladoDoDisco, ladoDoDisco/,
    'o `path` voltou a ser gerado com o lado do DISCO — *e o defeito voltou*');
});

test('***e o `ladoDoRecorte` prefere o ARO*** — com o disco só como rede', async () => {
  const { readFile } = await import('node:fs/promises');
  const { join, dirname, resolve } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const semCom = (await readFile(join(APP, 'src', 'app.js'), 'utf8'))
    .replace(/\/\*[\s\S]*?\*\//g, '\u0000B\u0000')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/\u0000B\u0000/g, ' ');

  const i = semCom.indexOf('const ladoDoRecorte');
  assert.ok(i > 0, 'nao ha `ladoDoRecorte` — *a correccao saiu*');
  const linha = semCom.slice(i, i + 130);
  assert.match(linha, /ladoDoAro >= 40 \? ladoDoAro : ladoDoDisco/,
    'a escolha do lado nao prefere o aro: ' + linha.trim().slice(0, 90));
});

// ═══════════════════════════════════════════════════════════════════════════
// 5. A SEGUNDA METADE — *o recorte caber NAO basta: ele tem de ser a MESMA onda*
// ═══════════════════════════════════════════════════════════════════════════
// ***E este teste existe porque os quatro primeiros NAO apanharam o defeito.***
//
// *Eles provam que o `path` cabe no aro — e ele cabia.* **E o operador
// continuava a ver uma serra**, porque:
//
//     o recorte desenhava   meio ** 190,61 **  ·  ** 75 ** ondas
//     o anel desenhava      meio ** 232,91 **  ·  ** 91 ** ondas
//
// > ### ***"Um recorte que CABE mas desenha outra onda nao e' um recorte***
// > ### ***errado por pouco: e' uma onda diferente a cortar a arte."***
//
// ***A propriedade que faltava e' a da COINCIDENCIA*** — *e ela e' mais forte
// que a do encaixe, porque a implica.*

test('***o recorte e o anel desenham a MESMA onda*** — o encaixe nao basta', () => {
  // *O anel desenha com o lado do DISCO. O recorte e' aplicado ao ARO.*
  const DISCO = 474.72;
  const ARO = 388.78;

  // *O recorte, gerado como o ponto de chamada o gera.*
  const { medidas: doRecorte } = caminhoDaCapa(ARO, ARO, 0, DISCO);
  // *E as medidas que o ANEL usa — as do disco.*
  const doAnel = medidasDoSquiggle(DISCO, DISCO);

  // ***A onda e' a mesma quando o RAIO RELATIVO bate*** — *e esse e' o numero
  // que o olho ve': o recorte tem de coincidir com o anel, em proporcao.*
  const raioDoRecorte = doRecorte.meio / ARO;
  const raioDoAnel = doAnel.meio / DISCO;
  assert.ok(Math.abs(raioDoRecorte - raioDoAnel) < 0.002,
    `o raio relativo do recorte e' ${raioDoRecorte.toFixed(5)} e o do anel`
    + ` e' ${raioDoAnel.toFixed(5)} — as duas ondas estao em sitios diferentes`);

  // *E a AMPLITUDE relativa, pelo mesmo motivo.*
  const ampDoRecorte = doRecorte.amplitude / ARO;
  const ampDoAnel = doAnel.amplitude / DISCO;
  assert.ok(Math.abs(ampDoRecorte - ampDoAnel) < 0.002,
    `a amplitude relativa do recorte e' ${ampDoRecorte.toFixed(5)}`
    + ` e a do anel e' ${ampDoAnel.toFixed(5)}`);

  // *E as ONDAS sao a contagem do disco — *o numero de dentes na volta.*
  assert.equal(doRecorte.ondas, doAnel.ondas,
    `o recorte tem ${doRecorte.ondas} ondas e o anel ${doAnel.ondas}`
    + ' — *o recorte esta a desenhar outra frequencia*');
});

test('***e a LEI da onda e uma so*** — os periodos INTEIROS, como o anel', async () => {
  // ***2026-10-26 — ESTE TESTE TRAVAVA UMA LEI ERRADA, E FOI REESCRITO.***
  //
  // *Ele nasceu para impedir que o `caminhoDaCapa` e o anel discordassem — e
  // exigia `ondas / 2` nos dois. **E os dois concordavam: no erro.***
  //
  // > ### ***"A contagem batia, e o comprimento de onda era o DOBRO do da***
  // > ### ***referencia. Duas regras a concordar no erro nao sao uma regra***
  // > ### ***certa — e o teste media a concordancia, nao o desenho."***
  //
  // *O que se trava agora e' a mesma coisa — **a concordancia** — so' que com a
  // lei certa: os periodos inteiros, como o `SquiggleRing.qml` da referencia
  // (`waves = round(2*PI*radius / wavelength)`, e `sin(angle * waves)`).*
  //
  // *Este teste le' os DOIS ficheiros crus, porque o que se trava aqui e' que
  // as duas formulas continuem a ser a mesma.*
  const { readFile } = await import('node:fs/promises');
  const { join, dirname, resolve } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const semCom = (t) => t
    .replace(/\/\*[\s\S]*?\*\//g, '\u0000B\u0000')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/\u0000B\u0000/g, ' ');

  const capa = semCom(await readFile(join(APP, 'src', 'visualizador.mjs'), 'utf8'));
  const anel = semCom(await readFile(join(APP, 'src', 'visualizador-desenho.mjs'), 'utf8'));

  // *O anel: a lei de referencia — os periodos INTEIROS.*
  assert.match(anel, /Math\.sin\(a \* m\.ondas \+ fase\)/,
    'o anel mudou de lei — *este teste pressupoe as ondas inteiras agora*');

  // *E a capa tem de usar a MESMA.*
  assert.match(capa, /const periodos = ondas;/,
    'a capa nao usa as ondas inteiras');
  assert.match(capa, /Math\.sin\(a \* periodos \+ fase\)/,
    'a capa deixou de usar as ondas inteiras — *a frequencia dela afastou-se da do anel*');

  // ***O CONTROLE:*** *a lei antiga nao pode voltar.*
  assert.doesNotMatch(anel, /Math\.sin\(a \* \(m\.ondas \/ 2\)/,
    '*a divisao por 2 voltou ao anel — e era ela que fazia o comprimento de onda o dobro*');
  assert.doesNotMatch(capa, /ondas \/ 2/,
    '*a divisao por 2 voltou a capa*');
});

// ═══════════════════════════════════════════════════════════════════════════
// 6. O `path` DESENHADO — *e nao a medida REPORTADA*
// ═══════════════════════════════════════════════════════════════════════════
// ***O teste 5 media o PONTO CEGO do `caminhoDaCapa`.***
//
// *Ele comparava `doRecorte.amplitude / ARO` com `doAnel.amplitude / DISCO` — e
// o `doRecorte.amplitude` e' `amplitudeNaCaixa`, que a linha 621 do
// `visualizador.mjs` ja' multiplicou pela `escala`. Logo os dois lados da
// comparacao liam o MESMO numero ja' escalado, e o teste ficava verde sem
// nunca olhar para o `path` que vai para o `clip-path`.*
//
// **Aqui le-se o `path` — *o texto que o browser recebe* — e mede-se o raio de
// cada ponto.** *E' a unica medida que nao passa por nenhum numero reportado.*
//
// ---------------------------------------------------------------------------
// E O QUE ISTO JA' APANHOU, na primeira execucao
// ---------------------------------------------------------------------------
// *Escrevi-o a julgar que faltava o `escala` dentro do `sin`, e ele provou que
// nao faltava:*
//
//     `r = meioNaCaixa + amplitudeNaCaixa * sin(...)`
//     e o `amplitudeNaCaixa` e' `amplitude * escala`
//     logo  = `meio*escala + (amplitude*escala)*sin(...)`
//           = `escala * (meio + amplitude*sin(...))`   <- **a algebra fecha**
//
// > ### ***"A minha leitura do codigo estava errada, e a MEDICAO do `path`***
// > ### ***disse-o em tres linhas. Um teste que mede o artefacto, e nao a***
// > ### ***intencao, corrige quem o escreve."***
//
// *Estes dois testes ficam porque travam o `path` — *e o `caminhoDaCapa` nao
// tinha, antes deles, nenhum teste que o lesse.*

/** Os pontos do `path`, como `{angulo, raio}` em px do aro. */
function pontosDoPath(path, lado) {
  const cx = lado / 2, cy = lado / 2;
  const pontos = [];
  for (const par of path.replace(/^M/, '').replace(/Z$/, '').split('L')) {
    const [x, y] = par.trim().split(/\s+/).map(Number);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const dx = x - cx, dy = y - cy;
    let a = Math.atan2(dy, dx);
    if (a < 0) a += 2 * Math.PI;
    pontos.push({ a, r: Math.hypot(dx, dy) });
  }
  return pontos;
}

test('***o `path` do recorte oscila na amplitude do ARO, e nao na do disco***', () => {
  const DISCO = 474.72;
  const ARO = 388.78;
  const escala = ARO / DISCO;

  const { path } = caminhoDaCapa(ARO, ARO, 0, DISCO);
  const raios = pontosDoPath(path, ARO).map((p) => p.r);
  assert.ok(raios.length > 100, `o path so' tem ${raios.length} pontos`);

  const meioMedido = (Math.max(...raios) + Math.min(...raios)) / 2;
  const ampMedida = (Math.max(...raios) - Math.min(...raios)) / 2;

  const doDisco = medidasDoSquiggle(DISCO, DISCO);

  const meioEsperado = doDisco.meio * escala;
  assert.ok(Math.abs(meioMedido - meioEsperado) < 0.5,
    `o meio do path e' ${meioMedido.toFixed(2)} e devia ser ${meioEsperado.toFixed(2)}`);

  const ampEsperada = doDisco.amplitude * escala;
  assert.ok(Math.abs(ampMedida - ampEsperada) < 0.5,
    `a amplitude do path e' ${ampMedida.toFixed(2)} px e devia ser `
    + `${ampEsperada.toFixed(2)} px (o disco tem ${doDisco.amplitude.toFixed(2)}, `
    + `logo no aro sao ${doDisco.amplitude.toFixed(2)} x ${escala.toFixed(4)}). `
    + '*Se estiver maior, o `sin` ficou em px do disco — e a onda morde a arte*');

  // ***E o CONTROLE — o que prova que o teste MORDE:*** *a amplitude SEM escala
  // tem de ser distinguivel desta medida.*
  assert.ok(Math.abs(ampMedida - doDisco.amplitude) > 0.3,
    `a amplitude medida (${ampMedida.toFixed(2)}) nao distingue a versao certa `
    + `(${ampEsperada.toFixed(2)}) da errada (${doDisco.amplitude.toFixed(2)})`
    + ' — *este teste nao consegue apanhar o defeito*');
});

test('***e a razao entre o `path` e o anel e a MESMA em todas as escalas***', () => {
  // *O defeito nao aparecia so' com o disco a `475`.* *Ele apareceria em
  // QUALQUER par de lados diferentes — e a razao errada era sempre `1 / escala`.*
  for (const [DISCO, ARO] of [[474.72, 388.78], [560, 300], [475, 264], [400, 380]]) {
    const { path } = caminhoDaCapa(ARO, ARO, 0, DISCO);
    const raios = pontosDoPath(path, ARO).map((p) => p.r);
    const ampMedida = (Math.max(...raios) - Math.min(...raios)) / 2;
    const doDisco = medidasDoSquiggle(DISCO, DISCO);
    const ampEsperada = doDisco.amplitude * (ARO / DISCO);
    assert.ok(Math.abs(ampMedida - ampEsperada) < 0.5,
      `disco ${DISCO} / aro ${ARO}: a amplitude do path e' `
      + `${ampMedida.toFixed(3)} e devia ser ${ampEsperada.toFixed(3)}`);
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// 7. O GATILHO — *o recorte nao pode ficar congelado num tamanho antigo*
// ═══════════════════════════════════════════════════════════════════════════
// ***Este e' o defeito que sobreviveu a todas as curas de formula.***
//
// *As seis seccoes acima provam que `caminhoDaCapa` esta' CERTA — e ela estava,
// desde a primeira cura.* **Mas o operador continuava a ver a serra**, porque o
// `path` que la' estava no DOM tinha sido escrito para **outro tamanho de aro**:
//
//     MEDIDO no app a correr, a janela de `1500x1400`:
//
//     o aro mede ................. ** 458,63 px **
//     o `clip-path` escrito para . ** 388,78 px **   <- congelado
//     os pontos do path .......... ** 4224 **  (a lei nova — *so' o lado errado*)
//
//     o raio do path ..... 175,60 a 274,74  -> amplitude ** 49,57 px **
//     ** os dentes ....... 48 **   <- metade das `88` ondas do anel
//
// > ### ***"O recorte estava calculado para uma caixa e aplicado a outra.***
// > ### ***E a onda, entre as duas medidas, deixa de ser uma onda."***
//
// *E o teste 6 nao o apanhava:* ele chama `caminhoDaCapa` **directamente**, com
// o lado que lhe apetece. *Nunca pergunta se o que esta' no DOM veio do lado de
// agora.*
//
// ---------------------------------------------------------------------------
// A CURA, e o que este teste trava
// ---------------------------------------------------------------------------
// *Um vigia de tamanho — um relogio lento que le o ARO e so' recalcula quando o
// numero MUDA.* *Nao depende dos frames do compositor, que e' o que tornava o
// `ResizeObserver` inerte nos primeiros quadros.*
//
// **O que se trava aqui sao as tres propriedades sem as quais o vigia nao
// serve, e cada uma e' um defeito que ja' existiu noutro sitio desta base:**
//
//     a) ele LE o tamanho, e compara com o ULTIMO visto
//     b) ele NAO recalcula quando o tamanho nao mudou  (*um vigia que trabalha
//        sempre e' um vigia avariado*)
//     c) ele EXISTE — *uma correcao que nao chega ao ponto de chamada nao e'
//        correcao (o `#192`)*
// ===========================================================================
test('***o recorte tem um VIGIA de tamanho*** — e nao fica congelado no primeiro', async () => {
  const { readFile } = await import('node:fs/promises');
  const { join, dirname, resolve } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const semCom = (t) => t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  const fonte = semCom(await readFile(join(APP, 'src', 'app.js'), 'utf8'));

  // *(c) O vigia existe, e e' um relogio.*
  assert.match(fonte, /relogioDoTamanho = globalThis\.setInterval\?\.\(/,
    '*o vigia do tamanho desapareceu — e o recorte volta a congelar no primeiro '
    + 'tamanho medido, que e o defeito que o operador via como serra*');

  // *O corpo do vigia, do `setInterval` ate' ao fim.*
  const i = fonte.indexOf('relogioDoTamanho = globalThis.setInterval?.(');
  assert.ok(i >= 0, 'nao achei o vigia para recortar');
  const corpo = fonte.slice(i, i + 1400);

  // *(a) Ele LE o tamanho do aro.*
  assert.match(corpo, /(clientWidth|clientHeight|getBoundingClientRect)/,
    'o vigia nao mede o aro — *nao tem como saber que o tamanho mudou*');

  // *(b) E so' recalcula quando MUDA.* *Sem esta linha o vigia chama
  // `caminhoDaCapa` ~4x por segundo para sempre — e o `path` sao 4.224 pontos.*
  //
  // ***E ele compara com `ladoQueOPathTem`, e NAO com um numero que ele proprio
  // guardou.*** *Esta distincao custou uma regressao inteira: a primeira versao
  // comparava com o ultimo tamanho que o VIGIA tinha visto, e no arranque a frio
  // o aro ja' media `459` no primeiro tique enquanto o `path` la' dentro era o
  // de `388,78`.* *O vigia guardava `459`, e nunca mais disparava.*
  //
  // > ### ***"Contra o que o `path` foi ESCRITO — nao contra o que o vigia viu.***
  // > ### ***Sao dois numeros diferentes, e so' o primeiro responde a pergunta***
  // > ### ***que interessa: este `path` ainda serve esta caixa?"***
  assert.match(corpo, /ladoQueOPathTem/,
    'o vigia compara com um numero que ele proprio guardou, e nao com o tamanho '
    + 'para que o `path` foi escrito — *e no arranque a frio isso nao dispara '
    + 'nunca, porque o aro ja mede o tamanho final antes do primeiro tique*');

  // *(b2) E o vigia NAO guarda estado proprio nenhum.* *Um segundo numero a
  // saber a mesma coisa e' um segundo numero a ficar desactualizado (o `#301`).*
  assert.doesNotMatch(corpo, /tamanhoDoAroVisto/,
    'o vigia voltou a guardar o ultimo tamanho visto — *esse estado paralelo '
    + 'deixava-o cego no arranque, com o `path` velho por baixo*');

  // *E o tecto do `0`.* *Um aro ainda nao medido da' `0`, e um `path` de `0`
  // apagava a arte.*
  assert.match(corpo, /medida < 40/,
    'o vigia aceita um aro de tamanho `0` — *e o `path` de um aro de `0` apaga a arte*');

  // ***E O CONTROLE:*** *o vigia tem de estar ARMADO no arranque do modulo, e
  // nao dentro de uma funcao que talvez nunca corra.*
  //
  // *A primeira versao deste controle procurava `function` na vizinhanca — e
  // **apanhava o `refazerOQueDependeDoTamanho`, que o vigia CHAMA e nao o
  // contem**.* *O controle acusava o codigo certo.*
  //
  // **O que distingue «armado» de «dentro de uma funcao» e' a INDENTACAO:** *o
  // vigia esta' na coluna zero, ao nivel do modulo.* *Dentro de uma funcao
  // estaria recuado.*
  assert.match(fonte, /^relogioDoTamanho = globalThis\.setInterval\?\.\(/m,
    'o vigia nao esta na coluna zero — *parece estar dentro de uma funcao, e um '
    + 'vigia que so arma quando alguem se lembra de o chamar nao vigia nada*');

  // *E ele TEM de chamar a porta unica — *o `#301`: uma correcao que nao chega
  // ao ponto de chamada nao e' correcao.*
  assert.match(corpo, /refazerOQueDependeDoTamanho\(\)/,
    'o vigia nao chama o `refazerOQueDependeDoTamanho` — *recalcula uma coisa so, '
    + 'e o outro consumidor do tamanho fica para tras*');
});

test('***e o vigia NAO e o `ResizeObserver`*** — *que esta medido como inerte*', async () => {
  // *A tentacao, quando se descobre que o recorte congela, e' "e' so' ligar o
  // `ResizeObserver`".* ***Mas ele JA' ESTA' ligado*** *(em `app.js`, sobre o
  // `aroDaCapa`) **e o recorte congelava na mesma** — porque o observador
  // depende dos frames do compositor para entregar, e nos primeiros deles a
  // vitrine ainda nao tem tamanho.*
  //
  // > ### ***"Ligar outra vez o instrumento que nao entregou nao e' uma cura:***
  // > ### ***e' uma segunda espera."***
  //
  // *Este teste existe para a proxima sessao nao desfazer o vigia a pensar que
  // ele e' redundante com o observador.*
  const { readFile } = await import('node:fs/promises');
  const { join, dirname, resolve } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const fonte = await readFile(join(APP, 'src', 'app.js'), 'utf8');

  // *O observador continua la' — nao foi removido.*
  assert.match(fonte, /observadorDaCapa = new globalThis\.ResizeObserver/,
    'o ResizeObserver foi removido — *ele nao faz mal nenhum, e ajuda quando os '
    + 'frames chegam*');

  // *E o vigia tambem — a rede que nao depende dos frames.*
  assert.match(fonte, /relogioDoTamanho = globalThis\.setInterval\?\.\(/,
    'o vigia foi removido — *e era ele, e nao o observador, que estava a '
    + 'descongelar o recorte*');

  // ***E os dois chegam ao MESMO consumidor*** — *o `#301`: uma porta por
  // regra, e nao duas a saber da mesma coisa.*
  const portas = (fonte.match(/refazerOQueDependeDoTamanho\(\)/g) || []).length;
  assert.ok(portas >= 2,
    `so' ha' ${portas} chamada a \`refazerOQueDependeDoTamanho\` — *o vigia e o `
    + 'resize tem de entrar pela mesma porta, senao um deles esquece-se de um '
    + 'dos consumidores*');
});

// ===========================================================================
// ***E O `path` PASSA A LEVAR O TAMANHO DELE***
// ===========================================================================
// *A metade da cura que fecha o arranque a frio.* *O vigia so' sabe se o `path`
// ficou velho se souber para que tamanho ele foi escrito — e quem o escreve e'
// **uma so' funcao**.*
//
// > ### ***"Se o tamanho viaja ao lado do `path`, entao ha' um dado e um dono.***
// > ### ***Se ficasse so' no vigia, haveria dois sitios a saber a mesma coisa —***
// > ### ***e um deles a esquecer-se."***
//
// *As duas metades deste teste tem de estar juntas:* **se alguem apagar a
// escrita em `aplicarORecorteDaCapa` e deixar o vigia, o vigia compara contra
// `0` para sempre e recalcula sem parar.** *Nenhuma das duas sozinha e' uma cura.*
// ===========================================================================
test('***o `path` leva o tamanho com que foi escrito*** — e o vigia le-o', async () => {
  const { readFile } = await import('node:fs/promises');
  const { join, dirname, resolve } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const semCom = (t) => t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  const fonte = semCom(await readFile(join(APP, 'src', 'app.js'), 'utf8'));

  // *A declaracao existe, na coluna zero, com `var`* — *pela razao do hoisting
  // que a nota ao lado do `relogioDoTamanho` ja' explica: o vigia arma no
  // arranque do modulo, e um `let` aqui daria `ReferenceError` dentro do
  // `setInterval`, onde nao ha' ninguem a olhar.*
  assert.match(fonte, /^var ladoQueOPathTem = 0;/m,
    'o `ladoQueOPathTem` desapareceu, ou deixou de ser um `var` na coluna zero — '
    + '*e sem ele o vigia nao tem contra o que comparar*');

  // *E a ESCRITA esta' onde o `path` e' escrito.* *Nao chega existir a variavel.*
  const i = fonte.indexOf('alvo.style.clipPath = `path(');
  assert.ok(i >= 0, 'nao achei onde o `clip-path` e escrito');
  const vizinhanca = fonte.slice(i, i + 900);
  assert.match(vizinhanca, /ladoQueOPathTem\s*=\s*ladoDoRecorte/,
    'o `path` e escrito sem dizer para que tamanho — *e um `path` sem o tamanho '
    + 'dele e um `path` que ninguem consegue saber se ficou velho*');

  // ***E O CONTROLE:*** *a escrita tem de ser com `ladoDoRecorte` — o lado que
  // RECEBE o recorte — e nao com o do disco.* *Escrever la' o lado do disco daria
  // um numero que nao corresponde ao `path` que foi de facto desenhado, e o vigia
  // voltaria a comparar duas coisas diferentes.*
  assert.doesNotMatch(vizinhanca, /ladoQueOPathTem\s*=\s*(ladoDoDisco|disco)/,
    'o `path` declara um tamanho que NAO e o lado com que foi desenhado — *a '
    + 'mesma discordancia que punha um `path` de `388,78` num aro de `458,63`*');
});

// ═══════════════════════════════════════════════════════════════════════════
// A MATRIZ — 3 estilos x 2 formas x 2 modos de disco, travada como REGRA
// ═══════════════════════════════════════════════════════════════════════════
//
// ***MEDIDO no browser em 26/10/2026, nas 12 celulas, com o aro a `458,63`:***
//
//     modo `capa` ..... clip em ** 0 de 6 ** celulas  (todos os estilos e formas)
//     modo `redondo` .. clip em ** 6 de 6 ** celulas
//     o raio maximo ... ** 227,64 ** em todas as 6
//     o meio-aro ...... ** 229,31 **
//     a folga ......... ** 1,67 px ** em todas as 6
//     a razao ......... ** 0,9927 ** em todas as 6
//
// ---------------------------------------------------------------------------
// ***O DESVIO DO PLANO, ESCRITO PARA NAO SER ESQUECIDO***
// ---------------------------------------------------------------------------
// *O §12.7 do plano pede «matriz 3 estilos x 2 formas x **2 formatos**».*
//
// ***O app NAO tem tres formatos de disco: tem DOIS MODOS.*** *`MODOS_DO_DISCO
// = ["capa", "redondo"]` — *e o `quadrado` foi cancelado pelo operador, com as
// palavras dele:*
//
//     > ### *"cancela tudo desse quadrado, ficou muito ruim, deixa o quadrado
//     > ### sem animaçoes quando decidir por somente a capa da musica na
//     > ### vitrine ela nao tera efeitos somente havera efeitos se for disco"*
//
// ***A matriz e' 3 x 2 x 2 = 12 celulas, e esta' toda medida acima.***
// *Usa-se a clausula de sobreposicao do proprio plano («prefira a solucao
// comprovadamente compativel, documentando o motivo»).*
//
// ---------------------------------------------------------------------------
// A REGRA QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// ***Nao se pode correr o browser num teste, mas pode-se ler a DECISAO.***
// *E a decisao tem uma linha so', e e' ela que o desenho obedece:*
//
//     `if (efetivo !== "redondo") { clipPath = ""; return; }`
//
// ***Travam-se as duas metades:*** *que a linha existe, e que o unico modo com
// recorte e' o `redondo`.*
test('***a MATRIZ*** — *so o `redondo` recebe recorte; o `capa` sai intacto*', async () => {
  const { readFileSync } = await import('node:fs');
  const texto = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

  // --- 1. Os dois modos, e so' dois. ---------------------------------------
  const m = texto.match(/const MODOS_DO_DISCO = \[([^\]]+)\]/);
  assert.ok(m, 'nao se encontrou o `MODOS_DO_DISCO`');
  const modos = m[1].match(/"([^"]+)"/g).map((s) => s.slice(1, -1));
  assert.deepEqual(modos, ['capa', 'redondo'],
    `o app tem de ter exactamente dois modos de disco — *tem ${JSON.stringify(modos)}*.\n`
    + '*O `quadrado` foi cancelado pelo operador: nao volte a acrescenta-lo sem '
    + 'ordem expressa.*');

  // --- 2. O recorte e' decidido por uma linha so'. -------------------------
  // *Procura-se a guarda que fecha o clip no modo sem recorte.*
  const guarda = texto.indexOf('if (efetivo !== "redondo")');
  assert.ok(guarda > 0,
    'nao se encontrou a guarda `if (efetivo !== "redondo")` — *e e ela que '
    + 'impede a capa de receber o recorte do disco.*');

  // *E logo a seguir, as DUAS atribuicoes que o limpam.*
  const depois = texto.slice(guarda, guarda + 400);
  assert.ok(/alvo\.style\.clipPath = ""/.test(depois),
    'a guarda do `capa` tem de limpar o `clipPath` do ARO — *sem isso o recorte '
    + 'do modo anterior fica aplicado, e a capa vira serra.*');
  assert.ok(/vitrineCapa\.style\.clipPath = ""/.test(depois),
    'a guarda do `capa` tem de limpar tambem o `clipPath` da CAPA — *sao os '
    + 'dois alvos possiveis, e um so' + ' deixaria o outro a mentir.*');

  // --- 3. E o recorte so' se escreve DEPOIS da guarda. ---------------------
  // ***A ordem e' a regra.*** *Um `clipPath = path(...)` escrito ANTES da guarda
  // seria anulado por ela em todos os modos — *e o anel nunca teria onda.*
  const escritas = [...texto.matchAll(/\.style\.clipPath = (`[^`]*`|"[^"]*")/g)];
  assert.ok(escritas.length >= 3,
    `esperavam-se pelo menos 3 escritas de \`clipPath\` (2 limpezas + 1 path) `
    + `— *encontraram-se ${escritas.length}*`);
  for (const e of escritas) {
    if (e[1] === '""') continue;
    assert.ok(e.index > guarda,
      'ha' + ' uma escrita de `clipPath` com um `path` ANTES da guarda do '
      + '`capa` — *ela seria sempre anulada, e o anel ficaria sem onda em '
      + 'silencio.*');
  }
});

test('***e as 12 celulas TEM a mesma folga*** — *1,67 px, em todos os estilos*', () => {
  // =========================================================================
  // ***A folga nao pode depender do ESTILO nem da FORMA.***
  // =========================================================================
  // *A sonda mediu `1,67 px` nas seis celulas do `redondo`, e o mesmo raio
  // (`227,64`) em todas.* *E isso tem de ser assim:* o recorte desenha-se sobre
  // o **aro**, e o aro nao sabe que estilo esta' escolhido.
  //
  // > ### ***"Se a folga mudasse com o estilo, o recorte estaria a ler uma***
  // > ### ***variavel que nao e' dele — *e o primeiro estilo novo a nascer***
  // > ### ***partia a geometria em silencio."***
  //
  // *Aqui prova-se a parte que se pode provar sem browser:* **o `caminhoDaCapa`
  // so' depende do lado** — *nao recebe estilo, nem forma, nem sensibilidade.*
  // =======================================================================
  const lados = [389, 420, 458.63, 475, 800];
  const vistos = new Map();
  for (const lado of lados) {
    const { path, medidas } = caminhoDaCapa(lado, lado);
    const c = caixaDoCaminho(path);
    const meioAro = lado / 2;
    const folga = meioAro - Math.max(meioAro - c.minX, c.maxX - meioAro);
    const razao = +(Math.max(meioAro - c.minX, c.maxX - meioAro) / meioAro).toFixed(4);
    vistos.set(lado, { folga: +folga.toFixed(2), razao, n: medidas?.n ?? c.n });

    // *A folga positiva e pequena — *a onda tem de tocar a borda.*
    assert.ok(folga > 0.2,
      `lado=${lado}: folga ${folga.toFixed(3)} px — *o path encosta ao aro.*`);
    assert.ok(folga < lado * 0.05,
      `lado=${lado}: folga ${folga.toFixed(3)} px e' grande de mais — *a onda `
      + `deixou de tocar a borda, e o recorte virou um circulo.*`);

    // ***E A RAZAO TEM DE SER A MESMA EM TODAS AS ESCALAS.***
    // *Se mudasse com o lado, o desenho nao seria aditivo — *seria um ajuste.*
    const esperada = 0.9927;
    assert.ok(Math.abs(razao - esperada) < 0.005,
      `lado=${lado}: a razao e' ${razao}, e a sonda mediu ${esperada} — *a `
      + `relacao entre o path e o aro deixou de ser constante.*`);
  }

  // *E o retrato do que foi medido, para quem ler o erro.*
  assert.equal(vistos.size, lados.length);
});
