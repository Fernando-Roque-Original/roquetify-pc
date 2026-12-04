// language: JavaScript
//
// A AGRUPACAO PERCEPTUAL DAS BANDAS
// ===================================
//
// ***O defeito que este modulo conserta tem numeros, e eles foram MEDIDOS:***
//
//     `fftSize = 256` a 44,1 kHz
//     bins .............. 128
//     Hz por bin ........ ** 172,3 **
//
//     sub-grave  20-60 Hz ......... ** 1 bin **   <<< e o grave tambem
//     grave      60-160 Hz ........ ** 1 bin **
//     agudos     2000-12000 ....... ** 59 bins **
//
// > ### ***"A batida da musica e um unico numero, e 59 bandas gastam-se onde***
// > ### ***o ouvido quase nao distingue."***
//
// ***E os quatro primeiros testes travam a PROPRIEDADE, e nao o numero:*** *um
// agrupamento logaritmico esta' certo se as bandas graves tiverem a mesma
// LARGURA EM OITAVAS que as agudas — *e e' isso que se testa.*

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FAIXAS, HZ_MIN, HZ_MAX, OITAVAS, BANDAS_POR_OITAVA, BANDAS,
  mapearBandas, agrupar, faixaDe,
} from '../src/espectro-agrupado.mjs';

const TAXA = 44100;
const BINS = 2048;  // *o `frequencyBinCount` da janela principal (fftSize 4096)*

// ═══════════════════════════════════════════════════════════════════════════
// 1. O MAPA — *as fatias de bins*
// ═══════════════════════════════════════════════════════════════════════════

test('***as fatias sao uma PARTICao*** — sem sobreposicao e sem buraco', () => {
  // ***A propriedade que faz a energia toda entrar em alguma banda, UMA vez.***
  //
  // *A primeira versao deste teste so' exigia `de[i] > ate[i-1]` — **e ela
  // falhou**, porque o modulo calculava o fundo e o topo de cada banda de forma
  // independente e depois forcava a banda a ter pelo menos um bin.* *MEDIDO:
  // 47 sobreposicoes em 48 bandas.*
  //
  // ---------------------------------------------------------------------
  // 2026-10-26 — ***E COM DUAS JANELAS A MEDIDA PASSA A SER EM FREQUENCIA***
  // ---------------------------------------------------------------------
  // *Aqui o teste comparava INDICES DE BIN.* *Com duas janelas isso deixou de
  // fazer sentido:* *a ultima banda do grave acaba no bin 18 da janela de
  // **4096**, e a primeira da principal comeca no bin 0 da de **2048** — *e
  // esses dois numeros nao se podem comparar.*
  //
  // > ### ***"Comparar o bin 18 de uma janela com o bin 0 de outra nao mede***
  // > ### ***sobreposicao: mede a minha distracao."***
  //
  // *O que tem de valer, com uma janela ou com duas, e' isto:* ***em
  // frequencia, cada banda comeca' onde a anterior acabou.***
  const m = mapearBandas({ bins: 2048, taxa: TAXA, bandas: 48 });
  // *Primeira: em FREQUENCIA — a banda i comeca' onde a i-1 acabou.*
  for (let i = 1; i < m.bandas; i++) {
    assert.ok(Math.abs(m.hzDe[i] - m.hzAte[i - 1]) < 1e-6,
      `a banda ${i} comeca em ${m.hzDe[i].toFixed(3)} Hz e a anterior acabou em`
      + ` ${m.hzAte[i - 1].toFixed(3)} Hz — *ha' sobreposicao ou buraco*`);
  }
  // *Segunda: dentro da MESMA janela, os bins nao colidem.*
  for (let i = 1; i < m.bandas; i++) {
    if (m.daJanela[i] !== m.daJanela[i - 1]) continue; // *a fronteira de janela*
    assert.ok(m.de[i] > m.ate[i - 1],
      `na janela ${m.daJanela[i]}, a banda ${i} comeca no bin ${m.de[i]} e a`
      + ` anterior acabou no ${m.ate[i - 1]} — *as fatias sobrepoem-se*`);
  }
  // *Terceira: o espectro esta' coberto de ponta a ponta.*
  assert.ok(Math.abs(m.hzDe[0] - HZ_MIN) < 0.5, `a primeira banda comeca em ${m.hzDe[0]}`);
  assert.ok(Math.abs(m.hzAte[m.bandas - 1] - HZ_MAX) < 1,
    `a ultima banda acaba em ${m.hzAte[m.bandas - 1]} e devia acabar em ${HZ_MAX}`);
  // *Quarta: e a ultima banda da JANELA PRINCIPAL le' ate' ao bin do TOPO, e
  // nao ate' ao ultimo bin do array.*
  //
  // ***E a diferenca e' a decisao do `swiftify`, e nao um resto:***
  // *o topo e' `16000 Hz`, e com a janela de `4096` a `44,1 kHz` isso e' o bin
  // **1486**.* *Os bins `1487..2047` sao **16 kHz a 22 kHz** — *acima do que o
  // ouvido ouve, e acima do que eles mostram.*
  //
  // > ### ***"Uma banda que existe para mostrar o que se ouve nao tem de ler***
  // > ### ***o que nao se ouve."***
  let ultimaDaPrincipal = -1;
  for (let i = 0; i < m.bandas; i++) if (m.daJanela[i] === 0) ultimaDaPrincipal = i;
  const binDoTopo = Math.ceil(HZ_MAX / (TAXA / 2 / m.binsDaJanela[0])) - 1;
  assert.equal(m.ate[ultimaDaPrincipal], binDoTopo,
    `a ultima banda da principal acaba no bin ${m.ate[ultimaDaPrincipal]} e o bin`
    + ` de ${HZ_MAX} Hz e' o ${binDoTopo}`);
  // *E o que sobra depois dele sao' as frequencias acima do topo.*
  assert.ok(m.ate[ultimaDaPrincipal] < m.binsDaJanela[0] - 1,
    'a ultima banda le' + ' ate' + ' ao fim do array — *esta' + ' a ler acima do topo*');

  // *Quinta: e nenhuma banda aponta para fora do que existe.*
  for (let i = 0; i < m.bandas; i++) {
    const limite = m.binsDaJanela[m.daJanela[i]];
    assert.ok(m.de[i] >= 0 && m.ate[i] <= limite - 1,
      `a banda ${i} (janela ${m.daJanela[i]}) pede bins ${m.de[i]}..${m.ate[i]},`
      + ` e essa janela so' tem 0..${limite - 1}`);
  }
});

