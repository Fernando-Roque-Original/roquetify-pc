#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de COMPARACAO
 * file: sondas/o-curva-barras-no-app-e-isolado.mjs
 *
 * ===========================================================================
 * O NUMERO QUE FALTA EXPLICAR
 * ===========================================================================
 * MEDIDO:
 *
 *     `curva|barras|espelhado`:
 *         canvas ISOLADO (480x480, criado pela sonda) .... ** 30.999 px **
 *         canvas DA VITRINE (370x370, o do app) .......... **  1.008 px **
 *
 *     `curva|barras|continuo`:
 *         isolado ........................................ ** 84.856 px **
 *         vitrine ........................................ **    698 px **
 *
 * ***Sessenta vezes menos.*** *E a diferencia de AREA explica `1,7x`, nao `60x`.*
 *
 * ===========================================================================
 * AS TRES HIPOTESES, e como se separam
 * ===========================================================================
 *   (a) `altura` DIFERENTE — *o app passa `370`, a sonda `480`*; *a curva
 *       escala com a altura, mas linearmente — `1,3x`, nao `60x`*
 *   (b) o `clip` do disco corta a curva — *no isolado `caminhoDaCapa` e' usado,
 *       e o mesmo acontece no app*
 *   (c) os `alturas` (o espectro) sao DIFERENTES — *a sonda usa um sintetico
 *       com picos fortes; o app usa o `AnalyserNode` a ler um WAV*
 *
 * **A (c) e' a mais provavel, e a que ninguem mediu ainda:** *o `curva|barras`
 * desenha uma MONTANHA — *e uma montanha de um sinal fraco e' uma montanha
 * baixa.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * Desenha **o mesmo desenho** nos dois sitios, com os **mesmos alturas**:
 *
 *   1. no canvas da vitrine (limpando-o a ele)
 *   2. num canvas novo de 370x370
 *   3. num canvas novo de 480x480
 *
 * *Se o (1) e o (2) derem o mesmo, o app nao tem defeito — e o 1.008 e' o
 * espectro real, fraco.*
 */
const FUNCAO = `
async (parametros) => {
  const { estilo, forma, modo, alturas } = parametros;
  const r = { casos: [] };

  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());

  const medirEm = (canvas, limpar) => {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (limpar) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); }
    mod.desenhar(ctx, {
      alturas, largura: canvas.width, altura: canvas.height,
      forma, estilo, fase: 0, cor: '#2fd45f',
      tocando: 1, continuo: modo === 'continuo',
      batida: 0, bater: 0, limpar: false,
    });
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let n = 0;
    for (let k = 3; k < img.data.length; k += 4) if (img.data[k] > 32) n++;
    return n;
  };

  // (1) no canvas DA VITRINE
  const v = document.querySelector('#vitrine-visualizador');
  if (v) {
    // *O clip do disco depende do caminhoDaCapa; a funcao nao o aplica
    // sozinha aqui — o desenhar faz.*
    r.casos.push({ onde: 'vitrine', w: v.width, h: v.height, tinta: medirEm(v, true) });
  }

  // (2) canvas novo do MESMO tamanho da vitrine
  const w2 = v ? v.width : 370;
  const a = document.createElement('canvas');
  a.width = w2; a.height = w2;
  document.body.appendChild(a);
  r.casos.push({ onde: 'novo ' + w2, w: w2, h: w2, tinta: medirEm(a, true) });
  a.remove();

  // (3) canvas novo de 480
  const b = document.createElement('canvas');
  b.width = 480; b.height = 480;
  document.body.appendChild(b);
  r.casos.push({ onde: 'novo 480', w: 480, h: 480, tinta: medirEm(b, true) });
  b.remove();

  return r;
}
`;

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
  const N = 36;

  console.log('='.repeat(84));
  console.log(' O CURVA|BARRAS NO APP E ISOLADO — mesmos alturas, tres canvas');
  console.log('='.repeat(84));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  // o sintetico de sempre, gerado AQUI e passado igual aos tres
  const alturas = Array.from({ length: N }, (_, k) => {
    const p = k / N;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });
  console.log('\n  sinal: sintetico (o mesmo das sondas de canvas isolado)');
  console.log('  bandas acima de +0,1: ' + alturas.filter((g) => (g - 0.5) * 2 > 0.1).length);

  for (const [estilo, forma, modo] of [
    ['curva', 'barras', 'espelhado'],
    ['curva', 'barras', 'continuo'],
    ['normal', 'barras', 'espelhado'],
    ['segmentos', 'barras', 'espelhado'],
  ]) {
    const expr = `(${FUNCAO})(${JSON.stringify({ estilo, forma, modo, alturas })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
    });
    const v = r.result.value;
    const rot = `${estilo}|${forma}|${modo}`;

    console.log('\n  ' + rot);
    if (!v) { console.log('    sem resultado'); continue; }
    for (const c of v.casos) {
      console.log('    ' + String(c.onde).padEnd(12)
        + String(c.w + 'x' + c.h).padEnd(10)
        + String(c.tinta).padStart(8) + ' px');
    }
    // comparar vitrine x novo do mesmo tamanho
    const vit = v.casos.find((c) => c.onde === 'vitrine');
    const novo = v.casos.find((c) => c.onde.startsWith('novo') && c.w === (vit && vit.w));
    if (vit && novo) {
      const razao = vit.tinta / Math.max(1, novo.tinta);
      console.log('    razao vitrine/novo do mesmo tamanho: ' + razao.toFixed(2)
        + (razao > 0.9 && razao < 1.1 ? '  <<< IGUAIS' : '  <<< DIFERENTES'));
    }
  }

  console.log('\n' + '='.repeat(84));
  console.log(' LEITURA');
  console.log('='.repeat(84));
  console.log('\n  Se a vitrine der o MESMO que o canvas novo do mesmo tamanho,');
  console.log('  o app nao tem defeito — e o numero baixo do app e o ESPECTRO');
  console.log('  real (um WAV fraco) a desenhar uma montanha baixa.');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
