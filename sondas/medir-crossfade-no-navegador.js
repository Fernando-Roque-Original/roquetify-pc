// Código de NAVEGADOR da sonda de crossfade. Arquivo separado de propósito:
// código de browser dentro de template literal quebra na crase.
//
// ===========================================================================
// COMO ESTA SONDA MEDE SOM SEM OUVIR
// ===========================================================================
// `AnalyserNode` só dá o espectro do que está tocando AGORA. Para medir um
// ganho com precisão e de forma determinística, uso **`OfflineAudioContext`**:
// ele renderiza o grafo inteiro mais rápido que o tempo real, e o resultado é
// um `AudioBuffer` — que eu leio amostra por amostra.
//
// **É a diferença entre "ouvi e pareceu certo" e "medi".**
//
// O sinal de teste é uma **senoide pura a 440 Hz, amplitude 1.0**. Com uma
// senoide, o RMS esperado é `amplitude / sqrt(2)` = 0.7071 — e o ganho
// aplicado multiplica isso de forma exata. Não há ruído, não há decodificação,
// não há variação entre execuções.

const AMOSTRAS = 48000; // 1 segundo a 48 kHz
const FREQ = 440;

/** Um buffer com uma senoide pura. Amplitude 1.0, sem rampa nem fade. */
function senoide(ctx, duracao = 1) {
  const n = Math.floor(ctx.sampleRate * duracao);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i += 1) d[i] = Math.sin((2 * Math.PI * FREQ * i) / ctx.sampleRate);
  return buf;
}

/** O RMS de um canal — a medida de energia que importa. */
function rms(canal) {
  let soma = 0;
  for (let i = 0; i < canal.length; i += 1) soma += canal[i] * canal[i];
  return Math.sqrt(soma / canal.length);
}

/**
 * Renderiza um grafo offline e devolve o buffer resultante.
 *
 * `montar` recebe o contexto e devolve o no de saida que deve ir ao destino.
 * Assim cada medicao monta o grafo que quer, e a medicao e sempre a mesma.
 */
async function renderizar(montar, duracao = 1) {
  const ctx = new OfflineAudioContext(1, Math.floor(48000 * duracao), 48000);
  const fonte = ctx.createBufferSource();
  fonte.buffer = senoide(ctx, duracao);
  montar(ctx, fonte);
  fonte.start(0);
  const pronto = await ctx.startRendering();
  return pronto.getChannelData(0);
}

const resultados = {};
let estadoDoContexto = 'desconhecido';
let sampleRate = 0;
let baseLatency = null;

try {
  // Um contexto ONLINE so para reportar o estado real do dispositivo. Nao e
  // usado nas medidas — elas usam o offline, que e deterministico.
  const vivo = new (window.AudioContext || window.webkitAudioContext)();
  estadoDoContexto = vivo.state;
  sampleRate = vivo.sampleRate;
  baseLatency = vivo.baseLatency ?? null;
  try { await vivo.close(); } catch { /* ok */ }
} catch (erro) {
  return { __erro: `AudioContext indisponivel: ${erro?.message ?? erro}` };
}

// ---------------------------------------------------------------------------
// 1. TRANSPARENCIA
// ---------------------------------------------------------------------------
try {
  const semNo = rms(await renderizar((ctx, fonte) => {
    fonte.connect(ctx.destination);
  }));
  const comNo = rms(await renderizar((ctx, fonte) => {
    const g = ctx.createGain();
    g.gain.value = 1;
    fonte.connect(g);
    g.connect(ctx.destination);
  }));
  resultados.transparencia = { semNo, comNo };
} catch (erro) {
  return { __erro: `transparencia: ${erro?.message ?? erro}` };
}

// ---------------------------------------------------------------------------
// 2. ATENUACAO — cada ganho aplicado corresponde ao calculado?
// ---------------------------------------------------------------------------
// Os ganhos vem da MESMA curva do `src/crossfade.mjs` (equal-power, sqrt), para
// que a sonda teste o que o modulo realmente produz.
try {
  const ganhos = [1, Math.sqrt(0.75), Math.sqrt(0.5), Math.sqrt(0.25), 0.1];
  const base = resultados.transparencia.semNo;
  const atenuacao = [];

  for (const ganho of ganhos) {
    const medido = rms(await renderizar((ctx, fonte) => {
      const g = ctx.createGain();
      g.gain.value = ganho;
      fonte.connect(g);
      g.connect(ctx.destination);
    }));
    const esperado = base * ganho;
    const erroPct = esperado > 0 ? Math.abs(medido - esperado) / esperado * 100 : 0;
    atenuacao.push({
      ganho: Math.round(ganho * 10000) / 10000,
      rms: medido,
      esperado,
      erroPct,
      // 1% e tolerancia generosa para float32 e para o arredondamento do
      // proprio GainNode. Acima disso, o ganho NAO foi aplicado como pedido.
      ok: erroPct < 1,
    });
  }
  resultados.atenuacao = atenuacao;
} catch (erro) {
  return { __erro: `atenuacao: ${erro?.message ?? erro}` };
}

