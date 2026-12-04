#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/porque-as-bandas-estao-a-zero.mjs
 *
 * ===========================================================================
 * O DEFEITO, e ele e' maior do que o `curva|barras`
 * ===========================================================================
 * `o-curva-barras-le-o-audio.mjs` mediu as bandas do no' do visualizador:
 *
 *     n   bandas   max   nz   soma
 *     0..9  bandas   0    0      0      <- ** ZERO em todas as 10 amostras **
 *
 * ***O `AnalyserNode` nao recebe sinal.*** *E logo nem o `curva|barras` nem
 * nenhum outro estilo tem ESPECTRO — *o que muda nas outras 14 e' a `fase` e
 * a `batida`, nao o audio.*
 *
 * ===========================================================================
 * AS TRES RAZOES POSSIVEIS
 * ===========================================================================
 *   1. o `<audio>` nao esta' a tocar  (*`paused = true`*)
 *   2. o `AudioContext` esta' `suspended` (*o Chrome exige um gesto*)
 *   3. o `<audio>` nao esta' LIGADO ao `AnalyserNode` — *a `MediaElementSource`
 *      existe mas o grafo nao chega ao analisador*
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * *Cada uma das tres, com o numero a' vista:*
 *
 *     audio.paused · audio.currentTime · audio.volume · audio.muted
 *     ctx.state do AudioContext
 *     o `analisador` tem `fftSize` e `frequencyBinCount`?
 *     o `bytes` tem algum valor nao-zero?
 *     e um `getFloatFrequencyData` chamado A MAO — *para separar «o laco nao
 *     corre» de «o analisador devolve zero».*
 */
