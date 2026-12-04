#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/o-curva-barras-le-o-audio.mjs
 *
 * ===========================================================================
 * O DEFEITO
 * ===========================================================================
 * `curva|barras` fica em `1008` px em 8 amostras ao longo de `1,2 s`, *com
 * musica a tocar* — *e as outras 14 combinacoes variam.*
 *
 * ===========================================================================
 * O QUE APRENDI ANTES
 * ===========================================================================
 *   - `window.Roquetify.__noDoVisualizador` e' uma **FUNCAO** que devolve o no'
 *     (*`app.js` L12152: `__noDoVisualizador: () => visualizadorNo`*)
 *   - chamada, da' o objeto com `ctx`, `analisador`, `bytes`, etc.
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 *   1. o no' devolvido pela funcao — *as chaves e os tipos*
 *   2. as BANDAS ao longo do tempo — *mudam?*
 *   3. a tinta, ao mesmo tempo — *muda?*
 *   4. o `alturas` que o `desenhar` receberia, reconstruido das bandas
 *
 * *A pergunta e': o `curva|barras` nao muda porque as bandas nao mudam, ou
 * porque o desenho nao as le'?*
 */
const EXPR = `(async () => {
  const r = { passos: [], chaves: [], amostras: [] };
  const dizer = (m) => r.passos.push(m);

  const R = globalThis.Roquetify || {};
  const fn = R.__noDoVisualizador;
  if (typeof fn !== 'function') { r.erro = '__noDoVisualizador nao e funcao'; return r; }

  const no = fn();
  if (!no) { r.erro = 'a funcao devolveu vazio'; return r; }

  r.tipo = typeof no;
  for (const k of Object.keys(no)) {
    let v;
    try { v = no[k]; } catch { v = undefined; }
    const t = v === null ? 'null'
      : (v === undefined ? 'undefined'
        : (Array.isArray(v) ? 'array[' + v.length + ']'
          : (ArrayBuffer.isView(v) ? v.constructor.name + '[' + v.length + ']'
            : typeof v)));
    r.chaves.push({ k, t });
  }

  // *por o estilo e o disco*
  const definidor = globalThis.definirOEqualizador;
  const definirDisco = globalThis.definirODisco;
  if (typeof definirDisco === 'function') definirDisco('redondo');
  definidor({ ligado: true, estilo: 'curva', forma: 'barras', modo: 'espelhado' });
  await new Promise((k) => setTimeout(k, 400));

  const canvas = document.querySelector('#vitrine-visualizador');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const medirTinta = () => {
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let n = 0;
    for (let k = 3; k < img.data.length; k += 4) if (img.data[k] > 32) n++;
    return n;
  };

  // *as bandas: procurar o buffer certo*
  const lerBandas = () => {
    const n2 = fn();
    if (!n2) return null;
    for (const k of Object.keys(n2)) {
      let v;
      try { v = n2[k]; } catch { continue; }
      if (v && typeof v === 'object' && typeof v.length === 'number'
          && v.length >= 8 && v.length <= 128) {
        let max = 0, nz = 0, soma = 0;
        for (const x of v) { if (x > max) max = x; if (x > 0) nz++; soma += x; }
        return { chave: k, len: v.length, max, nz, soma: Math.round(soma) };
      }
    }
    return null;
  };

  for (let k = 0; k < 10; k++) {
    r.amostras.push({ t: k, bandas: lerBandas(), tinta: medirTinta() });
    await new Promise((ok) => setTimeout(ok, 140));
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
  console.log(' O CURVA|BARRAS LE O AUDIO? — as bandas e a tinta, ao mesmo tempo');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v) { console.log('  sem resultado'); return; }
  if (v.erro) { console.log('  [erro] ' + v.erro + ' (tipo ' + v.tipo + ')'); return; }

  for (const p of v.passos) console.log('  ' + p);

  console.log('\n  --- o no devolvido ---');
  for (const c of v.chaves) {
    console.log('    ' + String(c.k).padEnd(28) + c.t);
  }

  console.log('\n  --- as 10 amostras ---');
  console.log('  ' + 'n'.padEnd(4) + 'bandas'.padEnd(14) + 'max'.padStart(6)
    + 'nz'.padStart(5) + 'soma'.padStart(10) + 'tinta'.padStart(8));
  console.log('  ' + '-'.repeat(46));

  for (const a of v.amostras) {
    const b = a.bandas;
    console.log('  ' + String(a.t).padEnd(4)
      + String(b ? b.chave : '-').padEnd(14)
      + String(b ? b.max : '-').padStart(6)
      + String(b ? b.nz : '-').padStart(5)
      + String(b ? b.soma : '-').padStart(10)
      + String(a.tinta).padStart(8));
  }

  const somas = v.amostras.map((a) => (a.bandas ? a.bandas.soma : null)).filter((x) => x !== null);
  const tintas = v.amostras.map((a) => a.tinta);
  const bandasMudam = new Set(somas).size > 1;
  const tintaMuda = new Set(tintas).size > 1;

  console.log('\n' + '='.repeat(80));
  console.log(' VEREDITO');
  console.log('='.repeat(80));
  console.log('  as BANDAS mudam .... ' + (bandasMudam ? 'SIM' : 'NAO' + (somas.length ? '' : ' (inacessiveis)')));
  console.log('  a TINTA muda ....... ' + (tintaMuda ? 'SIM' : 'NAO'));

  if (bandasMudam && !tintaMuda) {
    console.log('\n  >>> O AUDIO CHEGA e o DESENHO NAO MUDA.');
    console.log('      *O defeito esta no `desenharCurva` — *provavelmente a `escala`.');
  } else if (!bandasMudam) {
    console.log('\n  >>> As bandas nao mudam — *o audio nao esta a chegar ao analisador.*');
  } else {
    console.log('\n  >>> Os dois mudam. *Este estilo nao tem defeito aqui.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