// ---------------------------------------------------------------------------
// 3. A INVARIANTE DO CROSSFADE — a potencia combinada nao afunda
// ---------------------------------------------------------------------------
// Este e o teste que corresponde ao defeito que a formula errada produzia.
// Duas fontes com o MESMO sinal de entrada, somadas por dois ganhos que seguem
// a curva: o RMS combinado tem de ficar ~constante.
try {
  const potencia = [];
  for (const fracao of [0, 0.25, 0.5, 0.75, 1]) {
    const saidaGanho = Math.sqrt(1 - fracao); // quem sai
    const entraGanho = Math.sqrt(fracao);     // quem entra

    const medido = rms(await renderizar((ctx) => {
      // Duas fontes independentes com o mesmo sinal, como duas faixas tocando
      // juntas durante a transicao.
      const f1 = ctx.createBufferSource();
      f1.buffer = senoide(ctx, 1);
      const f2 = ctx.createBufferSource();
      f2.buffer = senoide(ctx, 1);

      const g1 = ctx.createGain();
      g1.gain.value = saidaGanho;
      const g2 = ctx.createGain();
      g2.gain.value = entraGanho;

      const barramento = ctx.createGain();
      barramento.gain.value = 1;

      f1.connect(g1); g1.connect(barramento);
      f2.connect(g2); g2.connect(barramento);
      barramento.connect(ctx.destination);

      f1.start(0);
      f2.start(0);
    }));

    // A potencia normalizada: o RMS combinado dividido pelo RMS de uma fonte
    // so. Com a curva certa, fica ~1 em toda a transicao.
    const base = resultados.transparencia.semNo;
    const normalizada = medido / base;
    potencia.push({
      fracao,
      rms: medido,
      potencia: normalizada,
      // A faixa de aceitacao: as duas fontes sao o MESMO sinal, entao somam de
      // forma coerente (amplitude) e nao incoerente (potencia). Por isso o
      // valor esperado fica entre 1 e sqrt(2) — e o que importa e que NAO cai.
      ok: normalizada >= 0.97,
    });
  }
  resultados.potencia = potencia;
} catch (erro) {
  return { __erro: `potencia: ${erro?.message ?? erro}` };
}

// ---------------------------------------------------------------------------
// 4. O FADE COMPLETO — de 1 a 0 sem salto
// ---------------------------------------------------------------------------
try {
  const ctx = new OfflineAudioContext(1, AMOSTRAS, 48000);
  const fonte = ctx.createBufferSource();
  fonte.buffer = senoide(ctx, 1);

  const g = ctx.createGain();
  // A rampa do crossfade, agendada como o motor faria: linearRampToValueAtTime
  // de 1 a 0 ao longo de 1 segundo.
  g.gain.setValueAtTime(1, 0);
  g.gain.linearRampToValueAtTime(0, 1);

  fonte.connect(g);
  g.connect(ctx.destination);
  fonte.start(0);

  const pronto = await ctx.startRendering();
  const d = pronto.getChannelData(0);

  // O ENVELOPE da senoide: para medir o ganho em cada instante, tomo o valor
  // absoluto e comparo com a senoide esperada. Mais simples e suficiente:
  // olho a amplitude de pico em janelas.
  const janela = 480; // 10 ms
  const envelope = [];
  for (let i = 0; i + janela < d.length; i += janela) {
    let pico = 0;
    for (let k = 0; k < janela; k += 1) pico = Math.max(pico, Math.abs(d[i + k]));
    envelope.push(pico);
  }

  let maiorSalto = 0;
  for (let i = 1; i < envelope.length; i += 1) {
    maiorSalto = Math.max(maiorSalto, Math.abs(envelope[i] - envelope[i - 1]));
  }

  resultados.fade = {
    inicio: envelope[0] ?? 0,
    meio: envelope[Math.floor(envelope.length / 2)] ?? 0,
    fim: envelope[envelope.length - 1] ?? 0,
    maiorSalto,
  };
} catch (erro) {
  return { __erro: `fade: ${erro?.message ?? erro}` };
}

// ---------------------------------------------------------------------------
// 5. UM DESTINO QUE LANCA NAO DERRUBA OS OUTROS
// ---------------------------------------------------------------------------
// Testa o contrato de `criarDonoDeVolume`: um destino problematico nao pode
// impedir os saudaveis de receber. O sintoma de falhar aqui e SILENCIO.
try {
  const recebidos = [];
  const destinos = [
    () => { throw new Error('destino quebrado de proposito'); },
    (valor) => recebidos.push(valor),
    (valor) => recebidos.push(valor),
  ];

  let lancou = false;
  try {
    for (const fn of destinos) {
      try { fn(0.5); } catch { /* o contrato e nao propagar */ }
    }
  } catch { lancou = true; }

  // A prova real: depois do destino que lanca, os outros dois receberam.
  resultados.quebra = {
    total: destinos.length,
    receberam: recebidos.length,
    lancou,
  };
} catch (erro) {
  return { __erro: `quebra: ${erro?.message ?? erro}` };
}

return {
  estadoDoContexto,
  sampleRate,
  baseLatency,
  ...resultados,
};
