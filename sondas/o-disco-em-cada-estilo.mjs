#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/o-disco-em-cada-estilo.mjs
 *
 * ===========================================================================
 * A HIPOTESE
 * ===========================================================================
 * Medido no app:
 *
 *     normal|* ...... 8.538   *e o MESMO hash nas quatro*
 *     circular|* .... 8.554 / 8.521 / 12.106 / 12.152  *e NAO estabilizam*
 *     curva|* ....... 12.152  *o residuo do circular*
 *     segmentos|* ... 12.152  *o residuo do circular*
 *
 * ***So' o `circular` mexe os pixels.***
 *
 * ---------------------------------------------------------------------------
 * A PISTA, lida no runtime
 * ---------------------------------------------------------------------------
 * `visualizador-runtime.mjs` L389-411:
 *
 *     function efeitosPermitidos(pref) {
 *       if (pref?.disco === 'capa') return false;   // a capa nao tem efeitos
 *       ...
 *     }
 *     function deveRodar() {
 *       const pref = p();
 *       return Boolean(pref.ligado) && efeitosPermitidos(pref)
 *         && Boolean(estaVisivel?.()) && Boolean(estaTocando?.());
 *     }
 *
 * **Se o `disco` estiver em `capa`, o laco NAO CORRE** — *e nada desenha.*
 *
 * ***E o `exigeDiscoRedondo` faz o `circular` FORCAR `redondo`*** *— logo ele
 * e' o unico que escapa a' guarda.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * *Para cada estilo:* o `lerODisco()` e o `body.dataset.disco` **depois** de
 * aplicar o estilo.
 *
 * **Se o normal deixar o disco em capa, a hipotese fecha-se.**
 */
const EXPR = `(async () => {
  const r = { estados: [], inicial: null };
  const def = globalThis.definirOEqualizador;
  const lerD = globalThis.lerODisco;

  r.inicial = {
    lerODisco: typeof lerD === 'function' ? lerD() : 'sem lerODisco',
    bodyDataset: document.body.dataset.disco || '(vazio)',
  };

  for (const estilo of ['circular', 'normal', 'curva', 'segmentos']) {
    def({ ligado: true, estilo, forma: 'barras', modo: 'espelhado' });
    await new Promise((k) => setTimeout(k, 300));
    const d = typeof lerD === 'function' ? lerD() : null;
    r.estados.push({
      estilo,
      bodyDataset: document.body.dataset.disco || '(vazio)',
      lerODisco: d,
      // *a guarda que o runtime le'*
      bloquearia: d && d.efetivo === 'capa',
    });
  }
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
  console.log(' O DISCO EM CADA ESTILO — a guarda que para o laco');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  console.log('\n  estado inicial:');
  console.log('    ' + JSON.stringify(v.inicial));

  console.log('\n  %-12s %-14s %-30s %s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'estilo'.padEnd(12) + 'body.dataset'.padEnd(16)
    + 'lerODisco().efetivo'.padEnd(22) + 'o laco roda?');
  console.log('  ' + '-'.repeat(70));

  for (const e of v.estados) {
    const efetivo = e.lerODisco ? e.lerODisco.efetivo : '?';
    const escolhido = e.lerODisco ? e.lerODisco.escolhido : '?';
    const forcado = e.lerODisco ? e.lerODisco.forcado : '?';
    console.log('  ' + e.estilo.padEnd(12)
      + String(e.bodyDataset).padEnd(16)
      + (efetivo + ' (escolhido ' + escolhido + ', forcado ' + forcado + ')').padEnd(40)
      + (e.bloquearia ? 'NAO (capa)' : 'SIM'));
  }

  console.log('\n' + '='.repeat(80));
  console.log(' LEITURA');
  console.log('='.repeat(80));
  const bloqueados = v.estados.filter((e) => e.bloquearia);
  if (bloqueados.length) {
    console.log('\n  >>> Estes estilos deixam o disco em `capa` — *e a guarda');
    console.log('      `efeitosPermitidos` PARA O LACO:*');
    for (const e of bloqueados) console.log('        ' + e.estilo);
    console.log('\n  ***O `circular` escapa porque o `exigeDiscoRedondo` forca `redondo`***');
    console.log('  *— e e o unico que desenha.*');
  } else {
    console.log('\n  >>> Nenhum estilo deixa o disco em `capa`. *A hipotese cai.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
