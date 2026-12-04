#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda do CANVAS contra o ARO
 * file: sondas/o-canvas-e-o-aro-tem-tamanhos-diferentes.mjs
 *
 * ===========================================================================
 * O DEFEITO, medido
 * ===========================================================================
 * `sondas/o-recorte-contra-a-capa-real.mjs`, na vitrine::
 *
 *     canvas ....... `475x475`   em `(72, 96)`
 *     capa ......... `389x389`   em `(115, 139)`
 *     capa relativa ao canvas: `dx=43 dy=43`
 *
 *     tinta FORA do disco .... `    0 px`   <- *nada se ve'*
 *     tinta DENTRO do disco .. `45.792 px`  <- *tudo debaixo da capa*
 *
 * ***O canvas desenha num `475`; a capa ocupa `389`.***
 *
 * ---------------------------------------------------------------------------
 * A CONTA QUE EXPLICA AS DUAS RISCAS
 * ---------------------------------------------------------------------------
 *     o canvas ............... `475`  -> raio `237,5`
 *     o disco do recorte ..... `475 * 0,985` -> raio `234`
 *     a capa real ............ `389`  -> raio `194,5`
 *
 * *As barras desenham entre `r0 = 33` e o tecto `234`.*
 * **O `clip(fora, 'evenodd')` apaga tudo abaixo de `234`.**
 * *Sobra a faixa entre `234` e `237,5` — **`3,5 px`**.*
 *
 * ***Sao exactamente as duas riscas amarelas do print.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * *Procura, no DOM verdadeiro, **quem tem o tamanho do aro** e **quem tem o
 * tamanho do disco** — *e compara com o canvas.*
 *
 *     `.vitrine-aro` · `.vitrine-disco` · `#vitrine-capa` · o pai do canvas
 *
 * *E o `padding`/`inset` que criam os `43 px` de diferenca.*
 */
const EXPR = `(async () => {
  const r = { elementos: [], passos: [] };
  const dizer = (m) => r.passos.push(m);

  const canvas = document.querySelector('#vitrine-visualizador');
  if (!canvas) { r.erro = 'sem canvas'; return r; }

  // *subir na arvore e medir cada antepassado*
  let el = canvas;
  let nivel = 0;
  while (el && nivel < 8) {
    const rc = el.getBoundingClientRect();
    const cs = el === canvas ? null : getComputedStyle(el);
    r.elementos.push({
      nivel,
      tag: el.tagName,
      id: el.id || '',
      classe: String(el.className || '').slice(0, 40),
      w: Math.round(rc.width),
      h: Math.round(rc.height),
      padding: cs ? cs.padding : '',
      inset: cs ? cs.inset : '',
      display: cs ? cs.display : '',
      boxSizing: cs ? cs.boxSizing : '',
      // *as variaveis CSS do aro, se existirem*
      varAro: cs ? (cs.getPropertyValue('--aro') || cs.getPropertyValue('--lado-do-aro') || '') : '',
    });
    el = el.parentElement;
    nivel++;
  }

  dizer('canvas interno: ' + canvas.width + 'x' + canvas.height);
  dizer('canvas externo: ' + Math.round(canvas.getBoundingClientRect().width) + 'px');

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

  console.log('='.repeat(84));
  console.log(' O CANVAS E O ARO TEM TAMANHOS DIFERENTES — a arvore do DOM');
  console.log('='.repeat(84));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v) { console.log('  sem resultado'); return; }
  if (v.erro) { console.log('  [erro] ' + v.erro); return; }

  for (const p of v.passos) console.log('  ' + p);

  console.log('\n  %-3s %-10s %-24s %7s %7s %-14s'
    .replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'nv'.padEnd(3) + 'tag'.padEnd(10) + 'id/classe'.padEnd(24)
    + 'w'.padStart(7) + 'h'.padStart(7) + 'padding'.padStart(15));
  console.log('  ' + '-'.repeat(74));

  for (const x of v.elementos) {
    const nome = x.id || x.classe || '(sem id)';
    console.log('  ' + String(x.nivel).padEnd(3)
      + x.tag.padEnd(10)
      + String(nome).slice(0, 23).padEnd(24)
      + String(x.w).padStart(7)
      + String(x.h).padStart(7)
      + String(x.padding || '-').padStart(15));
  }

  console.log('\n' + '='.repeat(84));
  console.log(' LEITURA');
  console.log('='.repeat(84));

  const canvas = v.elementos[0];
  const pai = v.elementos[1];
  if (canvas && pai) {
    console.log('\n  o canvas ................ ' + canvas.w + 'px');
    console.log('  o pai ................... ' + pai.w + 'px');
    if (pai.padding && pai.padding !== '0px') {
      console.log('  o padding do pai ........ ' + pai.padding + '   <- *os 43 px de cada lado*');
    }
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