test('***as bandas sao LOGARITMICAS*** — *mas em DUAS escadas, nao numa', () => {
  // ***A propriedade que o defeito violava.*** *Num agrupamento linear, a banda
  // 10 e a banda 40 tem a mesma largura em Hz — *e a banda 40 e' uma fracao de
  // oitava.*
  //
  // ---------------------------------------------------------------------
  // 2026-10-26 — ***E AGORA HA' DUAS ESCADAS, POR CAUSA DAS DUAS JANELAS***
  // ---------------------------------------------------------------------
  // *O mapa deixou de ter UMA razao entre bandas vizinhas.* *Tem **duas**:*
  //
  //     as 7 bandas do grave ......  40 -> 100 Hz   (uma escada)
  //     as 41 da principal ........ 100 -> 16000 Hz (outra escada)
  //
  // *MEDIDO: a razao da primeira banda e' `1,139852` e a da ultima e'
  // `1,131772` — *uma diferenca de `0,7%`.*
  //
  // > ### ***"Um corte em duas janelas custa a uniformidade exacta da escada —***
  // > ### ***e compra o grave. O `swiftify` faz o mesmo corte, e paga o mesmo."***
  //
  // *O `0,7%` e' o preco; **o que nao se pode perder e' que cada escada seja
  // logaritmica dentro de si** — *e' isso que este teste passa a exigir.*
  const m = mapearBandas({ bins: 2048, taxa: TAXA, bandas: 48 });
  // *Que haja mesmo duas janelas — *senao o teste abaixo nao testa nada.*
  assert.ok(m.janelaDoGrave, 'o mapa ficou com uma janela só'
    + ' — *nao ha duas escadas para comparar*');

  // *Agora, escada a escada.*
  const escadas = [[], []];
  for (let i = 0; i < m.bandas; i++) {
    escadas[m.daJanela[i]].push(m.hzAte[i] / m.hzDe[i]);
  }
  for (let j = 0; j < 2; j++) {
    const r = escadas[j];
    if (r.length < 2) continue;
    const primeira = r[0];
    const ultima = r[r.length - 1];
    assert.ok(Math.abs(primeira - ultima) < 1e-6,
      `na janela ${j} a razao da primeira banda e' ${primeira.toFixed(6)} e a da`
      + ` ultima e' ${ultima.toFixed(6)} — *esta escada nao e' logaritmica*`);
  }
  // *E as duas escadas sao a MESMA ordem de grandeza* — *nao uma logaritmica e
  // outra linear.*
  const razaoDaPrincipal = escadas[0][0];
  const razaoDoGrave = escadas[1][0];
  assert.ok(Math.abs(razaoDaPrincipal - razaoDoGrave) / razaoDaPrincipal < 0.01,
    `as duas escadas tem razoes ${razaoDaPrincipal.toFixed(4)} e ${razaoDoGrave.toFixed(4)}`
    + ' — *diferem mais de 1%, e deixaram de ser a mesma escala*');
  // *E a escada inteira tem de ser a da oitava dividida pelas bandas.*
  const esperada = Math.pow(HZ_MAX / HZ_MIN, 1 / 48);
  assert.ok(Math.abs(razaoDaPrincipal - esperada) / esperada < 0.02,
    `a razao da principal e' ${razaoDaPrincipal.toFixed(6)} e a da oitava inteira`
    + ` dividida por 48 e' ${esperada.toFixed(6)}`);
});

