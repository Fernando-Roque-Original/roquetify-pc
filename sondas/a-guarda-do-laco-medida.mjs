/**
 * language: JavaScript (ESM) — a guarda do laco, medida por dentro
 * file: sondas/a-guarda-do-laco-medida.mjs
 *
 * ===========================================================================
 * O QUE JA' SE SABE
 * ===========================================================================
 *     a marca no canvas sobreviveu 1,5 s   <- *o laco NAO redesenhou*
 *     o disco esta' `redondo`              <- *nao e' a regra da capa*
 *     o audio diz `paused=false`           <- *o elemento diz que toca*
 *
 * ***E o laco tem duas guardas (L338 e L340):***
 *
 *     `&& efeitosPermitidos(pref)`
 *     `&& Boolean(estaTocando?.())`
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE — cada guarda, por dentro
 * ===========================================================================
 *   1. o `preferencia()` completo  (*inclui o `disco`*)
 *   2. o `estaTocando()` real      (*paused, ended, readyState*)
 *   3. o `estaVisivel()` real      (*a vitrine esta' aberta?*)
 *   4. o `movimentoReduzido`       (*se for `true`, o laco para*)
 *
 * ***A guarda que der `false` e' a causa.***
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

const EXPR = `(() => {
  const r = {};
  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  const viz = document.querySelector('#vitrine');

  // 1. o audio
  r.audio = audio ? {
    paused: audio.paused,
    ended: audio.ended,
    readyState: audio.readyState,
    duration: Number.isFinite(audio.duration) ? +audio.duration.toFixed(2) : null,
    currentTime: +audio.currentTime.toFixed(2),
    loop: audio.loop,
  } : null;

  // 2. o estaTocando do app = !paused && !ended
  r.estaTocando = audio ? (!audio.paused && !audio.ended) : null;

  // 3. a vitrine
  r.vitrine = viz ? {
    open: viz.open,
    hidden: viz.hasAttribute('hidden'),
    largura: viz.offsetWidth,
  } : null;
  r.estaVisivel = viz ? (viz.open === true || (!viz.hasAttribute('hidden') && viz.offsetWidth > 0)) : null;

  // 4. o movimento reduzido
  r.movimentoReduzido = globalThis.matchMedia
    ? globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches
    : null;

  // 5. a preferencia
  const ler = globalThis.lerOEqualizador;
  r.pref = ler ? ler() : null;

  // 6. o canvas
  const c = document.querySelector('#vitrine-visualizador');
  r.canvas = c ? {
    w: c.width, h: c.height,
    display: getComputedStyle(c).display,
    visivel: c.offsetWidth > 0,
  } : null;

  return r;
})()`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(78));
  console.log(' A GUARDA DO LACO, MEDIDA POR DENTRO');
  console.log('='.repeat(78));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, returnByValue: true, timeout: 20000,
  });
  const v = r.result.value;

  if (!v) { console.log('\n  [sem resultado]'); try { cdp.ws.close(); } catch { /* ok */ } return; }

  console.log('\n  --- 1. o audio ---');
  if (v.audio) {
    console.log('      paused ....... ' + v.audio.paused);
    console.log('      ended ........ ' + v.audio.ended + '   <- *se for `true`, o laco para*');
    console.log('      readyState ... ' + v.audio.readyState);
    console.log('      duration ..... ' + v.audio.duration);
    console.log('      currentTime .. ' + v.audio.currentTime);
    console.log('      loop ......... ' + v.audio.loop);
  } else {
    console.log('      *** sem elemento de audio ***');
  }
  console.log('      estaTocando .. ' + v.estaTocando + '   (!paused && !ended)');

  console.log('\n  --- 2. a vitrine ---');
  console.log('      ' + JSON.stringify(v.vitrine));
  console.log('      estaVisivel .. ' + v.estaVisivel);

  console.log('\n  --- 3. o movimento ---');
  console.log('      movimentoReduzido .. ' + v.movimentoReduzido);

  console.log('\n  --- 4. a preferencia ---');
  if (v.pref) {
    console.log('      estilo ...... ' + v.pref.estilo);
    console.log('      forma ....... ' + v.pref.forma);
    console.log('      ligado ...... ' + v.pref.ligado);
    console.log('      disco ....... ' + v.pref.disco);
    console.log('      corte ....... ' + v.pref.corte);
    console.log('      sensibilidade ' + v.pref.sensibilidade);
  } else {
    console.log('      *** sem preferencia ***');
  }

  console.log('\n  --- 5. o canvas ---');
  console.log('      ' + JSON.stringify(v.canvas));

  console.log('\n' + '='.repeat(78));
  console.log(' AS GUARDAS');
  console.log('='.repeat(78));

  const guardas = [
    ['estaTocando()', v.estaTocando === true],
    ['estaVisivel()', v.estaVisivel === true],
    ['movimentoReduzido === false', v.movimentoReduzido === false],
    ['pref.ligado', v.pref && v.pref.ligado === true],
    ['pref.disco !== capa', v.pref && v.pref.disco !== 'capa'],
    ['o canvas visivel', v.canvas && v.canvas.visivel === true],
  ];
  for (const [nome, valor] of guardas) {
    console.log('  ' + (valor ? '✅' : '❌') + '  ' + nome);
  }
  const falha = guardas.filter(([, x]) => !x).map(([n]) => n);
  console.log('');
  if (falha.length) {
    console.log('  >>> A(S) GUARDA(S) QUE FALHAM: ' + falha.join(', '));
  } else {
    console.log('  >>> TODAS AS GUARDAS PASSAM — *o laco devia desenhar.*');
    console.log('      *Logo o problema esta\' dentro do `umQuadro`, depois das guardas.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
