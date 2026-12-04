/**
 * language: JavaScript (ESM) — sonda do FIO do CSS
 * file: sondas/o-fio-do-css.mjs
 *
 * ===========================================================================
 * O QUE AS SONDAS JA' DESCARTARAM
 * ===========================================================================
 *     `desenhar` com `barras` ..... `8.281 px` na faixa — *e' a BASE das 48
 *                                    barras, nao um fio ondulado*
 *     `desenharOHalo` ............. `9.656 px` — *mas o runtime ja' nao o chama
 *                                    para o `circular|barras` (L775-776)*
 *
 * ***Nem um nem outro produz ONDULACAO.*** *Ambos seguem as barras.*
 *
 * *E o print do operador tem um fio **verde, fino e ondulado** à volta da
 * capa — *muito mais nitido que uma coroa de bases de barras.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE — o que o CSS desenha à volta da capa
 * ===========================================================================
 * *Le^, no DOM verdadeiro:*
 *
 *     o `clip-path` do `.vitrine-capa-aro`
 *     o `border`, o `box-shadow`, o `outline`, o `filter` do aro e da capa
 *     o `background` de cada
 *     e o `::after` da `.vitrine-capa-area`
 *
 * ***E procura um `path()` com a formula do squiggle.***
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
  const r = { elementos: [] };
  const alvos = [
    ['.vitrine-capa-aro', document.querySelector('.vitrine-capa-aro')],
    ['#vitrine-capa', document.querySelector('#vitrine-capa')],
    ['.vitrine-capa-area', document.querySelector('.vitrine-capa-area')],
    ['.vitrine-disco', document.querySelector('.vitrine-disco')],
  ];

  for (const [nome, el] of alvos) {
    if (!el) { r.elementos.push({ nome, ausente: true }); continue; }
    const cs = getComputedStyle(el);
    r.elementos.push({
      nome,
      clipPath: (cs.clipPath || 'none').slice(0, 90),
      clipPathLen: (cs.clipPath || '').length,
      border: cs.border,
      borderRadius: cs.borderRadius,
      boxShadow: (cs.boxShadow || 'none').slice(0, 80),
      outline: cs.outline,
      filter: (cs.filter || 'none').slice(0, 80),
      background: (cs.backgroundImage || 'none').slice(0, 60),
      backgroundColour: cs.backgroundColor,
      ringWidth: cs.getPropertyValue('--ring') || cs.getPropertyValue('--w') || '',
    });
  }

  // o ::after da area
  const area = document.querySelector('.vitrine-capa-area');
  if (area) {
    const a = getComputedStyle(area, '::after');
    r.after = {
      content: a.content,
      width: a.width, height: a.height,
      background: a.backgroundColor,
      boxShadow: (a.boxShadow || 'none').slice(0, 70),
      top: a.top, left: a.left,
    };
  }

  // e o ::before do video / do aro
  const aro = document.querySelector('.vitrine-capa-aro');
  if (aro) {
    const b = getComputedStyle(aro, '::before');
    r.aroBefore = {
      content: b.content,
      width: b.width, height: b.height,
      background: b.backgroundColor,
      boxShadow: (b.boxShadow || 'none').slice(0, 70),
      border: b.border,
    };
    const c = getComputedStyle(aro, '::after');
    r.aroAfter = {
      content: c.content,
      width: c.width, height: c.height,
      background: c.backgroundColor,
      boxShadow: (c.boxShadow || 'none').slice(0, 70),
      border: c.border,
    };
  }

  return r;
})()`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(84));
  console.log(' O FIO DO CSS — o que o browser desenha à volta da capa');
  console.log('='.repeat(84));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, returnByValue: true, timeout: 20000,
  });
  const v = r.result.value;

  if (!v) {
    console.log('\n  [sem resultado]');
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  for (const e of v.elementos) {
    console.log('\n  --- ' + e.nome + ' ---');
    if (e.ausente) { console.log('      AUSENTE'); continue; }
    console.log('      clip-path .......... ' + e.clipPath + (e.clipPathLen > 90 ? '  (' + e.clipPathLen + ' chars)' : ''));
    console.log('      border ............. ' + e.border);
    console.log('      border-radius ...... ' + e.borderRadius);
    console.log('      box-shadow ......... ' + e.boxShadow);
    console.log('      outline ............ ' + e.outline);
    console.log('      filter ............. ' + e.filter);
    console.log('      background-image ... ' + e.background);
    console.log('      background-color ... ' + e.backgroundColour);
  }

  if (v.after) {
    console.log('\n  --- .vitrine-capa-area::after ---');
    console.log('      content ....... ' + v.after.content);
    console.log('      tamanho ....... ' + v.after.width + ' x ' + v.after.height);
    console.log('      background .... ' + v.after.background);
    console.log('      box-shadow .... ' + v.after.boxShadow);
    console.log('      posicao ....... top ' + v.after.top + ' left ' + v.after.left);
  }
  if (v.aroBefore) {
    console.log('\n  --- .vitrine-capa-aro::before ---');
    console.log('      content ....... ' + v.aroBefore.content);
    console.log('      tamanho ....... ' + v.aroBefore.width + ' x ' + v.aroBefore.height);
    console.log('      background .... ' + v.aroBefore.background);
    console.log('      box-shadow .... ' + v.aroBefore.boxShadow);
    console.log('      border ........ ' + v.aroBefore.border);
  }
  if (v.aroAfter) {
    console.log('\n  --- .vitrine-capa-aro::after ---');
    console.log('      content ....... ' + v.aroAfter.content);
    console.log('      tamanho ....... ' + v.aroAfter.width + ' x ' + v.aroAfter.height);
    console.log('      background .... ' + v.aroAfter.background);
    console.log('      box-shadow .... ' + v.aroAfter.boxShadow);
    console.log('      border ........ ' + v.aroAfter.border);
  }

  console.log('\n' + '='.repeat(84));
  console.log(' LEITURA');
  console.log('='.repeat(84));
  const aro = v.elementos.find((e) => e.nome === '.vitrine-capa-aro');
  if (aro && aro.clipPath !== 'none' && aro.clipPathLen > 200) {
    console.log('\n  >>> O ARO TEM UM `clip-path` LONGO (' + aro.clipPathLen + ' chars).');
    console.log('      *E o `caminhoDaCapa` do `app.js` — *a formula do squiggle em `path()`.*');
    console.log('      **E\' ESSE o fio verde do print:** *a borda da capa recortada numa onda.*');
  } else {
    console.log('\n  >>> O aro nao tem `clip-path` com a onda — *o fio vem de outro sitio.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
