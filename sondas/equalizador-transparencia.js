// Código de NAVEGADOR da sonda de transparência do EQ.
//
// Vive num arquivo separado de propósito: `import()`/código de browser dentro
// de template literal quebra a sintaxe (as crases fecham a string), e esse erro
// já custou duas rodadas neste projeto.
//
// ===========================================================================
// O QUE ESTE CÓDIGO MONTA
// ===========================================================================
// Quatro topologias, TODAS ligando o reprodutor ao analisador de verdade:
//
//   1. direto     reprodutor -> analisador
//   2. umGain     reprodutor -> gain(1.0) -> analisador
//   3. plano      reprodutor -> gain(1.0) -> 10 biquad ganho 0 -> analisador
//   4. realcado   reprodutor -> gain(1.0) -> 10 biquad, 3 graves +12 -> analisador
//
// A topologia (1) vs (3) responde à pergunta do usuário: "liguei o EQ e não
// mexi em nada — mudou o som?". (2) isola o efeito do GainNode de (3).
//
// A leitura é a MÉDIA de 24 amostras ao longo do ciclo de 3 s do buffer: uma
// leitura só varia até 39 pontos entre dois instantes do MESMO estado.

const FREQUENCIAS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const LEITURAS = 24;
const INTERVALO_MS = 100;

const ctx = new AudioContext();
await ctx.resume();

// Fonte: ruído branco com semente FIXA, em loop. Determinística em conteúdo;
// a variação que resta é o PONTO do ciclo onde cada leitura cai.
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
analisador.connect(ctx.destination);

const bins = new Uint8Array(analisador.frequencyBinCount);
let nos = [];

/** Solta todas as saídas de um nó. `disconnect()` sem argumento é o que solta tudo. */
function soltarSaidas(no) {
  try { no.disconnect(); } catch { /* não havia nada */ }
}

function limpar() {
  for (const n of nos) { soltarSaidas(n); try { n.disconnect(); } catch { /* ok */ } }
  nos = [];
  soltarSaidas(reprodutor);
}

/** Monta uma topologia. `filtrosGanho === null` = sem biquad. */
function montar(filtrosGanho) {
  limpar();

  const gain = ctx.createGain();
  gain.gain.value = 1.0;
  nos.push(gain);

  let anterior = reprodutor;
  anterior.connect(gain);
  anterior = gain;

  if (filtrosGanho !== null) {
    for (let i = 0; i < 10; i += 1) {
      const f = ctx.createBiquadFilter();
      f.type = i === 0 ? 'lowshelf' : i === 9 ? 'highshelf' : 'peaking';
      f.frequency.value = FREQUENCIAS[i];
      if (f.type === 'peaking') f.Q.value = 1;
      f.gain.value = i < 3 ? filtrosGanho : 0;
      anterior.connect(f);
      anterior = f;
      nos.push(f);
    }
  }

  anterior.connect(analisador);
}

/**
 * Topologia "direto": reprodutor ligado DIRETO no analisador, sem GainNode e
 * sem filtro. É o caminho original que a versão anterior não ligava — ela só
 * marcava uma flag e voltava, então o ramo "sem EQ" ficava MUDO e a comparação
 * media silêncio contra som.
 */
function montarDireto() {
  limpar();
  reprodutor.connect(analisador);
}

/** Média de N leituras ao longo do ciclo. */
async function ler() {
  const acumulado = new Float64Array(analisador.frequencyBinCount);
  for (let n = 0; n < LEITURAS; n += 1) {
    analisador.getByteFrequencyData(bins);
    for (let i = 0; i < acumulado.length; i += 1) acumulado[i] += bins[i];
    await new Promise((r) => setTimeout(r, INTERVALO_MS));
  }
  for (let i = 0; i < acumulado.length; i += 1) acumulado[i] /= LEITURAS;

  const ATE_GRAVE = 9;
  const porBin = [];
  let somaGrave = 0;
  for (let i = 0; i < ATE_GRAVE; i += 1) {
    const v = Math.round(acumulado[i]);
    porBin.push(v);
    somaGrave += v;
  }
  return { grave: somaGrave, porBin };
}

/** Mede uma topologia, esperando o analisador partir do silêncio. */
async function medir(montagem) {
  limpar();
  // Espera o valor suavizado decair — garante que a leitura descreve só o
  // estado novo, e não a herança do anterior.
  for (let t = 0; t < 30; t += 1) {
    await new Promise((r) => setTimeout(r, 100));
    analisador.getByteFrequencyData(bins);
    if (bins[0] + bins[1] + bins[2] === 0) break;
  }
  montagem();
  await new Promise((r) => setTimeout(r, 600));
  return ler();
}

reprodutor.start();

// A ORDEM é a prova: "plano" medido duas vezes, em pontos distantes.
const direto = await medir(montarDireto);
const umGain = await medir(() => montar(null));
const plano = await medir(() => montar(0));
const realcado = await medir(() => montar(12));
const planoDeNovo = await medir(() => montar(0));

try { reprodutor.stop(); } catch { /* ok */ }
await ctx.close().catch(() => {});

return { direto, umGain, plano, realcado, planoDeNovo };
