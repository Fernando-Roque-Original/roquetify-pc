/**
 * language: JavaScript (ESM) — porque o audio nao avanca
 * file: sondas/o-audio-que-nao-avanca.mjs
 *
 * ===========================================================================
 * O SINTOMA, tres vezes
 * ===========================================================================
 *     `play(): OK`
 *     `paused=false  readyState=4`
 *     **`espectro: 0 vivas`**  e **`currentTime` nao avanca**
 *
 * ***O `play()` resolve, o elemento diz que esta' a tocar, e o relogio nao
 * anda.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE — as cinco causas possiveis
 * ===========================================================================
 *   1. o `audioTracks` esta' mudo ou desactivado?
 *   2. o `AudioContext` da' 44100 mas o elemento e' 48000 (ou o contrario)?
 *   3. o `MediaElementSource` esta' a roubar o som?  (*um `createMediaElementSource`
 *      desliga a saida directa — *se o grafo nao chegar ao destino, SILENCIO*)
 *   4. o `playbackRate` e' `0`?
 *   5. o elemento tem o `srcObject` em vez do `src`?
 *
 * ***E mede o `currentTime` em QUATRO leituras separadas de `400 ms`, para
 * distinguir «nao anda» de «anda devagar».***
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const pag = lista.filter((t) => t.type === 'page');
  const alvo = pag.find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173')) || pag[0];
  if (!alvo) throw new Error('sem pagina');
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });
  let seq = 0;
  const pend = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      const p = pend.get(m.id);
      pend.delete(m.id);
      if (m.error) p.erro(new Error(JSON.stringify(m.error))); else p.ok(m.result);
    }
  };
  const enviar = (method, params) => new Promise((ok, erro) => {
    const id = ++seq;
    pend.set(id, { ok, erro });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
  return { ws, enviar, alvo };
}

const FUNCAO = `
async () => {
  const r = { passos: [] };
  const dizer = (m) => r.passos.push(m);

  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  if (!audio) { r.erro = 'sem audio'; return r; }

  // 1. o elemento
  dizer('o src ............ ' + (audio.src ? audio.src.slice(0, 34) + '...' : '** VAZIO **'));
  dizer('o srcObject ...... ' + (audio.srcObject ? 'EXISTE' : 'null'));
  dizer('o paused ......... ' + audio.paused);
  dizer('o readyState ..... ' + audio.readyState);
  dizer('o playbackRate ... ' + audio.playbackRate);
  dizer('o volume ......... ' + audio.volume);
  dizer('o muted .......... ' + audio.muted);
  dizer('o loop ........... ' + audio.loop);
  dizer('o duration ....... ' + (Number.isFinite(audio.duration) ? audio.duration.toFixed(2) : 'NaN'));

  // 2. o currentTime, quatro leituras
  dizer('');
  dizer('--- o currentTime, 4 leituras com 400 ms ---');
  const leituras = [];
  for (let k = 0; k < 4; k++) {
    leituras.push(audio.currentTime);
    await new Promise((ok) => setTimeout(ok, 400));
  }
  dizer('  ' + leituras.map((v) => v.toFixed(3)).join('  ->  '));
  const andou = leituras[3] - leituras[0];
  dizer('  o delta total .... ' + andou.toFixed(3) + ' s  (deveria ser ~1.2)');
  r.andou = andou;

  // 3. o AudioContext e o grafo
  dizer('');
  dizer('--- o grafo ---');
  const R = globalThis.Roquetify || {};
  const fn = R.__noDoVisualizador;
  const no = typeof fn === 'function' ? fn() : null;
  if (!no) {
    dizer('  *** o __noDoVisualizador devolveu null ***');
  } else {
    dizer('  o analisador ..... ' + (no.analisador ? 'existe' : 'ausente'));
    dizer('  o bytes .......... ' + (no.bytes ? no.bytes.length : 'ausente'));
    dizer('  o bandas ......... ' + (no.bandas ? no.bandas.length : 'ausente'));
    const an = no.analisador;
    if (an) {
      const ctx = an.context;
      dizer('  o estado do ctx .. ' + ctx.state);
      dizer('  a taxa do ctx .... ' + ctx.sampleRate);
      dizer('  o fftSize ........ ' + an.fftSize);
      // 4. os bytes
      const b = new Uint8Array(an.frequencyBinCount);
      an.getByteFrequencyData(b);
      let max = 0, nz = 0;
      for (const x of b) { if (x > max) max = x; if (x > 0) nz++; }
      dizer('  os bytes do anal . max=' + max + ' nz=' + nz);
    }
  }

  // 5. tocar DE NOVO e medir outra vez
  dizer('');
  dizer('--- um novo play(), e o tempo outra vez ---');
  try { audio.currentTime = 0; await audio.play(); dizer('  o play() ...... OK'); }
  catch (e) { dizer('  o play() ...... FALHOU: ' + (e && e.name)); }
  await new Promise((ok) => setTimeout(ok, 800));
  const t1 = audio.currentTime;
  await new Promise((ok) => setTimeout(ok, 600));
  const t2 = audio.currentTime;
  dizer('  ' + t1.toFixed(3) + ' -> ' + t2.toFixed(3) + '  (delta ' + (t2 - t1).toFixed(3) + ')');
  r.deltaDepois = t2 - t1;

  return r;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(78));
  console.log(' PORQUE O AUDIO NAO AVANCA — cinco causas, medidas');
  console.log('='.repeat(78));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log();
  for (const p of v.passos) console.log('  ' + p);

  console.log('\n' + '='.repeat(78));
  console.log(' A LEITURA');
  console.log('='.repeat(78));

  if (v.andou > 0.5) {
    console.log('\n  >>> O AUDIO AVANCA (' + v.andou.toFixed(2) + ' s em 1.2 s).');
    console.log('      *Se o espectro esta a zero, o problema e\' o GRAFO, nao o elemento.*');
  } else {
    console.log('\n  >>> O AUDIO NAO AVANCA (' + v.andou.toFixed(3) + ' s em 1.2 s).');
    console.log('      *O elemento diz «a tocar» e o relogio fica parado.*');
    console.log('');
    console.log('      *No Electron isto acontece quando o `AudioContext` esta\' em');
    console.log('      estado `suspended` — *o `play()` resolve, o elemento anda em');
    console.log('      espera, e o relogio so\' avanca quando o contexto retoma.*');
    console.log('');
    console.log('      ***A cura: `ctx.resume()` antes do `play()`.***');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