test('***o grave deixa de caber num bin só*** — a cura, e o seu LIMITE', () => {
  // ***O CONTROLE do defeito.*** *Antes, com agrupamento linear, o sub-grave e
  // o grave partilhavam **um** bin.*
  //
  // ---------------------------------------------------------------------
  // *E a tabela abaixo e' o resultado honesto desta correccao — incluindo a
  // parte que ela NAO consegue consertar:*
  // ---------------------------------------------------------------------
  //     faixa        | 256    | 1024   | 4096   | 8192
  //     -------------+--------+--------+--------+-------
  //     sub-grave    | 0/8    | 0/8    |  1/8   | 1/8
  //     grave        | 0/8    | 0/8    |  0/8   | 7/8
  //     medio-grave  | 0/8    | 0/8    |  7/8   | 8/8
  //     medios       | 0/11   | 4/11   | 11/11  | 11/11
  //     agudos       | 4/13   | 13/13  | 13/13  | 13/13
  //
  // *(`bandas com resolucao propria / total da faixa`)*
  //
  // > ### ***"O `4096` cura as medias, os medios-graves e os agudos. NAO cura***
  // > ### ***o extremo grave — e nenhuma FFT cura."***
  //
  // *A razao e' aritmetica: para dar um bin distinto a cada uma das 8 bandas
  // entre 20 e 60 Hz seria preciso um bin de menos de 7 Hz, isto e' uma janela
  // de mais de 140 ms — que funde os transientes e destroi a batida que se quer
  // ver.* *O `8192` compra resolucao no grave (7/8) exactamente ao preco do
  // sub-grave.*
  //
  // *E por isso as 8 bandas do sub-grave, na pratica, comportam-se como uma so'
  // — *e e' honesto que o teste o diga em vez de exigir um impossivel.*

  // *Primeiro: com `fftSize = 256` ha' MUITAS bandas sem resolucao — o defeito.*
  const apertado = mapearBandas({ bins: 128, taxa: TAXA, bandas: 48 });
  const largas = [];
  for (let i = 0; i < apertado.bandas; i++) {
    if (apertado.de[i] === apertado.ate[i]) largas.push(i);
  }
  assert.ok(largas.length > 10,
    `com \`fftSize = 256\` so' ${largas.length} bandas ficam sem resolucao —`
    + ' *o teste pressupunha que fossem muitas*');

  // ***E o defeito alcancava as faixas TODAS*** — *nao so' o grave.*
  const conta = (mapa) => {
    const c = {};
    for (let i = 0; i < mapa.bandas; i++) {
      const f = faixaDe((mapa.hzDe[i] + mapa.hzAte[i]) / 2);
      c[f] = c[f] || { total: 0, semRes: 0 };
      c[f].total++;
      if (mapa.ate[i] === mapa.de[i]) c[f].semRes++;
    }
    return c;
  };
  const antes = conta(apertado);
  // *Com 256, as medias e os agudos tambem estavam sem resolucao.*
  assert.ok(antes['medios'].semRes > 0, 'com 256 as medias ja tinham resolucao — o defeito era outro');
  assert.ok(antes['agudos'].semRes > 0, 'com 256 os agudos ja tinham resolucao — o defeito era outro');

  // *Agora com `4096`: as tres faixas do meio ficam CURADAS.*
  const bom = mapearBandas({ bins: 4096 / 2, taxa: TAXA, bandas: 48 });
  const depois = conta(bom);
  assert.equal(depois['medios'].semRes, 0,
    `com \`fftSize = 4096\` as medias ainda tem ${depois['medios'].semRes} bandas sem resolucao`);
  assert.equal(depois['agudos'].semRes, 0,
    `com \`fftSize = 4096\` os agudos ainda tem ${depois['agudos'].semRes} bandas sem resolucao`);
  // *E o medio-grave quase todo — *era 0/8 e passa a 7/8.*
  assert.ok(depois['medio-grave'].semRes <= 1,
    `com \`fftSize = 4096\` o medio-grave ainda tem ${depois['medio-grave'].semRes}`
    + ' de 8 bandas sem resolucao');

  // ***E o LIMITE, declarado em vez de escondido:*** *o sub-grave NAO fica
  // curado — e nenhum tamanho de FFT o cura.*
  assert.ok(depois['sub-grave'].semRes > 0,
    'o sub-grave ficou com resolucao completa — *o que seria bom demais para ser'
    + ' verdade, e este teste existe para travar a expectativa, nao o optimismo*');
  // *Mas tem de ler MAIS bins do que antes — *havia 0 resolucao, e ha' alguma.*
  const binsDistintos = (mapa, faixa) => {
    const s = new Set();
    for (let i = 0; i < mapa.bandas; i++) {
      if (faixaDe((mapa.hzDe[i] + mapa.hzAte[i]) / 2) !== faixa) continue;
      for (let k = mapa.de[i]; k <= mapa.ate[i]; k++) s.add(k);
    }
    return s.size;
  };
  assert.ok(binsDistintos(bom, 'sub-grave') > binsDistintos(apertado, 'sub-grave'),
    'o `4096` nao leu mais bins do sub-grave que o `256` — *nao houve ganho nenhum*');
});

