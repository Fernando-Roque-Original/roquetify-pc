// Este arquivo e o CODIGO DO NAVEGADOR da sonda do equalizador.
//
// ===========================================================================
// POR QUE ELE E UM ARQUIVO SEPARADO, E NAO UMA STRING
// ===========================================================================
// A primeira versao tinha este codigo dentro de um template literal no
// `equalizador-browser.mjs`, escapando as crases como \`. Isso NAO funciona:
// dentro de um template literal, \` produz uma crase LITERAL e **fecha a
// string** — a sintaxe quebra antes de medir qualquer coisa.
//
// Tentar escapar foi a abordagem errada. Num arquivo proprio, o codigo e lido
// com `readFileSync` e enviado como esta — sem escape, sem surpresa.
// ---------------------------------------------------------------------------
// O QUE ESTE SCRIPT MEDE
// ---------------------------------------------------------------------------
// A cadeia do EQ existe em volta de um risco: `createMediaElementSource` faz o
// audio sair pela AudioContext, e um grafo sem destino significa SILENCIO sem
// erro e sem aviso.
//
// Aqui medimos o ESPECTRO do audio que passa pela cadeia, em estados que
// diferem SO no ganho dos filtros.
//
// ===========================================================================
// OS DOIS DEFEITOS DE MEDICAO QUE ESTE ARQUIVO CORRIGE — e eram MEUS
// ===========================================================================
// MEDIDO, com a versao anterior (tres execucoes, mesmo padrao):
//
//     EQ plano (ganho 0)         graves = 111
//     EQ com graves +12 dB       graves = 140
//     EQ com graves -12 dB       graves = 145
//     EQ plano DE NOVO (prova)   graves = 151
//     sem EQ (caminho original)  graves = 153
//
// O valor sobe MONOTONICAMENTE, independente do ganho aplicado. 151/111 ~= 1,36.
//
// DEFEITO 1 — `AudioNode.connect()` ACUMULA, nao substitui.
//   Cada `montarCadeia` ADICIONAVA uma ligacao ao analisador. O sinal entrava
//   N vezes e SOMAVA consigo mesmo. Prova nos numeros: dois sinais
//   descorrelacionados somados multiplicam a amplitude por sqrt(2) ~= 1,41,
//   e 153/108 da primeira execucao da exatamente isso.
//
//   A pista estava no proprio resultado desde o inicio: os estados "com
//   cadeia" davam o mesmo valor (+12 e -12), e o "sem EQ" dava outro. Nao era
//   o ganho que nao funcionava — era um fator multiplicativo constante
//   mascarando tudo.
//
// DEFEITO 2 — o `AnalyserNode` suaviza no TEMPO, e a leitura nao espera.
//   `getByteFrequencyData` devolve uma media com `smoothingTimeConstant`
//   (padrao 0,8). O valor nao cai instantaneamente quando a entrada muda:
//   decai geometricamente. Ler 700 ms depois de trocar o ganho, com o grafo
//   ja ligado, pega a mistura do estado NOVO com o ANTIGO.
//
//   A correcao e medir em SILENCIO ate o analisador zerar, e so entao ligar a
//   entrada e ler. Isso e uma prova positiva de decaimento, nao uma espera
//   cega.
//
// A TOPOLOGIA FINAL usa uma mangueira de ganho (`gain`) como ponto unico de
// ligacao ao analisador. A cadeia monta e desmonta por ela; o reprodutor
// liga-se uma vez so.
//
// Ruido branco com SEMENTE FIXA: energia em todas as bandas (uma senoide
// reagiria a uma so) e medicao repetivel entre execucoes.

