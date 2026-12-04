#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda do RECORTE contra a CAPA
 * file: sondas/o-recorte-contra-a-capa-real.mjs
 *
 * ===========================================================================
 * O QUE O PRINT DA VITRINE MOSTROU
 * ===========================================================================
 * `VITRINE-a-correr-circular.png`: **a capa la', e do anel so' DUAS RISCAS
 * amarelas** no canto superior direito — *em cima do selo da capa.*
 *
 * *E o `preparar` mediu no canvas:* **`tinta = 44.964 px`** — *a tinta esta'
 * toda la'.* **Nao se ve.**
 *
 * ===========================================================================
 * AS DUAS HIPOTESES
 * ===========================================================================
 *   (A) **o `caminhoDaCapa` e' MAIOR que a capa visivel** — *o `evenodd`
 *       recorta um disco maior, e deixa passar uma faixa de tinta*
 *   (B) **o canvas e a capa nao estao alinhados** — *o canvas tem `475x475`,
 *       a capa tem outro tamanho*
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * *Na vitrine verdadeira:*
 *
 *     o tamanho do canvas ........ `width`, `height`, `getBoundingClientRect`
 *     o tamanho da CAPA .......... a `<img id="vitrine-capa">`
 *     o tamanho do RECORTE ....... o `caminhoDaCapa` do modulo
 *     o `clip-path` do CSS ....... o que o browser aplica a' capa
 *
 * ***E a tinta que esta' DENTRO do disco recortado*** — *deveria ser zero.*
 */
const FUNCAO = `
async (parametros) => {
  const { } = parametros;
  const r = { passos: [] };
  const dizer = (m) => r.passos.push(m);

  const canvas = document.querySelector('#vitrine-visualizador');
  const capa = document.querySelector('#vitrine-capa');
  if (!canvas) { r.erro = 'sem canvas'; return r; }

  const rc = canvas.getBoundingClientRect();
  dizer('canvas: ' + canvas.width + 'x' + canvas.height
    + '  rect: ' + Math.round(rc.width) + 'x' + Math.round(rc.height)
    + '  em (' + Math.round(rc.left) + ',' + Math.round(rc.top) + ')');

  if (capa) {
    const rp = capa.getBoundingClientRect();
    dizer('capa: ' + Math.round(rp.width) + 'x' + Math.round(rp.height)
      + '  em (' + Math.round(rp.left) + ',' + Math.round(rp.top) + ')');
    dizer('capa relativa ao canvas: dx=' + Math.round(rp.left - rc.left)
      + ' dy=' + Math.round(rp.top - rc.top));
    const estilo = getComputedStyle(capa);
    const clip = estilo.clipPath || 'none';
    dizer('clip-path da capa: ' + clip.slice(0, 60) + (clip.length > 60 ? '...' : ''));
    dizer('z-index da capa: ' + estilo.zIndex + '  posicao: ' + estilo.position);
  } else {
    dizer('capa: NAO ENCONTRADA');
  }

  // *o caminho do modulo*
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  if (typeof mod.caminhoDaCapa === 'function') {
    const c = mod.caminhoDaCapa(canvas.width, canvas.height, 0);
    dizer('caminhoDaCapa(0): ' + String(c.path).slice(0, 120));
  }

  // *a tinta DENTRO do disco — deveria ser zero*
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = img.data;
  const cx = canvas.width / 2, cy = canvas.height / 2;
  // *o raio do disco, como o caminhoDaCapa o define (98,5 % da altura)*
  const raioDoDisco = (canvas.height * 0.985) / 2;

  let dentro = 0, fora = 0;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const i = (y * canvas.width + x) * 4;
      if (px[i + 3] <= 32) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (d < raioDoDisco) dentro++; else fora++;
    }
  }
  dizer('');
  dizer('tinta FORA do disco ... ' + fora + ' px   <- a que se ve');
  dizer('tinta DENTRO do disco . ' + dentro + ' px  <- a que a capa tapa');
  dizer('raio do disco ......... ' + Math.round(raioDoDisco) + ' px');

  r.dentro = dentro;
  r.fora = fora;
  r.raioDoDisco = Math.round(raioDoDisco);
  return r;
}
`;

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

  console.log('='.repeat(80));
  console.log(' O RECORTE CONTRA A CAPA REAL — na vitrine');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})({})`, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v) { console.log('  sem resultado'); return; }
  if (v.erro) { console.log('  [erro] ' + v.erro); return; }

  console.log();
  for (const p of v.passos) console.log('  ' + p);

  console.log('\n' + '='.repeat(80));
  console.log(' LEITURA');
  console.log('='.repeat(80));

  if (v.dentro > v.fora * 0.1) {
    console.log('\n  >>> HA\' ' + v.dentro + ' px de tinta DENTRO do disco.');
    console.log('      *O recorte nao esta a apanhar tudo — *ou e\' maior que o disco');
    console.log('      visivel, ou o canvas e a capa nao coincidem.*');
  } else {
    console.log('\n  >>> A tinta esta\' toda FORA do disco (' + v.fora + ' px).');
    console.log('      *O recorte esta\' certo — *e o que nao se ve tem outra causa.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
