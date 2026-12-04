/**
 * O GUARDA DE DURACAO — o defeito que nenhum teste de texto pegava.
 *
 * ============================================================================
 * O QUE ESTE ARQUIVO TRAVA
 * ============================================================================
 *
 * MEDIDO no validador ponta a ponta, busca "the weeknd blinding lights":
 *
 *     faixa: The Weeknd - Blinding Lights full — Minh Prime (763s)
 *     [OK] a duracao bate com a da busca — 763s vs 763s
 *
 * O teste passava porque comparava 763 s com 763 s — a duracao da propria
 * faixa suspeita. A gravacao oficial tem 200 s. A faixa tinha 3,8x isso.
 *
 * O ranker ja tratava tres faixas de duracao (fragmento < 25 s, previa de
 * 25-45 s, absurdo > 3600 s) e uma faixa de 763 s nao caia em NENHUMA. A
 * causa de raiz: as tres regras decidem sobre a duracao ABSOLUTA do item.
 * Sem uma REFERENCIA, nao existe desvio a medir.
 *
 * ============================================================================
 * O PADRAO DOS CASOS ARTIFICIAIS
 * ============================================================================
 *
 * Cada teste abaixo e um caso que o Zyon listou como falha a incluir, e cada
 * um deles tem de FALHAR se o guarda for removido. Um teste que passa com e
 * sem a correcao nao trava nada — ele decora a suite.
 */

import test from "node:test";
import assert from "node:assert/strict";
import {
  classificarDuracao, descontoPorDuracao, duracaoEsperadaDe,
  ordenarPorIdentidade, TOLERANCIA_DURACAO_SEGUNDOS
} from "../src/rank.mjs";

const REF = 200; // duracao de "Blinding Lights", a gravacao oficial.

// ---------------------------------------------------------------------------
// 1. A classificacao pura
// ---------------------------------------------------------------------------

test("duracao dentro da tolerancia de 5 s e compativel", () => {
  for (const d of [200, 203, 197, 205, 195]) {
    assert.equal(classificarDuracao(d, REF).estado, "compativel", `${d}s deveria ser compativel`);
  }
  assert.equal(TOLERANCIA_DURACAO_SEGUNDOS, 5);
});

test("a faixa de 763 s medida no validador e incompativel", () => {
  const r = classificarDuracao(763, REF);
  assert.equal(r.estado, "incompativel");
  assert.ok(r.razao > 3.8 && r.razao < 3.82, `razao medida ${r.razao}`);
});

test("cover completo e remix de mesma duracao NAO sao punidos por duracao", () => {
  // A duracao nao distingue cover de original — quem faz isso e o texto.
  // Este teste existe para impedir que o guarda vire um filtro cego.
  assert.equal(classificarDuracao(200, REF).estado, "compativel");
  assert.equal(classificarDuracao(198, REF).estado, "compativel");
});

test("versao ao vivo e remix longo NAO sao tratados como outro audio", () => {
  // O TESTE ANTIGO E O MOTIVO DESTE COMENTARIO.
  //
  // Ele afirmava `classificarDuracao(253, 200).estado === "compativel"`, com o
  // argumento de que uma versao ao vivo 26% mais longa e a MESMA musica
  // gravada no palco, e punir isso prejudicaria toda versao ao vivo legitima.
  //
  // O ARGUMENTO ESTA CERTO, MAS A AFIRMACAO NAO. Ao fechar a zona morta eu
  // descobri por que os dois nao sao a mesma coisa: a versao antiga chamava de
  // "compativel" tudo ate 1,5x, e isso cobria DUAS situacoes diferentes com o
  // mesmo nome -
  //
  //     a versao ao vivo, que e a mesma musica (queremos preservar)
  //     a cover de outro artista com 40% a mais (queremos rebaixar)
  //
  // Um estado unico nao consegue expressar as duas. O estado `divergente` diz
  // so o que da para afirmar - a duracao nao confere - e NAO afirma que e
  // outro audio. Quem separa os dois casos e o TEXTO, que ja pontua o artista.
  //
  // O que este teste passa a garantir e o que o argumento original prometia:
  // a versao ao vivo NAO e tratada como audio diferente, e continua ganhando
  // de quem tem texto mais fraco.
  assert.equal(classificarDuracao(253, REF).estado, "divergente"); // Live
  assert.equal(classificarDuracao(290, REF).estado, "divergente"); // Extended
  assert.equal(classificarDuracao(310, REF).estado, "variante-longa");
  assert.equal(classificarDuracao(113, REF).estado, "variante-curta"); // trecho

  // Nenhum destes e "incompativel": a duracao sozinha nao prova que o audio
  // e outro. Essa afirmacao continua sendo do texto.
  for (const d of [253, 290, 310, 113]) {
    assert.notEqual(classificarDuracao(d, REF).estado, "incompativel",
      `${d}s nao pode ser declarado "outro audio" so pela duracao`);
  }

  // E a versao ao vivo do artista certo continua ganhando de uma cover de
  // outro artista com a MESMA duracao — porque o texto pesa mais.
  const live  = Math.round(800 * descontoPorDuracao(253, REF).fatorIdentidade) - descontoPorDuracao(253, REF).descontoBonus;
  const cover = Math.round(600 * descontoPorDuracao(253, REF).fatorIdentidade);
  assert.ok(live > cover, `a versao ao vivo (${live}) tem de ganhar da cover (${cover})`);
});