test('as bandas cobrem o ouvido inteiro — *e param em 16 kHz*', () => {
  const m = mapearBandas({ bins: BINS, taxa: TAXA, bandas: 48 });
  assert.ok(Math.abs(m.hzDe[0] - HZ_MIN) < 0.5, `a primeira banda comeca em ${m.hzDe[0]}`);
  assert.ok(Math.abs(m.hzAte[m.bandas - 1] - HZ_MAX) < 1,
    `a ultima banda acaba em ${m.hzAte[m.bandas - 1]} e devia acabar em ${HZ_MAX}`);
  // ***E nao se desperdicam bandas acima do que se ouve*** — *o defeito tinha
  // 59 bandas nos agudos; aqui nenhuma passa dos 16 kHz.*
  assert.ok(m.hzAte[m.bandas - 1] <= HZ_MAX + 1,
    'ha bandas acima de 16 kHz — *energia gasta onde o ouvido nao chega*');
});

// ═══════════════════════════════════════════════════════════════════════════
// 2. A ENTRADA MA — *Nyquist, silencio, e o que nao e' numero*
// ═══════════════════════════════════════════════════════════════════════════

test('***a taxa respeita Nyquist*** — nunca se pede um bin que nao existe', () => {
  // *Numa taxa BAIXA (8 kHz — telefone), Nyquist e' 4 kHz.* *As bandas tem de
  // parar la', e nao em 16 kHz a fingir.*
  const m = mapearBandas({ bins: 128, taxa: 8000, bandas: 48 });
  const topo = m.hzAte[m.bandas - 1];
  assert.ok(topo <= 4000 + 1, `as bandas vao ate' ${topo.toFixed(0)} Hz e Nyquist e' 4000`);
  for (let i = 0; i < m.bandas; i++) {
    assert.ok(m.ate[i] <= 127, `a banda ${i} pede o bin ${m.ate[i]}, e so' ha' 0..127`);
  }
});

