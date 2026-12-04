/**
 * language: JavaScript (ESM) — mini sonda do DOM
 * file: sondas/o-aro-no-dom.mjs
 *
 * *Uma pergunta so': **qual e' a largura do `.vitrine-capa-aro` no DOM agora?***
 *
 * *Sem `import` de modulos, sem geometria — *so' o DOM.*
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const pag = lista.filter((t) => t.type === 'page');
  const alvo = pag.find((p) => (p.url || '').includes('41730')) || pag[0];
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

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(70));
  console.log(' O ARO NO DOM — uma pergunta so\'');
  console.log('='.repeat(70));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const expr = `(() => {
    const q = (s) => document.querySelector(s);
    const larg = (el) => (el ? Math.round(el.getBoundingClientRect().width) : -1);
    const disco = q('.vitrine-disco');
    const aro = q('.vitrine-capa-aro');
    const canvas = q('#vitrine-visualizador');
    // o mesmo caminho do medidasDoDisco
    const aroDoCanvas = canvas
      ? canvas.closest('.vitrine-disco')?.querySelector('.vitrine-capa-aro')
      : null;
    return {
      canvas: larg(canvas),
      disco: larg(disco),
      aro: larg(aro),
      aroDoCanvas: larg(aroDoCanvas),
      aroVisivel: aro ? getComputedStyle(aro).display : 'ausente',
    };
  })()`;

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, returnByValue: true, timeout: 20000,
  });
  const v = r.result.value;

  if (!v) {
    console.log('\n  [sem resultado]  ' + JSON.stringify(r).slice(0, 200));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  canvas .............. ' + v.canvas + ' px');
  console.log('  .vitrine-disco ...... ' + v.disco + ' px');
  console.log('  .vitrine-capa-aro ... ' + v.aro + ' px   (display: ' + v.aroVisivel + ')');
  console.log('  a busca do `medidasDoDisco` ... ' + v.aroDoCanvas + ' px');

  console.log('\n' + '='.repeat(70));
  if (v.aroDoCanvas > 0) {
    console.log('  O `medidasDoDisco` ENCONTRA o aro: ' + v.aroDoCanvas + ' px');
  } else {
    console.log('  *** O `medidasDoDisco` NAO ENCONTRA o aro — devolve ' + v.aroDoCanvas + ' ***');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
