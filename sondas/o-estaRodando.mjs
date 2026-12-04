/**
 * language: JavaScript (ESM) — o `estaRodando()` e o `sincronizar()`
 * file: sondas/o-estaRodando.mjs
 *
 * ===========================================================================
 * A HIPOTESE, e porque e' a ultima
 * ===========================================================================
 * *MEDIDO ate' agora:*
 *
 *     todas as guardas do `deveRodar` passam por fora .... ✅
 *     `requestAnimationFrame` em 1,5 s .................. ** 0 **
 *     `clearRect` em 1,5 s .............................. ** 0 **
 *     a marca no canvas sobrevive ........................ ** SIM **
 *
 * ***O laco esta' PARADO.***
 *
 * *E o `criarVisualizador` devolve:*
 *
 *     `sincronizar() { if (deveRodar()) { ...; laco.comecar(); } else laco.parar(); }`
 *     `estaRodando: () => laco.estaRodando()`
 *
 * ***O `sincronizar()` e' quem ARRANCA o laco.*** *E o `app.js` chama-o quando
 * a preferencia, a visibilidade ou a reproducao mudam.*
 *
 * > ### ***«As minhas sondas chamam `definirOEqualizador` — *mas se esse nao
 * > ### chamar o `sincronizar`, o laco nunca arranca, e eu meco um quadro
 * > ### congelado a sessao inteira.»***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 *   1. le^ `estaRodando()`
 *   2. chama o `sincronizar()` do `Roquetify`
 *   3. le^ `estaRodando()` outra vez
 *   4. conta os `clearRect` em `1 s`
 *
 * ***Se (1) for `false` e (3) for `true`, a hipotese esta' confirmada.***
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
  const r = {};
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

  // *o Roquetify expoe o sincronizar e o __noDoVisualizador*
  const api = globalThis.Roquetify || {};
  r.temSincronizar = typeof api.sincronizar === 'function';
  r.temNoDoVisualizador = typeof api.__noDoVisualizador === 'function';

  // *o proprio objecto do visualizador*
  const viz = globalThis.visualizador
    || (typeof api.__visualizador === 'function' ? api.__visualizador() : null);
  r.temViz = Boolean(viz);
  r.temEstaRodando = Boolean(viz && typeof viz.estaRodando === 'function');
  if (r.temEstaRodando) r.rodandoAntes = viz.estaRodando();

  // *contar os clearRect durante 1 s*
  const proto = globalThis.CanvasRenderingContext2D?.prototype;
  let limpezas1 = 0;
  const limpar = proto?.clearRect;
  if (proto && limpar) {
    proto.clearRect = function (...a) { limpezas1++; return limpar.apply(this, a); };
  }
  await esperar(1000);
  r.limpezasAntes = limpezas1;

  // *o sincronizar*
  if (r.temSincronizar) {
    try { r.sincronizar = api.sincronizar(); } catch (e) { r.sincronizar = 'ERRO: ' + (e && e.message); }
  }
  await esperar(300);

  if (r.temEstaRodando) r.rodandoDepois = viz.estaRodando();

  // *contar outra vez*
  let limpezas2 = 0;
  if (proto && limpar) {
    proto.clearRect = function (...a) { limpezas2++; return limpar.apply(this, a); };
  }
  await esperar(1000);
  if (proto && limpar) proto.clearRect = limpar;
  r.limpezasDepois = limpezas2;

  return r;
})()`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(76));
  console.log(' O `estaRodando()` E O `sincronizar()`');
  console.log('='.repeat(76));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  o `Roquetify.sincronizar` ....... ' + v.temSincronizar);
  console.log('  o `visualizador` exposto ........ ' + v.temViz);
  console.log('  o `estaRodando` ................. ' + v.temEstaRodando);
  console.log('');
  console.log('  ANTES do `sincronizar()`:');
  console.log('    estaRodando ...... ' + (v.temEstaRodando ? v.rodandoAntes : 'desconhecido'));
  console.log('    clearRect em 1 s . ' + v.limpezasAntes);
  console.log('');
  console.log('  o `sincronizar()` devolveu ...... ' + v.sincronizar);
  console.log('');
  console.log('  DEPOIS do `sincronizar()`:');
  console.log('    estaRodando ...... ' + (v.temEstaRodando ? v.rodandoDepois : 'desconhecido'));
  console.log('    clearRect em 1 s . ' + v.limpezasDepois);

  console.log('\n' + '='.repeat(76));
  console.log(' A LEITURA');
  console.log('='.repeat(76));

  if (v.temEstaRodando && v.rodandoAntes === false && v.rodandoDepois === true) {
    console.log('\n  >>> CONFIRMADO: o laco estava PARADO, e o `sincronizar()` ARRANCOU-O.');
    console.log('      *Logo as minhas sondas mediam um quadro congelado porque');
    console.log('      chamavam `definirOEqualizador` e nao o `sincronizar`.*');
    console.log('');
    console.log('      ***E o `definirOEqualizador` devia chamar o `sincronizar`*** —');
    console.log('      *mas essa e\' outra pergunta: o app, com o utilizador a mexer');
    console.log('      no painel, arranca o laco?*');
  } else if (v.limpezasAntes === 0 && v.limpezasDepois > 0) {
    console.log('\n  >>> O `sincronizar()` ARRANCOU o laco: '
      + v.limpezasAntes + ' -> ' + v.limpezasDepois + ' limpezas.');
  } else if (v.limpezasDepois === 0) {
    console.log('\n  >>> MESMO DEPOIS DO `sincronizar()` o laco nao limpa.');
    console.log('      *Logo o `deveRodar()` recusa — *e a guarda e\' outra.*');
  } else {
    console.log('\n  >>> O laco ja\' corria (' + v.limpezasAntes + ' limpezas em 1 s).');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