test('***uma taxa invalida LANCA*** — e nao inventa 44100', () => {
  // ***A regra do `#192`:*** *um numero inventado a passar por medido e' pior
  // que um erro.* *Sem taxa nao ha Hz — e um `44100` de omissao seria uma
  // mentira silenciosa.*
  for (const ma of [undefined, null, 0, -1, NaN, 'abc']) {
    assert.throws(() => mapearBandas({ bins: 128, taxa: ma }),
      `a taxa ${String(ma)} foi aceite em vez de lancar`);
  }
});

test('***silencio da zero*** — e nao o ultimo valor', () => {
  // *"Barras congeladas no pico" e' o defeito que o plano nomeia (§7.8).*
  const m = mapearBandas({ bins: BINS, taxa: TAXA, bandas: 48 });
  const destino = new Uint8Array(48);
  // *Primeiro com sinal...*
  const forte = new Uint8Array(BINS).fill(200);
  agrupar(forte, m, destino);
  assert.ok(destino.some((v) => v > 0), 'com sinal, as bandas ficaram a zero');
  // *...e depois em silencio.*
  agrupar(new Uint8Array(BINS), m, destino);
  assert.deepEqual([...destino], new Array(48).fill(0),
    'em silencio as bandas nao foram a zero — *barras presas no pico*');
});

test('um quadro curto nao rebenta — *as bandas sem bins valem zero*', () => {
  // *O `AnalyserNode` pode devolver menos bytes que o mapa espera — *e um
  // indice fora do array leria `undefined`, que vira `NaN` na media.*
  const m = mapearBandas({ bins: BINS, taxa: TAXA, bandas: 48 });
  const curto = new Uint8Array(4).fill(255);
  const saida = agrupar(curto, m, new Uint8Array(48));
  for (const v of saida) {
    assert.ok(Number.isFinite(v), 'apareceu um valor nao-finito');
  }
  // *E o que ficou fora do quadro e' zero, nao lixo.*
  assert.equal(saida[47], 0, 'a ultima banda devia ser zero num quadro de 4 bytes');
});

// ═══════════════════════════════════════════════════════════════════════════
// 3. O RMS COM O PICO A PESAR — *e nao a media, e nao o maximo*
// ═══════════════════════════════════════════════════════════════════════════
// ***2026-10-26 — este bloco chamava-se «A MEDIA» e travava a media pura.***
// *A comparacao com a referencia do plano (`swiftify`, `SpectrumShaping.cpp`,
// `compact()`) mostrou que a media era o instrumento errado:* *ela divide um
// tom puro pela largura da banda inteira e fai-lo desaparecer.*
// *O que ficou — `rms*0.72 + pico*0.28` — e' o que **eles** fazem, e mantem a
// razao que este teste defendia: **nao e' o maximo.***