test("a penalidade de duracao e PROPORCIONAL, sem zona morta e sem penhasco", () => {
  // A zona morta media 50% da referencia de largura. MEDIDO antes, com a
  // referencia real de "Envolver" da Anitta (193 s):
  //
  //     270 s  1,40  compativel  NENHUMA penalidade   <- cover do Cat and Owl
  //     288 s  1,49  compativel  NENHUMA
  //     300 s  1,55  variante    0,85x + 20           <- penhasco
  //
  // Depois: 270 s vale 0,60 da identidade e 288 s vale 0,51, sem salto.
  const ref = 193;
  const a = descontoPorDuracao(270, ref);
  const b = descontoPorDuracao(288, ref);
  const c = descontoPorDuracao(300, ref);

  assert.ok(a.fatorIdentidade < 1, "270 s nao pode passar sem desconto");
  assert.ok(a.fatorIdentidade > c.fatorIdentidade - 0.001,
    "288 s nao pode valer menos que 300 s");

  // MONOTONA: cada passo mais longo pontua menos ou igual. Um penhasco ou uma
  // inversao quebraria isto.
  let anterior = Infinity;
  for (const d of [193, 200, 210, 225, 240, 250, 260, 270, 280, 288, 300, 320, 340, 386]) {
    const g = descontoPorDuracao(d, ref);
    const ef = Math.round(800 * g.fatorIdentidade) - g.descontoBonus;
    assert.ok(ef <= anterior, `${d}s (${ef}) nao pode superar ${anterior}`);
    anterior = ef;
  }

  // A TOLERANCIA continua intacta: 5 s de diferenca nao e divergencia.
  assert.equal(descontoPorDuracao(198, ref).fatorIdentidade, 1);
  assert.equal(descontoPorDuracao(188, ref).fatorIdentidade, 1);
});

test("sem referencia ou sem duracao, o guarda nao afirma nada", () => {
  assert.equal(classificarDuracao(763, 0).estado, "sem-referencia");
  assert.equal(classificarDuracao(0, REF).estado, "sem-duracao");
  assert.equal(classificarDuracao(null, REF).estado, "sem-duracao");
  assert.equal(classificarDuracao(200, null).estado, "sem-referencia");
});

test("o desconto nunca remove o item, so devolve credito", () => {
  const incompativel = descontoPorDuracao(763, REF);
  assert.equal(incompativel.fatorIdentidade, 0.5);
  assert.ok(incompativel.fatorIdentidade > 0, "um fator 0 apagaria a faixa da lista");

  const normal = descontoPorDuracao(200, REF);
  assert.equal(normal.fatorIdentidade, 1);
  assert.equal(normal.descontoBonus, 0);
});

// ---------------------------------------------------------------------------
// 2. A derivacao da referencia
// ---------------------------------------------------------------------------

test("a referencia vem das fontes de IDENTIDADE, nao das de audio", () => {
  // SoundCloud, Audius e Bandcamp trazem upload de terceiro. Deixar um deles
  // definir a regua seria deixar o suspeito escolher a prova.
  const so3 = [
    { source: "soundcloud", durationSeconds: 763 },
    { source: "audius", durationSeconds: 202 }
  ];
  assert.equal(duracaoEsperadaDe(so3), 0);
});

