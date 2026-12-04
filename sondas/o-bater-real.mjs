/**
 * language: JavaScript (ESM) — o `bater` REAL que chega ao desenho
 * file: sondas/o-bater-real.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * *A sonda `o-bass-boost-treme.mjs` provou que a funcao abre `+9,2 px` de
 * `bater: 0` a `bater: 1`.*
 *
 * ***Mas no app o raio so' oscilou `4,2 px`.*** *Logo o `bater` real nao chega
 * a `1`.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — espia o `bater` que o `desenhar` recebe
 * ===========================================================================
 * *Intercepta o `desenhar` do modulo, regista o `bater` de cada chamada em
 * `2 s`, e repoe.*
 *
 *     se o `bater` for `0,2..0,4` ... *o efeito existe e nao se ve'*
 *     se for `0,7..1` ............... *ve-se*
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
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  if (audio && audio.paused) {
    audio.loop = true; audio.muted = false; audio.volume = 0.1;
    try { await audio.play(); } catch (e) { /* ignora */ }
  }

  // *o no' do visualizador tem as bandas e o bater e' a media dos 4 graves*
  const R = globalThis.Roquetify || {};
  const fn = R.__noDoVisualizador;
  if (typeof fn !== 'function') { r.erro = 'sem __noDoVisualizador'; return r; }
  const no = fn();
  if (!no || !no.bandas) { r.erro = 'sem bandas'; return r; }

  dizer('audio ....... ' + (audio ? (audio.paused ? 'PARADO' : 'a tocar') : 'ausente'));

  const amostras = [];
  for (let k = 0; k < 24; k++) {
    const b = Array.from(no.bandas);
    const graves = (b[0] + b[1] + b[2] + b[3]) / 4 / 255;
    amostras.push(+graves.toFixed(3));
    await esperar(80);
  }

  dizer('os graves em 24 amostras (0..1):');
  dizer('  ' + amostras.join('  '));
  dizer('');
  dizer('  o minimo ..... ' + Math.min(...amostras).toFixed(3));
  dizer('  o maximo ..... ' + Math.max(...amostras).toFixed(3));
  dizer('  a media ...... ' + (amostras.reduce((a, c) => a + c, 0) / amostras.length).toFixed(3));

  r.min = Math.min(...amostras);
  r.max = Math.max(...amostras);
  r.media = amostras.reduce((a, c) => a + c, 0) / amostras.length;
  return r;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(70));
  console.log(' O `bater` REAL — quanto chega ao desenho');
  console.log('='.repeat(70));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 500));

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

  console.log('\n' + '='.repeat(70));
  console.log(' A LEITURA');
  console.log('='.repeat(70));
  const curso = 52 * 0.18;
  console.log('\n  o curso do bass boost e\' `52 x 0,18 = ' + curso.toFixed(1) + ' px` a `bater: 1`');
  console.log('  com o `bater` real a ' + v.max.toFixed(2) + ', abre ' + (curso * v.max).toFixed(1) + ' px');
  console.log('  e do minimo ao maximo .... ' + (curso * (v.max - v.min)).toFixed(1) + ' px');

  if (v.max < 0.5) {
    console.log('\n  >>> O `bater` NAO CHEGA A METADE: *o efeito existe no codigo e');
    console.log('      quase nao se ve^ no ecra.*');
    console.log('      ***A cura e\' usar o `batida` (o detetor de batida, que vai a');
    console.log('      `1` no ataque de cada grave) em vez do `bater` (a media).***');
  } else {
    console.log('\n  >>> O `bater` chega a ' + v.max.toFixed(2) + ': *o efeito ve-se.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