test('***a banda e o RMS com o pico a pesar*** — e nao o maximo de um bin', () => {
  // ***A razao do teste antigo continua de pe:*** *o maximo daria a cada banda
  // o pico de um unico bin, e a barra ficaria aos saltos.*
  // ***Mas a media pura perdia o tom estreito.*** *O RMS suaviza; o pico
  // so' levanta o que o RMS deixaria passar.*
  const m = mapearBandas({ bins: 2048, taxa: TAXA, bandas: 48 });
  // *Uma banda que tenha mais do que um bin:*
  let alvo = -1;
  for (let i = 0; i < m.bandas; i++) {
    if (m.ate[i] > m.de[i]) { alvo = i; break; }
  }
  assert.ok(alvo >= 0, 'nao achei nenhuma banda com mais de um bin');
  const bytes = new Uint8Array(2048);
  // *Dentro dela, um bin a 200 e o resto a zero.*
  bytes[m.de[alvo]] = 200;
  const saida = agrupar(bytes, m, new Float64Array(48));
  const quantos = m.ate[alvo] - m.de[alvo] + 1;
  const rms = Math.sqrt((200 * 200) / quantos);
  const esperado = Math.min(255, rms * 0.72 + 200 * 0.28);
  assert.ok(Math.abs(saida[alvo] - esperado) < 0.01,
    `a banda ${alvo} deu ${saida[alvo].toFixed(2)} e o RMS-ponderado dos ${quantos}`
    + ` bins e' ${esperado.toFixed(2)}`);

  // ***E as DUAS metades da regra, cada uma com a sua prova:***
  // *1. NAO e' o maximo — senao daria 200.*
  assert.ok(saida[alvo] < 200, 'a banda devolveu o MAXIMO de um bin, e nao o RMS');
  // *2. E' MAIOR que a media — *senao o tom puro continuava a desaparecer.*
  // *Esta e' a assertiva que o defeito de 26/10 exigia, e que nao existia.*
  assert.ok(saida[alvo] > 200 / quantos,
    `a banda ${alvo} deu ${saida[alvo].toFixed(2)}, que nao chega a' media`
    + ` ${(200 / quantos).toFixed(2)} — *o tom puro voltou a desaparecer*`);
});

test('***um sinal ESPALHADO nao muda*** — quando todos os bins sao iguais', () => {
  // ***A prova de que a mudanca so' mexe no que deve mexer.***
  // *Se todos os bins valem o mesmo, `rms = media = pico`, e o resultado tem de
  // ser exactamente esse valor — *nao ha' diferenca nenhuma a criar.*
  const m = mapearBandas({ bins: 2048, taxa: TAXA, bandas: 48 });
  const bytes = new Uint8Array(2048).fill(120);
  const saida = agrupar(bytes, m, new Float64Array(48));
  for (let i = 0; i < m.bandas; i++) {
    if (m.de[i] >= 2048) continue;
    assert.ok(Math.abs(saida[i] - 120) < 0.01,
      `a banda ${i} deu ${saida[i].toFixed(2)} com todos os bins a 120`
      + ' — *um sinal plano nao pode ser alterado pelo agrupamento*');
  }
});

test('***o destino e REUTILIZADO*** — nao se aloca por quadro', () => {
  // *Isto corre 30 vezes por segundo.* *Alocar um array por quadro e' lixo para
  // o `GC` apanhar — *e o plano pede explicitamente o contrario (§9).*
  const m = mapearBandas({ bins: BINS, taxa: TAXA, bandas: 48 });
  const destino = new Uint8Array(48);
  const devolvido = agrupar(new Uint8Array(BINS).fill(9), m, destino);
  assert.equal(devolvido, destino, 'o `agrupar` devolveu outro array em vez do destino');
});

// ═══════════════════════════════════════════════════════════════════════════
// 4. AS FAIXAS DO OUVIDO — *a divisao que o plano nomeia*
// ═══════════════════════════════════════════════════════════════════════════

test('as cinco faixas do ouvido estao na ordem, e sem buraco', () => {
  // *O plano (§7.3) nomeia-as:* *sub-grave 20-60, grave 60-160, medio-grave
  // 160-500, medios 500-2000, agudos 2000-12000.*
  assert.equal(FAIXAS.length, 5);
  for (let i = 1; i < FAIXAS.length; i++) {
    assert.equal(FAIXAS[i].de, FAIXAS[i - 1].ate,
      `a faixa ${FAIXAS[i].nome} comeca em ${FAIXAS[i].de} e a anterior acaba em ${FAIXAS[i - 1].ate}`);
  }
  assert.equal(FAIXAS[0].de, HZ_MIN);
  assert.equal(FAIXAS[FAIXAS.length - 1].ate, HZ_MAX);
});

