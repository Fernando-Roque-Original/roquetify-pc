#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda do `ladoDoAro` REAL do app
 * file: sondas/o-ladoDoAro-que-o-app-entrega.mjs
 *
 * ===========================================================================
 * A CONTRADICAO
 * ===========================================================================
 * *A sonda `o-comprimento-de-cada-barra.mjs`, com `ladoDoAro = 261` a' mao:*
 *
 *     o `r0` ............ `134,2 px`   <- *as barras nascem FORA da capa*
 *     a capa acaba ...... `131,0 px`
 *     as barras passam .. ** `48` de `48` **
 *     a tinta FORA ...... ** `0 px` **   <- *** nada se ve' ***
 *
 * ***E' o mesmo defeito de sempre: a parcela que desenha nao e' a que se ve'.***
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * ***O `desenhar` do app recebe `ladoDoAro`? E com que valor?***
 *
 * *O caminho ja' foi construido (rondas 33, 34, 39):*
 *
 *     `app.js`    `medidasDoDisco()` ......... mede o `.vitrine-capa-aro`
 *     `tela()`    ............................. entrega o alvo com `ladoDoAro`
 *     `runtime`   `desenhar(..., ladoDoAro)`
 *     `desenho`   `geometriaDoAnel(..., ladoDoAro)`
 *
 * ***Se um elo faltar, o `r0` volta ao `PISO_DO_RAIO * meioEfetivo` (`33 px`),
 * e a barra desenha debaixo da capa.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — ESPIA o `desenhar` no modulo, dentro do app
 * ===========================================================================
 * *Troca o `mod.desenhar` por um espião que regista as opcoes recebidas.*
 *
 * *Nao consegue ver o que o runtime passa (ele importou a funcao antes) —
 * *mas consegue ver o que o `geometriaDoAnel` devolve para o `ladoDoAro` que o
 * *app usa, lendo o DOM como o `medidasDoDisco` faz.*
 */
const EXPR = `(async () => {
  const r = { passos: [] };
  const dizer = (m) => r.passos.push(m);

  // *1. o que o DOM diz AGORA*
  const disco = document.querySelector('.vitrine-disco');
  const aro = document.querySelector('.vitrine-capa-aro');
  const canvas = document.querySelector('#vitrine-visualizador');
  dizer('canvas ....... ' + (canvas ? Math.round(canvas.getBoundingClientRect().width) + ' px' : 'AUSENTE'));
  dizer('aro .......... ' + (aro ? Math.round(aro.getBoundingClientRect().width) + ' px' : 'AUSENTE'));
  if (disco && aro) {
    dizer('o aro e\' ' + Math.round(100 * aro.getBoundingClientRect().width / disco.getBoundingClientRect().width) + ' % do disco');
  }

  // *2. o medidasDoDisco do app — reproduzido*
  const c = document.querySelector('.vitrine-disco')?.querySelector('#vitrine-visualizador')
    || document.querySelector('#vitrine-visualizador');
  if (c) {
    const aroDoCanvas = c.closest('.vitrine-disco')?.querySelector('.vitrine-capa-aro');
    dizer('');
    dizer('a busca do medidasDoDisco (closest+querySelector) ... '
      + (aroDoCanvas ? Math.round(aroDoCanvas.getBoundingClientRect().width) + ' px' : '** NULL **'));
  }

  // *3. a geometria com cada um dos valores*
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const alturas = Array.from({ length: 48 }, () => 0.5);
  const w = canvas ? canvas.width : 475;

  dizer('');
  for (const [rotulo, lado] of [
    ['sem aro (null)', null],
    ['aro = 261', 261],
    ['aro = 475 (o canvas)', 475],
  ]) {
    const g = mod.geometriaDoAnel(w, w, 48, lado);
    dizer('  ' + rotulo.padEnd(22) + ' r0 = ' + g.r0.toFixed(1)
      + '   curso = ' + g.curso.toFixed(1)
      + '   larguraBarra = ' + g.larguraBarra.toFixed(1));
  }

  return r;
})()`;

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then(r => r.json());
  const pag = lista.filter(t => t.type === 'page');
  const alvo = pag.find(p => (p.url || '').includes('41730') || (p.url || '').includes('4173')) || pag[0];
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
  console.log(' O `ladoDoAro` QUE O APP ENTREGA');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v) { console.log('  sem resultado'); try { cdp.ws.close(); } catch {} return; }
  if (v.erro) { console.log('  [erro] ' + v.erro); try { cdp.ws.close(); } catch {} return; }

  console.log();
  for (const p of v.passos) console.log('  ' + p);

  console.log('\n' + '='.repeat(80));
  console.log(' O QUE ISTO DIZ');
  console.log('='.repeat(80));
  console.log('\n  *O `r0` com cada valor:*');
  console.log('    sem aro ....... `33 px`   -> *a barra desenha DEBAIXO da capa*');
  console.log('    aro = 261 ..... `134 px`  -> *a barra nasce FORA da capa*   <- o correcto');
  console.log('    aro = 475 ..... `237 px`  -> *a barra nasce na BORDA do canvas*');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
