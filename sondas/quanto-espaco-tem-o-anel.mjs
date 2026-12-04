#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda do ESPACO para o anel
 * file: sondas/quanto-espaco-tem-o-anel.mjs
 *
 * ===========================================================================
 * O QUE A ULTIMA RONDA PROVOU
 * ===========================================================================
 * *Pus o `r0` na borda da capa (`194,5 px`). O curso encolheu para `38 px`,*
 * *e o print ficou com **UMA** marca — *pior que as quatro de antes.*
 *
 * ---------------------------------------------------------------------------
 * A CONTA
 * ---------------------------------------------------------------------------
 *     a capa ...... `194,5 px` de raio
 *     o canvas .... `237,5 px` de raio
 *     o espaco .... ** `43 px` **
 *
 * *O `curso` e' `raioDoCanvas - 3 - r0`. Com o `r0` na capa, o curso e' `43`.*
 *
 * > ### ***"O `r0` nao esta' errado: *o CANVAS e' so' `22 %` maior que a capa.***
 * > ### *Um anel nao cabe em `22 %`: cabe em `45 %`, como nas referencias."***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * *Mede as tres coisas que decidem se ha' espaco:*
 *
 *     1. o tamanho da AREA onde a vitrine vive (`vitrine-capa-area`)
 *     2. o tamanho do DISCO (o canvas)
 *     3. o tamanho do ARO (a capa)
 *
 * ***E calcula quanto se ganharia encolhendo o aro.***
 *
 * *Para cada percentagem de aro (`81,9 %` hoje, ate' `55 %`), mostra:*
 *
 *     o raio da capa
 *     o espaco ate' a borda do canvas
 *     o curso disponivel para a barra
 */
const EXPR = `(async () => {
  const r = { passos: [], combinacoes: [] };
  const dizer = (m) => r.passos.push(m);

  const area = document.querySelector('.vitrine-capa-area');
  const disco = document.querySelector('.vitrine-disco');
  const aro = document.querySelector('.vitrine-capa-aro');
  const canvas = document.querySelector('#vitrine-visualizador');

  const medir = (el, nome) => {
    if (!el) { dizer(nome + ': AUSENTE'); return null; }
    const rc = el.getBoundingClientRect();
    dizer(nome + ': ' + Math.round(rc.width) + 'x' + Math.round(rc.height));
    return { w: rc.width, h: rc.height };
  };

  const a = medir(area, '.vitrine-capa-area');
  const d = medir(disco, '.vitrine-disco  ');
  const o = medir(aro, '.vitrine-capa-aro ');
  medir(canvas, '#canvas         ');

  if (!d) { r.erro = 'sem .vitrine-disco'; return r; }

  // *o limite fisico: a altura da area menos o titulo e o espaco*
  const ladoDoCanvas = d.w;
  const raioDoCanvas = ladoDoCanvas / 2;

  dizer('');
  dizer('o raio do canvas: ' + Math.round(raioDoCanvas) + ' px');

  // *para cada percentagem de aro*
  for (const pct of [81.9, 75, 70, 65, 60, 55, 50]) {
    const ladoDaCapa = ladoDoCanvas * pct / 100;
    const raioDaCapa = ladoDaCapa / 2;
    const espaco = raioDoCanvas - raioDaCapa;
    // *o curso util: do raio da capa ate' a borda, menos 3 px de folga*
    const cursoUtil = Math.max(0, espaco - 3);
    r.combinacoes.push({
      aro: pct,
      ladoDaCapa: Math.round(ladoDaCapa),
      raioDaCapa: Math.round(raioDaCapa),
      espaco: Math.round(espaco),
      // *o curso como fraccao do raio da capa — a metrica das referencias*
      proporcao: +(cursoUtil / Math.max(1, raioDaCapa)).toFixed(2),
      cursoUtil: Math.round(cursoUtil),
    });
  }

  return r;
})()`;

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then(r => r.json());
  const pag = lista.filter(t => t.type === 'page');
  const alvo = pag.find(p => (p.url || '').includes('41730')) || pag[0];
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

  console.log('='.repeat(82));
  console.log(' QUANTO ESPACO TEM O ANEL — e quanto se ganha encolhendo a capa');
  console.log('='.repeat(82));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v) { console.log('  sem resultado'); return; }
  if (v.erro) { console.log('  [erro] ' + v.erro); return; }

  console.log();
  for (const p of v.passos) console.log('  ' + p);

  console.log('\n  %-8s %10s %10s %8s %10s %9s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'aro'.padEnd(8) + 'lado'.padStart(10) + 'raio'.padStart(10)
    + 'espaco'.padStart(8) + 'curso util'.padStart(11) + 'proporcao'.padStart(10));
  console.log('  ' + '-'.repeat(62));

  for (const x of v.combinacoes) {
    const actual = Math.abs(x.aro - 81.9) < 0.1;
    console.log('  ' + (String(x.aro) + ' %').padEnd(8)
      + String(x.ladoDaCapa + ' px').padStart(10)
      + String(x.raioDaCapa + ' px').padStart(10)
      + String(x.espaco + ' px').padStart(8)
      + String(x.cursoUtil + ' px').padStart(11)
      + String(x.proporcao).padStart(10)
      + (actual ? '   <<< HOJE' : ''));
  }

  console.log('\n' + '='.repeat(82));
  console.log(' AS REFERENCIAS');
  console.log('='.repeat(82));
  console.log('\n  a imagem do operador: o disco ocupa ~`55 %` do espaco,');
  console.log('  e o anel cresce nos `45 %` que sobram.');
  console.log('\n  o `radial` deles: `radius = unit * 0.21` e `extensionLimit = unit * 0.32`');
  console.log('  -> o curso e\' `32 %` do tamanho, e o raio da capa `21 %`');
  console.log('  -> **proporcao curso/raio = 1,52**');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