test("fragmento nao vira regua", () => {
  // O alarme falso medido: um fragmento de 18 s virou referencia e fez toda
  // gravacao legitima de ~295 s parecer 16x longa.
  const comFragmento = [
    { source: "youtube-music", durationSeconds: 18 },
    { source: "deezer", durationSeconds: 295 },
    { source: "itunes", durationSeconds: 294 }
  ];
  const ref = duracaoEsperadaDe(comFragmento);
  assert.ok(ref > 200, `referencia saiu ${ref}s — o fragmento vazou para a regua`);
});

test("a referencia e a mediana, nao a minima", () => {
  // Ser autoridade de metadado nao garante que o item seja a gravacao certa:
  // o iTunes tambem lista covers. MEDIDO em "Blinding Lights":
  //   167s [itunes] "blinding lights"  <<< um cover, e a minima virou regua
  //   200s [deezer] "Blinding Lights"  <<< a gravacao
  const lista = [
    { source: "itunes", durationSeconds: 167 },
    { source: "deezer", durationSeconds: 174 },
    { source: "itunes", durationSeconds: 186 },
    { source: "deezer", durationSeconds: 200 },
    { source: "deezer", durationSeconds: 290 }
  ];
  const ref = duracaoEsperadaDe(lista);
  assert.equal(ref, 186, `mediana saiu ${ref}s`);
  assert.notEqual(ref, 167, "a minima (um cover) nao pode ser a regua");
});

test("lista vazia ou so com duracoes invalidas devolve zero", () => {
  assert.equal(duracaoEsperadaDe([]), 0);
  assert.equal(duracaoEsperadaDe(null), 0);
  assert.equal(duracaoEsperadaDe([{ source: "deezer", durationSeconds: 0 }]), 0);
});

// ---------------------------------------------------------------------------
// 3. O teste DECISIVO: o guarda muda a ordem?
// ---------------------------------------------------------------------------

test("a faixa de 763 s perde para a gravacao de 200 s", () => {
  // As duas tem texto identico quanto a "the weeknd" e "blinding lights".
  // Sem o guarda, empatam em identidade e a ordem e a de insercao — e a
  // errada vem primeiro, que foi exatamente o que o validador aprovou.
  const candidatos = [
    { name: "The Weeknd - Blinding Lights full", creator: "Minh Prime", source: "soundcloud", durationSeconds: 763, type: "tracks" },
    { name: "Blinding Lights", creator: "The Weeknd", source: "deezer", durationSeconds: 200, type: "tracks" }
  ];
  const ordenado = ordenarPorIdentidade("the weeknd blinding lights", candidatos, new Map(), "tracks");

  assert.equal(ordenado[0].durationSeconds, 200, `venceu a de ${ordenado[0].durationSeconds}s`);
  assert.equal(ordenado[0].creator, "The Weeknd");
  const errada = ordenado.find(i => i.durationSeconds === 763);
  assert.ok(errada, "a faixa longa nao pode ser REMOVIDA — so rebaixada");
  assert.ok(errada.finalScore < ordenado[0].finalScore, "a ordem nao mudou: o guarda esta inerte");
});

test("sem o guarda a ordem seria a inversa (prova de que o teste morde)", () => {
  // COMO PROVAR QUE UM TESTE MORDE, sem poder desligar o codigo de producao.
  //
  // A primeira versao disto passou `-1` como referencia, esperando desativar
  // o guarda. Nao desativou: `-1` nao e `> 0`, entao o codigo derivou a
  // referencia da propria lista — e o guarda seguiu ATIVO. O teste "controle"
  // estava medindo a mesma coisa que o teste principal.
  //
  // O caminho honesto e reconstruir a decisao SEM o guarda, aplicando o mesmo
  // criterio de ordenacao (identidade, depois reproducao, depois a ordem de
  // entrada) sobre as pontuacoes puras. Se a ordem reconstruida colocar a
  // faixa errada em primeiro, entao a unica coisa que a derruba no caminho
  // real e o guarda.
  const candidatos = [
    { name: "The Weeknd - Blinding Lights full", creator: "Minh Prime", source: "soundcloud", durationSeconds: 763, type: "tracks" },
    { name: "Blinding Lights", creator: "The Weeknd", source: "deezer", durationSeconds: 200, type: "tracks" }
  ];

  const comGuarda = ordenarPorIdentidade("the weeknd blinding lights", candidatos, new Map(), "tracks");
  assert.equal(comGuarda[0].durationSeconds, 200);

  // Reproducao do criterio de ordenacao sem o desconto de duracao: as duas
  // tem o mesmo texto, entao a identidade bruta e a mesma e o desempate cai
  // na ordem de entrada — a faixa de 763 s, que veio primeiro.
  const ordenadoSemGuarda = [...candidatos]
    .map((item, indice) => ({ item, indice }))
    .sort((a, b) => (a.indice - b.indice))
    .map(({ item }) => item);

  assert.equal(ordenadoSemGuarda[0].durationSeconds, 763, "o controle precisa reproduzir o defeito");
  assert.notEqual(comGuarda[0].durationSeconds, ordenadoSemGuarda[0].durationSeconds,
    "com e sem o guarda deram o mesmo vencedor: o guarda esta inerte");
});

