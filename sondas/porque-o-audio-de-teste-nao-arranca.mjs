/**
 * language: JavaScript (ESM) — sonda do AUDIO que nao arranca
 * file: sondas/porque-o-audio-de-teste-nao-arranca.mjs
 *
 * ===========================================================================
 * O SINTOMA
 * ===========================================================================
 * *O `preparar-a-vitrine-para-ver.mjs` gera um WAV e chama `play()`:*
 *
 *     audio: a tocar · muted=false · volume=0.08
 *
 * ***E a seguir:***
 *
 *     espectro: 0 de 48 bandas vivas · max=0
 *     canvas: 475x475 · tinta=0
 *
 * > ### ***«O `preparar` DIZ «a tocar» e o espectro diz ZERO. *Um dos dois
 * > ### esta' a mentir — e o `preparar` so' pergunta `paused` no fim.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE — as sete condicoes, uma a uma
 * ===========================================================================
 *   1. o `<audio>` tem `src`?
 *   2. o `readyState` chegou a `4`?
 *   3. o `paused` e' `false`?
 *   4. o `currentTime` sobe?
 *   5. o `AudioContext` esta' `running`?
 *   6. o `analisador` recebe bytes nao-zero?
 *   7. o `alturas` (do modulo) sobe?
 *
 * ***A que falhar e' a causa.***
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

const EXPR = `(async () => {
  const r = { passos: [] };
  const dizer = (m) => r.passos.push(m);

  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  if (!audio) { r.erro = 'sem audio'; return r; }

  // (1) o src
  dizer('1. src .............. ' + (audio.src ? audio.src.slice(0, 40) + '...' : '** VAZIO **'));
  // (2) o readyState
  dizer('2. readyState ....... ' + audio.readyState + '   (4 = HAVE_ENOUGH_DATA)');
  // (3) o paused
  dizer('3. paused ........... ' + audio.paused);
  // (4) o currentTime — DUAS leituras
  const t1 = audio.currentTime;
  await new Promise((ok) => setTimeout(ok, 500));
  const t2 = audio.currentTime;
  dizer('4. currentTime ...... ' + t1.toFixed(2) + ' -> ' + t2.toFixed(2)
    + (t2 > t1 ? '   (SOBE)' : '   ** PARADO **'));

  // (5) o AudioContext
  const R = globalThis.Roquetify || {};
  const fn = R.__noDoVisualizador;
  const no = typeof fn === 'function' ? fn() : null;
  const an = no && no.analisador;
  const ctx = an && an.context;
  dizer('5. AudioContext ..... ' + (ctx ? ctx.state : 'ausente'));

  // (6) os bytes do analisador
  if (an) {
    const b = new Uint8Array(an.frequencyBinCount);
    an.getByteFrequencyData(b);
    let max = 0, nz = 0;
    for (const x of b) { if (x > max) max = x; if (x > 0) nz++; }
    dizer('6. bytes do analisador max=' + max + ' nz=' + nz);
  } else {
    dizer('6. bytes ............. ** sem analisador **');
  }

  // (7) as bandas do no'
  if (no && no.bandas) {
    const b = Array.from(no.bandas);
    dizer('7. bandas do no ...... max=' + Math.max(...b)
      + ' vivas=' + b.filter((x) => x > 8).length + ' de ' + b.length);
  }

  // e o estado do grafo
  if (ctx) {
    dizer('');
    dizer('--- o grafo ---');
    dizer('   o estado do ctx ... ' + ctx.state);
    dizer('   a taxa ............. ' + ctx.sampleRate);
    dizer('   o tempo do ctx ..... ' + ctx.currentTime.toFixed(2));
  }

  return r;
})()`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(76));
  console.log(' PORQUE O AUDIO DE TESTE NAO ARRANCA — as sete condicoes');
  console.log('='.repeat(76));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  // *tentar tocar PRIMEIRO, e com o erro a' vista*
  const play = await cdp.enviar('Runtime.evaluate', {
    expression: `(async () => {
      const a = document.querySelector('#audio-player') || document.querySelector('audio');
      if (!a) return { erro: 'sem audio' };
      a.muted = false;
      a.volume = 0.1;
      try { await a.play(); return { ok: true, paused: a.paused }; }
      catch (e) { return { ok: false, nome: e && e.name, msg: e && e.message }; }
    })()`,
    awaitPromise: true, returnByValue: true, timeout: 20000,
  });
  console.log('\n  o `play()` tentado a\' mao: ' + JSON.stringify(play.result.value));

  await new Promise((ok) => setTimeout(ok, 800));

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 30000,
  });
  const v = r.result.value;

  if (!v) {
    console.log('\n  [sem resultado]');
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }
  if (v.erro) {
    console.log('\n  [erro] ' + v.erro);
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log();
  for (const p of v.passos) console.log('  ' + p);

  console.log('\n' + '='.repeat(76));
  console.log(' A LEITURA');
  console.log('='.repeat(76));
  const t = v.passos.join('\n');
  if (t.includes('PARADO')) {
    console.log('\n  >>> O `<audio>` NAO AVANCA o `currentTime`.');
    console.log('      *O `play()` resolveu e o decodificador nao arrancou —');
    console.log('      *tipico do headless sem dispositivo de audio.*');
  } else if (t.includes('** VAZIO **')) {
    console.log('\n  >>> O `<audio>` nao tem `src`: *o WAV nao foi posto.*');
  } else {
    console.log('\n  >>> O audio avanca — *ver o resto das condicoes acima.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
