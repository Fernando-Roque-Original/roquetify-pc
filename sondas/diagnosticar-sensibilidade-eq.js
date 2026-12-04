// Codigo do navegador: a resposta do EQ BIN A BIN, nao na media.
//
// A media de 40 bins (~31 a 860 Hz) pode diluir o efeito de um shelf em 31 Hz:
// 31 Hz ocupa uma fracao minima daquela banda. Aqui lemos cada bin e achamos
// o pico — se o filtro funciona, o ganho tem de estar em ALGUM lugar.
(async () => {
  const ctx = new AudioContext();
  await ctx.resume();

  const taxa = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, taxa * 3, taxa);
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
  const FREQUENCIAS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

  const mangueira = ctx.createGain();
  mangueira.connect(analisador);
  reprodutor.connect(mangueira);

  let nos = [];
  function soltar(no) { if (no) { try { no.disconnect(); } catch (e) { /* ok */ } } }
  function desmontar() { for (const n of nos) soltar(n); nos = []; }

  function montar(g) {
    desmontar();
    if (g === null) return;
    let anterior = reprodutor;
    for (let i = 0; i < 10; i += 1) {
      const f = ctx.createBiquadFilter();
      f.type = i === 0 ? 'lowshelf' : i === 9 ? 'highshelf' : 'peaking';
      f.frequency.value = FREQUENCIAS[i];
      if (f.type === 'peaking') f.Q.value = 1;
      f.gain.value = i < 3 ? g : 0;
      anterior.connect(f);
      anterior = f;
      nos.push(f);
    }
    anterior.connect(mangueira);
  }

  function lerTudo() {
    analisador.getByteFrequencyData(bins);
    return Array.from(bins.slice(0, 64));
  }

  reprodutor.start();

  async function medir(g) {
    desmontar();
    for (let t = 0; t < 30; t += 1) {
      await new Promise((r) => setTimeout(r, 100));
      analisador.getByteFrequencyData(bins);
      let soma = 0;
      for (let i = 0; i < 64; i += 1) soma += bins[i];
      if (soma === 0) break;
    }
    montar(g);
    await new Promise((r) => setTimeout(r, 600));
    return lerTudo();
  }

  const plano = await medir(0);
  const realcado = await medir(12);
  const atenuado = await medir(-12);

  try { reprodutor.stop(); } catch (e) { /* ok */ }

  // A configuracao do analisador: quanto vale 1 nivel de byte em dB.
  const min = analisador.minDecibels;
  const max = analisador.maxDecibels;
  const faixa = max - min;

  // Quais bins mostrar: as de baixa frequencia (onde o shelf age) e algumas
  // do meio, para contraste.
  const BINS = [0, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 63];
  const porBin = BINS.map((b) => {
    const hz = Math.round((b * taxa) / analisador.fftSize);
    return {
      bin: b, hz,
      plano: plano[b], realcado: realcado[b], atenuado: atenuado[b],
      difRealcado: realcado[b] - plano[b],
      difAtenuado: atenuado[b] - plano[b],
    };
  });

  // O PICO: a bin onde o +12 dB mais subiu.
  let pico = { bin: 0, dif: -999, plano: 0, realcado: 0, hz: 0 };
  for (let b = 0; b < 64; b += 1) {
    const dif = realcado[b] - plano[b];
    if (dif > pico.dif) {
      pico = { bin: b, dif, plano: plano[b], realcado: realcado[b], hz: Math.round((b * taxa) / analisador.fftSize) };
    }
  }

  await ctx.close().catch(() => {});

  return {
    porBin,
    pico,
    config: {
      min, max,
      dBfsPorNivel: Math.round((faixa / 255) * 100) / 100,
    },
  };
})()
