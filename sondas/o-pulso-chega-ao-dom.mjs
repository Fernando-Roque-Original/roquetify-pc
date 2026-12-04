/**
 * language: JavaScript (ESM) — sonda do PULSO no DOM
 * file: sondas/o-pulso-chega-ao-dom.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * *A ronda 62 ligou o pulso:*
 *
 *     `css` ..... `transform: scale(var(--pulso, 1))`
 *     `runtime` . `alvo.dom.style.setProperty('--pulso', ...)`
 *     `app.js` .. o `tela()` devolve `dom: aro`
 *
 * ***E o `--pulso` CHEGA ao DOM? E muda?***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * *Le^ o `--pulso` **10 vezes**, com `120 ms` entre leituras, e devolve:*
 *
 *     o valor em cada leitura
 *     o minimo, o maximo, e se VARIA
 *
 * *E o `transform` computado — *que e' o que o browser aplica.*
 *
 * **Se o valor for sempre `1`, o pulso nao esta' a chegar.**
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

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(76));
  console.log(' O PULSO CHEGA AO DOM? — 10 leituras do `--pulso`');
  console.log('='.repeat(76));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const expr = `(async () => {
    const aro = document.querySelector('.vitrine-capa-aro');
    if (!aro) return { erro: 'sem .vitrine-capa-aro' };
    const leituras = [];
    for (let k = 0; k < 10; k++) {
      const cs = getComputedStyle(aro);
      leituras.push({
        t: k,
        pulso: cs.getPropertyValue('--pulso').trim() || '(vazio)',
        transform: cs.transform,
        inline: aro.style.getPropertyValue('--pulso').trim() || '(none)',
      });
      await new Promise((ok) => setTimeout(ok, 120));
    }
    return { leituras };
  })()`;

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 30000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  %-4s %12s %-28s %s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 't'.padEnd(4) + '--pulso'.padStart(12) + '  style inline' + 'transform');
  console.log('  ' + '-'.repeat(76));

  for (const l of v.leituras) {
    console.log('  ' + String(l.t).padEnd(4)
      + String(l.pulso).padStart(12) + '  '
      + String(l.inline).padEnd(24)
      + String(l.transform).slice(0, 30));
  }

  // *analise*
  const valores = v.leituras.map((l) => Number.parseFloat(l.inline)).filter((x) => Number.isFinite(x));
  const distintos = new Set(valores);
  const min = valores.length ? Math.min(...valores) : 1;
  const max = valores.length ? Math.max(...valores) : 1;

  console.log('\n' + '='.repeat(76));
  console.log(' VEREDITO');
  console.log('='.repeat(76));
  console.log('\n  valores distintos ..... ' + distintos.size);
  console.log('  o intervalo ........... ' + min.toFixed(4) + ' .. ' + max.toFixed(4));

  // ***DUAS PERGUNTAS, e nao uma:***
  //    (1) o valor CHEGOU?   *`--pulso` vazio = nao chegou*
  //    (2) o valor MUDA?     *so' faz sentido com sinal a chegar*
  //
  // *A primeira versao respondia so' a (2), e chamava «nao chega» ao que
  // chegava e nao variava — *porque o audio de teste tinha parado.*
  const chegou = (v2) => v2 !== '' && v2 !== '(vazio)' && v2 !== '(none)';
  const algumChegou = v.leituras.some((l) => chegou(l.inline));

  if (!algumChegou) {
    console.log('\n  >>> O `--pulso` NAO CHEGA: *o `alvo.dom` esta indefinido.*');
    console.log('      *Verifique o transporte:`medidasDoDisco` -> `tela()` -> `alvo`.*');
  } else if (distintos.size <= 1) {
    console.log('\n  >>> O `--pulso` CHEGA (' + v.leituras[0].inline
      + '), mas nao varia nesta janela.');
    console.log('      *Se o espectro estiver a zero, o pulso fica no ultimo');
    console.log('      valor — nao e o pulso que falha: e o SINAL que nao chega.*');
  } else {
    const pct = 100 * (max - 1);
    console.log('\n  >>> O PULSO CHEGA E VARIA: *' + pct.toFixed(1) + ' % no maximo.*');
    console.log('      *«levemente» — como o operador pediu.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