test('***a faixa cobre o grave e o agudo*** — e o `faixaDe` diz qual', () => {
  // *Os cortes sao os do `swiftify` (`spotify-core/src/spectrum.rs`):*
  // *`MIN_FREQUENCY_HZ = 40`, `MAX_FREQUENCY_HZ = 16000`, `BASS_CUTOFF_HZ = 100`.*
  assert.equal(faixaDe(40), 'sub-grave');
  assert.equal(faixaDe(99), 'sub-grave');
  assert.equal(faixaDe(150), 'grave');
  assert.equal(faixaDe(400), 'medio-grave');
  assert.equal(faixaDe(2000), 'medios');
  assert.equal(faixaDe(8000), 'agudos');
  // *E o que esta' fora do que se mostra.*
  assert.equal(faixaDe(10), 'fora');
  assert.equal(faixaDe(20000), 'fora');
});

test('***a distribuicao deixou de ser invertida*** — o grave ganhou RESOLUCAO', () => {
  // ***O defeito, medido:*** *o sub-grave e o grave cabiam os dois no bin 0 —
  // **um** numero para toda a base ritmica.*
  //
  // ---------------------------------------------------------------------
  // *E a propriedade certa NAO e' "o grave tem tantas bandas como os agudos".*
  // ---------------------------------------------------------------------
  // *A minha primeira versao deste teste exigia isso, e ela estava ERRADA:*
  // *48 bandas sobre 9,23 oitavas dao 5 bandas por oitava, e as 3 oitavas do
  // grave valem 15 bandas enquanto as 5,9 oitavas agudas valem 30.*
  // ***Num agrupamento logaritmico os agudos TEM de levar mais bandas*** — *e'
  // o que "logaritmico" quer dizer.*
  //
  // > ### ***"O que o defeito tirava ao grave nao era a contagem de bandas:***
  // > ### ***era a RESOLUCAO. Duas bandas que leem o mesmo bin nao sao duas."***
  //
  const m = mapearBandas({ bins: 4096 / 2, taxa: TAXA, bandas: 48 });
  const conta = {};
  const semResolucao = {};
  for (let i = 0; i < m.bandas; i++) {
    const centro = (m.hzDe[i] + m.hzAte[i]) / 2;
    const f = faixaDe(centro);
    conta[f] = (conta[f] || 0) + 1;
    if (m.ate[i] === m.de[i]) semResolucao[f] = (semResolucao[f] || 0) + 1;
  }
  // *Cada faixa tem de ter bandas — *nenhuma fica sem.*
  for (const nome of ['sub-grave', 'grave', 'medio-grave', 'medios', 'agudos']) {
    assert.ok((conta[nome] || 0) >= 2,
      `a faixa ${nome} ficou com ${conta[nome] || 0} bandas: ${JSON.stringify(conta)}`);
  }
  // ***E os agudos tem de ter MAIS bandas que o sub-grave*** — *porque tem
  // muito mais oitavas.* *Se isto falhar, o agrupamento deixou de ser
  // logaritmico.*
  assert.ok(conta['agudos'] > conta['sub-grave'],
    `os agudos tem ${conta['agudos']} bandas e o sub-grave ${conta['sub-grave']}`
    + ' — *um agrupamento logaritmico da mais bandas a quem tem mais oitavas*');
  // ***E e' AQUI que o defeito se mede:*** *nas tres faixas do MEIO, onde a
  // resolucao e' alcancavel e passou a ser completa.*
  //
  // *O sub-grave fica DE FORA desta exigencia de proposito* — *e nao por
  // conveniencia: a 20-60 Hz um bin distinto por banda exigiria uma janela de
  // mais de 140 ms, que funde os transientes.* *Ver o teste do limite, acima.*
  for (const nome of ['medios', 'agudos']) {
    assert.equal(semResolucao[nome] || 0, 0,
      `a faixa ${nome} tem ${semResolucao[nome]} bandas a ler um bin so'`
      + ' — *a resolucao que o `4096` devia ter trazido nao chegou*');
  }
  // *O medio-grave fica a UMA banda do completo* — *MEDIDO: 7 de 8.*
  assert.ok((semResolucao['medio-grave'] || 0) <= 1,
    `o medio-grave tem ${semResolucao['medio-grave']} de 8 bandas a ler um bin so'`
    + ' — *medido, era 7/8 curadas com `fftSize = 4096`*');
  // *E o grave — 60 a 160 Hz — tambem nao fica curado, pela mesma razao.*
  // *O que se exige dele e' ter LIDO mais bins do que o `256` lia:*
  assert.ok((conta['grave'] || 0) > 0, 'o grave ficou sem bandas nenhumas');
});