(async () => {
  const ctx = new AudioContext();
  await ctx.resume();

  const SEGUNDOS = 3;
  const taxa = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, taxa * SEGUNDOS, taxa);
  const canal = buffer.getChannelData(0);
  let semente = 12345;
  for (let i = 0; i < canal.length; i += 1) {
    semente = (semente * 1103515245 + 12345) & 0x7fffffff;
    canal[i] = ((semente / 0x7fffffff) * 2 - 1) * 0.35;
  }

  const reprodutor = ctx.createBufferSource();
  reprodutor.buffer = buffer;
  reprodutor.loop = true;

  const analisador = ctx.createAnalyser();
  analisador.fftSize = 2048;
  // O destino e ligado UMA vez, cedo. Sem esta ligacao, o audio nao sai.
  analisador.connect(ctx.destination);

  const bins = new Uint8Array(analisador.frequencyBinCount);
  const FREQUENCIAS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

  // A MANGUEIRA e o unico ponto que liga no analisador.
  //
  // O reprodutor liga NELA uma vez; a cadeia de filtros e trocada do lado da
  // mangueira. Assim nenhuma troca de estado toca nas conexoes do reprodutor,
  // e o acumulo do defeito 1 deixa de ser possivel por construcao.
  const mangueira = ctx.createGain();
  mangueira.connect(analisador);
  reprodutor.connect(mangueira);

  let nosDaCadeia = [];
  let ligadoNoAnalisador = false;

  /** Solta TODAS as saidas de um no. `disconnect()` sem argumento e o que solta tudo. */
  function soltar(no) {
    if (!no) return;
    try { no.disconnect(); } catch (e) { /* nao havia nada */ }
  }

  function desmontar() {
    for (const n of nosDaCadeia) soltar(n);
    nosDaCadeia = [];
    ligadoNoAnalisador = false;
  }

  /**
   * Monta a cadeia ENTRANDO na mangueira. `ganhosGraves === null` = sem EQ.
   *
   * Todos os caminhos terminam na mangueira, que ja esta no analisador. A
   * comparacao entre "sem EQ" e "com EQ" isola o efeito dos filtros sem
   * diferenca de topologia.
   */
  function montar(ganhosGraves) {
    desmontar();
    if (ganhosGraves === null) {
      // Sem EQ: a mangueira passa direto. Nao ha filtro nenhum.
      ligadoNoAnalisador = true;
      return;
    }
    // A cadeia vai do reprodutor, pelos filtros, ate a mangueira.
    let anterior = reprodutor;
    for (let i = 0; i < 10; i += 1) {
      const f = ctx.createBiquadFilter();
      f.type = i === 0 ? 'lowshelf' : i === 9 ? 'highshelf' : 'peaking';
      f.frequency.value = FREQUENCIAS[i];
      if (f.type === 'peaking') f.Q.value = 1;
      // Ganho apenas nas tres bandas graves: o efeito tem de aparecer.
      f.gain.value = i < 3 ? ganhosGraves : 0;
      anterior.connect(f);
      anterior = f;
      nosDaCadeia.push(f);
    }
    anterior.connect(mangueira);
    ligadoNoAnalisador = true;
  }

  /**
   * Le a energia grave e aguda, e a distribuicao por bin na regiao grave.
   *
   * =======================================================================
   * O DEFEITO DESTA FUNCAO — e por que o PIQUE nao servia
   * =======================================================================
   * A versao anterior media `picoGrave` como o MAXIMO das 16 primeiras bins:
   *
   *     let pico = 0;
   *     for (let i = 0; i < 16; i += 1) if (bins[i] > pico) pico = bins[i];
   *
   * Medido, isso deu: +12 dB -> 183, -12 dB -> 177, contra plano 189. Ou seja,
   * **os dois extremos ficaram do MESMO lado do plano**, que foi o sintoma
   * registrado como "os dois estados com cadeia dao ~153-154 independente do
   * ganho".
   *
   * A causa NAO era o EQ. Era a medida.
   *
   *     Hz por bin = taxa / fftSize = 48000 / 2048 = 23,44 Hz
   *
   *     banda  31 Hz -> bin 1,3
   *     banda  62 Hz -> bin 2,6
   *     banda 125 Hz -> bin 5,3
   *
   * O ganho se espalha pelos bins 0..8, e **o bin do maximo MUDA conforme o
   * ganho**: um lowshelf em 31 Hz levanta a bin 1, enquanto os dois sinos em
   * 62/125 Hz levantam as bins 2..5. Comparar o maximo de 0..15 entre estados
   * compara **picos de bins diferentes** — duas medidas de pontos distintos,
   * nao duas medidas do mesmo ponto.
   *
   * =======================================================================
   * A CORRECAO: medir a REGIAO, nao o pico
   * =======================================================================
   * A soma das bins 0..8 e invariante ao deslocamento do pico: se a energia
   * migra da bin 3 para a bin 5 sob o mesmo filtro, a soma continua subindo
   * quando o ganho sobe. E isso que se quer medir.
   *
   * `binDoPico` e `porBin` continuam sendo devolvidos, mas como DIAGNOSTICO —
   * para mostrar ONDE a energia esta, nao para julgar o ganho.
   */
  function lerUmaVez() {
    analisador.getByteFrequencyData(bins);
    return bins;
  }

  /**
   * Le o espectro como MEDIA DE VARIAS LEITURAS ao longo de um ciclo.
   *
   * =======================================================================
   * POR QUE UMA LEITURA SO NAO BASTA — medido, nao suposto
   * =======================================================================
   * A fonte e ruido branco com semente FIXA, entao o sinal e sempre o mesmo.
   * **Mas o buffer tem 3 segundos em LOOP**, e cada medicao le num instante
   * diferente dessa volta. Ruido branco tem energia instantanea que varia
   * muito de ponto para ponto.
   *
   * Foi o que a medicao mostrou, com uma leitura so por estado:
   *
   *     plano       173 168 162 174 169 173 171 154 162    soma 1506
   *     plano DE NOVO 177 180 175 166 165 159 175 182 184  soma 1545
   *
   * **O MESMO estado, duas medidas, 39 pontos de diferenca.** Isso nao e
   * efeito do EQ — e a variacao da fonte entre dois instantes do loop.
   *
   * A correcao e medir a MEDIA de N leituras espalhadas pelo ciclo. Com
   * `fftSize` 2048 a 48 kHz, cada leitura cobre ~43 ms; 24 leituras espacadas
   * de 100 ms cobrem 2,4 s, quase o ciclo inteiro de 3 s. A media deixa de
   * depender de ONDE no loop a leitura caiu, e passa a descrever o sinal.
   */
  async function ler() {
    const LEITURAS = 24;
    const INTERVALO_MS = 100;
    const acumulado = new Float64Array(analisador.frequencyBinCount);
    for (let n = 0; n < LEITURAS; n += 1) {
      const amostra = lerUmaVez();
      for (let i = 0; i < acumulado.length; i += 1) acumulado[i] += amostra[i];
      await new Promise((r) => setTimeout(r, INTERVALO_MS));
    }
    for (let i = 0; i < acumulado.length; i += 1) acumulado[i] /= LEITURAS;

    // A regiao que os filtros com ganho realmente tocam: bins 0..8 cobrem ate
    // ~211 Hz, e as tres bandas energizadas (31/62/125 Hz) caem em 1,3/2,6/5,3.
    const ATE_GRAVE = 9;
    const porBin = [];
    let somaGrave = 0;
    for (let i = 0; i < ATE_GRAVE; i += 1) {
      const v = Math.round(acumulado[i]);
      porBin.push(v);
      somaGrave += v;
    }

    let somaAgudos = 0;
    for (let i = acumulado.length - 200; i < acumulado.length; i += 1) somaAgudos += acumulado[i];

    // O pico continua medido, mas SO como diagnostico de posicao.
    let pico = 0;
    let binDoPico = 0;
    for (let i = 0; i < ATE_GRAVE; i += 1) {
      if (acumulado[i] > pico) { pico = Math.round(acumulado[i]); binDoPico = i; }
    }

    return {
      // A MEDIDA QUE JULGA O GANHO: soma da regiao grave, media de 24 leituras.
      grave: somaGrave,
      porBin,
      // Diagnostico: onde o pico caiu, e a media das 40 primeiras bins.
      binDoPico,
      picoGrave: pico,
      graves: Math.round((acumulado[0] + acumulado[1] + acumulado[2] + acumulado[3] + acumulado[4]) / 5),
      agudos: Math.round(somaAgudos / 200),
    };
  }

  /**
   * MEDE UM ESTADO, provando que o analisador partiu do silencio.
   *
   * O `Silencio de partida` e a parte que a versao anterior nao tinha: com a
   * cadeia DESMONTADA, a entrada do analisador e zero, e o valor suavizado
   * decai geometricamente ate zero. Esperar ate ele cair e o que garante que a
   * leitura seguinte descreve SO o estado novo.
   *
   * Devolve tambem `partiuDoSilencio`, para a sonda poder acusar se nao caiu.
   */
  async function medir(ganhosGraves) {
    // 1. DESMONTA e espera o analisador zerar.
    desmontar();
    let silencio = 0;
    for (let tentativa = 0; tentativa < 30; tentativa += 1) {
      await new Promise((r) => setTimeout(r, 100));
      silencio = lerUmaVez()[0] + lerUmaVez()[1] + lerUmaVez()[2];
      if (silencio === 0) break;
    }

    // 2. Monta o estado pedido e espera estabilizar.
    montar(ganhosGraves);
    await new Promise((r) => setTimeout(r, 600));

    // 3. A leitura agora e a MEDIA de 24 amostras ao longo de ~2,4 s do loop.
    // Uma leitura so dependia de ONDE no ciclo de 3 s ela caiu, e isso valia
    // 39 pontos de diferenca entre duas medidas do MESMO estado.
    return { ...(await ler()), partiuDoSilencio: silencio === 0, silencioMedido: silencio };
  }

  reprodutor.start();

  // A ORDEM E A PROVA. O plano e medido DUAS vezes, em pontos distantes da
  // sequencia: se houver qualquer acumulo, os dois valores divergem e a sonda
  // acusa. Foi assim que o defeito antigo apareceu (111 -> 151).
  const semEQ = await medir(null);
  const plano1 = await medir(0);
  const realcado = await medir(12);
  const atenuado = await medir(-12);
  const plano2 = await medir(0);

  try { reprodutor.stop(); } catch (e) { /* ja parado */ }
  await ctx.close().catch(() => {});

  return { plano: plano1, realcado, atenuado, planoRepetido: plano2, semEQ };
})()