const EXPR = `(async () => {
  const r = { passos: [], valores: {} };
  const dizer = (m) => r.passos.push(m);

  const R = globalThis.Roquetify || {};
  const fn = R.__noDoVisualizador;
  if (typeof fn !== 'function') { r.erro = 'sem __noDoVisualizador'; return r; }
  const no = fn();
  if (!no) { r.erro = 'no vazio'; return r; }

  // =====================================================================
  // (1) O <audio>
  // =====================================================================
  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  if (audio) {
    dizer('audio.paused ......... ' + audio.paused);
    dizer('audio.currentTime .... ' + audio.currentTime.toFixed(2));
    dizer('audio.readyState ..... ' + audio.readyState);
    dizer('audio.muted .......... ' + audio.muted);
    dizer('audio.volume ......... ' + audio.volume);
    dizer('audio.src ............ ' + String(audio.src).slice(0, 40));
    r.valores.audio = {
      paused: audio.paused, t: audio.currentTime, readyState: audio.readyState,
      muted: audio.muted, volume: audio.volume,
    };
  } else {
    dizer('audio ............... NAO ENCONTRADO');
  }

  // =====================================================================
  // (2) O AudioContext
  // =====================================================================
  const analisador = no.analisador;
  let ctxAudio = null;
  if (analisador && analisador.context) ctxAudio = analisador.context;
  dizer('AudioContext ........ ' + (ctxAudio ? ctxAudio.state : 'nao encontrado'));
  r.valores.ctxState = ctxAudio ? ctxAudio.state : null;

  if (ctxAudio && ctxAudio.state !== 'running') {
    try { await ctxAudio.resume(); dizer('resume() -> ' + ctxAudio.state); }
    catch (e) { dizer('resume falhou: ' + (e && e.name)); }
  }

  // =====================================================================
  // (3) O ANALISADOR — chamado A MAO
  // =====================================================================
  if (!analisador) { dizer('analisador .......... AUSENTE'); return r; }
  dizer('analisador.fftSize ... ' + analisador.fftSize);
  dizer('frequencyBinCount .... ' + analisador.frequencyBinCount);
  r.valores.fftSize = analisador.fftSize;
  r.valores.binCount = analisador.frequencyBinCount;

  // *Ler com o metodo do PROPRIO analisador — separa «o laco nao corre» de
  // «o analisador devolve zero».*
  const buf = new Uint8Array(analisador.frequencyBinCount);
  analisador.getByteFrequencyData(buf);
  let max = 0, nz = 0, soma = 0;
  for (const x of buf) { if (x > max) max = x; if (x > 0) nz++; soma += x; }
  dizer('getByteFrequencyData . max=' + max + ' nz=' + nz + ' soma=' + soma);
  r.valores.leituraDireta = { max, nz, soma };

  // *E o buffer do no', por comparacao.*
  if (no.bytes && no.bytes.length) {
    let mb = 0, nb = 0;
    for (const x of no.bytes) { if (x > mb) mb = x; if (x > 0) nb++; }
    dizer('no.bytes ............. max=' + mb + ' nz=' + nb + ' de ' + no.bytes.length);
    r.valores.noBytes = { max: mb, nz: nb, len: no.bytes.length };
  }

  // =====================================================================
  // (4) A LIGACAO — o audio chega ao analisador?
  // =====================================================================
  // *Se o AudioContext estiver running e o audio a tocar, e o analisador
  // continuar a zero, o problema esta' no GRAFO: a MediaElementSource nao
  // esta' ligada ao analisador, ou esta' ligada a destination so'.*
  dizer('');
  dizer('--- a conta ---');
  dizer('audio a tocar? ...... ' + (audio ? !audio.paused : 'sem audio'));
  dizer('ctx a correr? ....... ' + (ctxAudio ? ctxAudio.state === 'running' : 'sem ctx'));
  dizer('analisador com sinal? ' + (max > 0));

  return r;
})()`;

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then(r => r.json());
  const pag = lista.filter(t => t.type === 'page');
  const alvo = pag.find(p => (p.url || '').includes('4173')) || pag[0];
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });
  let seq = 0; const pend = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      const { ok, erro } = pend.get(m.id); pend.delete(m.id);
      if (m.error) erro(new Error(JSON.stringify(m.error))); else ok(m.result);
    }
  };
  const enviar = (method, params) => new Promise((ok, erro) => {
    const id = ++seq; pend.set(id, { ok, erro });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
  return { ws, enviar };
}

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(80));
  console.log(' PORQUE AS BANDAS ESTAO A ZERO');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  // *Tocar o audio primeiro — a sonda anterior ja' meteu um WAV de 8s.*
  await cdp.enviar('Runtime.evaluate', {
    expression: `(async () => {
      const a = document.querySelector('#audio-player') || document.querySelector('audio');
      if (a) { try { await a.play(); } catch (e) {} await new Promise((k) => setTimeout(k, 600)); }
      return true;
    })()`,
    awaitPromise: true, returnByValue: true, timeout: 30000,
  });

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v) { console.log('  sem resultado'); return; }
  if (v.erro) { console.log('  [erro] ' + v.erro); return; }

  console.log();
  for (const p of v.passos) console.log('  ' + p);

  console.log('\n' + '='.repeat(80));
  console.log(' LEITURA');
  console.log('='.repeat(80));

  const val = v.valores;
  const audioToca = val.audio && !val.audio.paused;
  const ctxOk = val.ctxState === 'running';
  const sinal = val.leituraDireta && val.leituraDireta.max > 0;

  console.log('\n  <audio> a tocar ..... ' + audioToca);
  console.log('  AudioContext ........ ' + val.ctxState);
  console.log('  analisador com sinal  ' + sinal);

  if (audioToca && ctxOk && !sinal) {
    console.log('\n  >>> O audio toca, o contexto corre, e o ANALISADOR devolve zero.');
    console.log('      *O defeito esta no GRAFO: a MediaElementSource nao chega ao');
    console.log('      analisador.*');
  } else if (!audioToca) {
    console.log('\n  >>> O audio NAO esta a tocar — *o defeito e do play, nao do grafo.*');
  } else if (!ctxOk) {
    console.log('\n  >>> O AudioContext nao esta a correr.');
  } else {
    console.log('\n  >>> O sinal chega. *O defeito seria do desenho.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