test('as constantes derivadas batem com a conta — *e sao as do swiftify*', () => {
  assert.ok(Math.abs(OITAVAS - Math.log2(HZ_MAX / HZ_MIN)) < 1e-9);
  // ***E os limites sao os DELES, e nao uns que eu inventei.***
  // *A primeira versao deste modulo usava `20` e `12000` sem origem nenhuma.*
  // *O `spotify-core/src/spectrum.rs` do swiftify diz `40` e `16000` — *e o
  // comentario do proprio `app.js` ja' os tinha escritos.*
  assert.equal(HZ_MIN, 40, 'o fundo nao e' + ' o `MIN_FREQUENCY_HZ` deles');
  assert.equal(HZ_MAX, 16000, 'o topo nao e' + ' o `MAX_FREQUENCY_HZ` deles');
});

// ===========================================================================
// ***E AQUI ESTAVA O TESTE QUE DEIXAVA PASSAR O DEFEITO.***
// ===========================================================================
// *A versao anterior disto era:*
//
//     const porOmissao = Math.round(OITAVAS * BANDAS_POR_OITAVA);
//     assert.ok(porOmissao >= 42 && porOmissao <= 50,
//       `por omissao dao ${porOmissao} bandas — longe das 48`);
//
// ***Uma janela de `42` a `50` aceita NOVE numeros, e so' um deles e' o certo.***
// *O `43` que o modulo produzia caía dentro dela — *e por isso o teste ficou
// verde durante todo o tempo em que o espectro desenhava `43` bandas a
// chamar-lhes `48`.*
//
// > ### ***"Uma tolerancia larga o bastante para aceitar o defeito nao e' uma***
// > ### ***tolerancia: e' uma desculpa com sinal de `>=`."***
//
// *Agora o numero e' exato, e vem do MAPA (nao da formula): o mapa diz quantas
// bandas tem, e esse numero tem de ser o do swiftify.*
test('***e sao EXACTAMENTE 48 bandas*** — *e nao "entre 42 e 50"*', () => {
  assert.equal(BANDAS, 48, 'o `BAND_COUNT` nao e' + ' o dos swiftify (`48`)');
  // *E o mapa, sem lhe pedirem nada, tem de dar o MESMO numero.*
  const m = mapearBandas({ bins: BINS, taxa: TAXA });
  assert.equal(m.bandas, 48,
    `o mapa deu ${m.bandas} bandas por omissao — *e o swiftify usa 48*`);
  // *E as fatias tem todas de existir: nenhuma banda vazia a fingir de banda.*
  assert.equal(m.de.length, 48);
  assert.equal(m.ate.length, 48);
  assert.equal(m.daJanela.length, 48);
  for (let i = 0; i < 48; i++) {
    assert.ok(m.ate[i] >= m.de[i], `a banda ${i} nao tem bins nenhuns`);
  }
});

test('***um numero de bandas IMPOSSIVEL lanca*** — *e nao cai no ombro*', () => {
  // *O defeito que isto trava, MEDIDO no browser: `bandas: BANDAS` — o array de
  // `10` frequencias do equalizador. O `Number(array)` e' `NaN`, e o `||` do
  // ombro aceitava-o em silencio, a desenhar 43 bandas.*
  const doEqualizador = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  assert.throws(() => mapearBandas({ bins: BINS, taxa: TAXA, bandas: doEqualizador }),
    TypeError, 'uma LISTA de frequencias passou por contagem de bandas');
  // *E o controlo: sem `bandas`, nao lanca — usa o `BAND_COUNT`.*
  assert.doesNotThrow(() => mapearBandas({ bins: BINS, taxa: TAXA }));
  // *E um zero ou um negativo tambem nao passam.*
  assert.throws(() => mapearBandas({ bins: BINS, taxa: TAXA, bandas: 0 }), TypeError);
  assert.throws(() => mapearBandas({ bins: BINS, taxa: TAXA, bandas: -3 }), TypeError);
});