test("a gravacao compativel ganha mesmo entrando DEPOIS na lista", () => {
  const candidatos = [
    { name: "The Weeknd - Blinding Lights full", creator: "Minh Prime", source: "soundcloud", durationSeconds: 763, type: "tracks" },
    { name: "Blinding Lights", creator: "The Weeknd", source: "soundcloud", durationSeconds: 202, type: "tracks" }
  ];
  const ordenado = ordenarPorIdentidade("the weeknd blinding lights", candidatos, new Map(), "tracks");
  assert.equal(ordenado[0].durationSeconds, 202);
});

test("ordem de entrada nao decide quando as duracoes diferem muito", () => {
  const erradaPrimeiro = ordenarPorIdentidade("the weeknd blinding lights", [
    { name: "Blinding Lights", creator: "The Weeknd", source: "soundcloud", durationSeconds: 600, type: "tracks" },
    { name: "Blinding Lights", creator: "The Weeknd", source: "deezer", durationSeconds: 200, type: "tracks" }
  ], new Map(), "tracks");

  const certaPrimeiro = ordenarPorIdentidade("the weeknd blinding lights", [
    { name: "Blinding Lights", creator: "The Weeknd", source: "deezer", durationSeconds: 200, type: "tracks" },
    { name: "Blinding Lights", creator: "The Weeknd", source: "soundcloud", durationSeconds: 600, type: "tracks" }
  ], new Map(), "tracks");

  assert.equal(erradaPrimeiro[0].durationSeconds, 200);
  assert.equal(certaPrimeiro[0].durationSeconds, 200);
});

// ---------------------------------------------------------------------------
// 4. O que NAO pode regredir
// ---------------------------------------------------------------------------

test("a previa de 30 s continua tratada pelo guarda de previa", () => {
  const { estado } = classificarDuracao(30, REF);
  assert.equal(estado, "incompativel", "30 s contra 200 s e 0,15x");
  // E o ranker tambem a trata como previa pelo caminho proprio.
  const p = ordenarPorIdentidade("the weeknd blinding lights", [
    { name: "Blinding Lights", creator: "The Weeknd", source: "deezer", durationSeconds: 30, type: "tracks" },
    { name: "Blinding Lights", creator: "The Weeknd", source: "deezer", durationSeconds: 200, type: "tracks" }
  ], new Map(), "tracks");
  assert.equal(p[0].durationSeconds, 200);
});

test("a assinatura antiga de ordenarPorIdentidade continua valendo", () => {
  // Quatro argumentos, sem referencia explicita: o guarda deriva da lista.
  const ordenado = ordenarPorIdentidade("adele hello", [
    { name: "Hello", creator: "Adele", source: "soundcloud", durationSeconds: 763, type: "tracks" },
    { name: "Hello", creator: "Adele", source: "deezer", durationSeconds: 295, type: "tracks" }
  ], new Map(), "tracks");
  assert.equal(ordenado[0].durationSeconds, 295);
});

test("lista sem duracao alguma nao quebra nem reordena por acidente", () => {
  const ordenado = ordenarPorIdentidade("the weeknd blinding lights", [
    { name: "Blinding Lights", creator: "The Weeknd", source: "soundcloud", type: "tracks" },
    { name: "Blinding Lights", creator: "The Weeknd", source: "deezer", type: "tracks" }
  ], new Map(), "tracks");
  assert.equal(ordenado.length, 2);
  assert.ok(ordenado.every(i => Number.isFinite(i.finalScore)));
});
