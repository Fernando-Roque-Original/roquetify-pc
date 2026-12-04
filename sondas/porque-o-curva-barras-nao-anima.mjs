#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/porque-o-curva-barras-nao-anima.mjs
 *
 * ===========================================================================
 * O DEFEITO, medido com musica a serio
 * ===========================================================================
 * `sondas/as-16-com-musica-sintetica.mjs`, 6 amostras espacadas `90 ms`:
 *
 *     combinacao                    min     med     max   anima?
 *     curva|barras|espelhado       1008    1008    1008   ** NAO **
 *     curva|barras|continuo         698     698     698   ** NAO **
 *     as outras 14 ................ variam ..........      sim
 *
 * ***O `curva|barras` desenha sempre o mesmo numero — *logo nao le' o audio.***
 *
 * ===========================================================================
 * A PISTA
 * ===========================================================================
 * *O `desenharCurvaAgora` le' `alturas` e faz:*
 *
 *     const g = Math.max(0, Math.min(1, alturas[i])) * (tocando ? 1 : 0.35);
 *     valores.push((g - 0.5) * 2);
 *     ...
 *     let pico = 0;
 *     for (let p = 0; p <= 1.0001; p += 0.02) pico = Math.max(pico, Math.abs(nivel(p)));
 *     const escala = Math.max(0.35, pico);
 *     const t = nivel(p) / escala;
 *
 * *A `escala` normaliza o pico a `1`.* **Se o pico mudar mas a FORMA da curva
 * nao, o desenho fica igual.**
 *
 * **Mas `1008` identico em 6 amostras e' demais para «a forma nao mudou»** —
 * *o espectro de musica muda sempre um pouco.*
 *
 * ---------------------------------------------------------------------------
 * A OUTRA PISTA, e e' mais provavel: O `clip`
 * ---------------------------------------------------------------------------
 * *O `curva|barras` e' a unica combinacao que:*
 *
 *     1. usa `ctx.clip` com o `caminhoDaCapa`  (o `desenharCurva`, L~520)
 *     2. desenha num PAINEL rectangular (`0` a `largura`)
 *
 * **E o `clip` recorta pelo disco — *a `370x370` com o disco a ocupar `98%`,
 * sobra quase nada.*** *O que sobra pode ser uma faixa fixa que nao muda.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 *   1. os `alturas` que o app entrega — *mudam entre amostras?*
 *   2. a `escala` que o `desenharCurvaAgora` calcula
 *   3. a tinta COM e SEM o `clip`
 */
const FUNCAO = `
async (parametros) => {
  const { amostras } = parametros;
  const r = { passos: [], alturas: [], semClip: [] };
  const dizer = (m) => r.passos.push(m);

  const canvas = document.querySelector('#vitrine-visualizador');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const definidor = globalThis.definirOEqualizador;
  const definirDisco = globalThis.definirODisco;
  if (typeof definirDisco === 'function') definirDisco('redondo');
  definidor({ ligado: true, estilo: 'curva', forma: 'barras', modo: 'espelhado' });
  await new Promise((k) => setTimeout(k, 400));

  // =====================================================================
  // (1) os alturas que o APP entrega
  // =====================================================================
  // *O no' do visualizador tem os bytes; ler a cada amostra mostra se mudam.*
  const R = globalThis.Roquetify || {};
  const no = R.__noDoVisualizador;
  dizer('no do visualizador: ' + (no ? 'presente' : 'AUSENTE'));

  const medirTinta = () => {
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let n = 0;
    for (let k = 3; k < img.data.length; k += 4) if (img.data[k] > 32) n++;
    return n;
  };

  for (let k = 0; k < amostras; k++) {
    // *Ler as bandas, se estiverem acessiveis.*
    let bandas = null;
    if (no) {
      const b = no.bandas || no.bytes || no.dados;
      if (b && b.length) {
        let max = 0, nz = 0;
        for (const x of b) { if (x > max) max = x; if (x > 0) nz++; }
        bandas = { max, nz, len: b.length, soma: Array.from(b).reduce((a, c) => a + c, 0) };
      }
    }
    r.alturas.push({ tinta: medirTinta(), bandas });
    await new Promise((ok) => setTimeout(ok, 150));
  }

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

  console.log('='.repeat(80));
  console.log(' PORQUE O CURVA|BARRAS NAO ANIMA');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const expr = `(${FUNCAO})(${JSON.stringify({ amostras: 8 })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  for (const p of v.passos) console.log('  ' + p);

  console.log('\n  %-6s %8s %10s %8s %10s'
    .replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'n'.padEnd(6) + 'tinta'.padStart(8)
    + 'bandas.max'.padStart(12) + 'nz'.padStart(8) + 'soma'.padStart(12));
  console.log('  ' + '-'.repeat(48));

  for (let k = 0; k < v.alturas.length; k++) {
    const a = v.alturas[k];
    const b = a.bandas || {};
    console.log('  ' + String(k).padEnd(6)
      + String(a.tinta).padStart(8)
      + String(b.max ?? '-').padStart(12)
      + String(b.nz ?? '-').padStart(8)
      + String(b.soma ?? '-').padStart(12));
  }

  const tintas = v.alturas.map((a) => a.tinta);
  const soma = v.alturas.map((a) => (a.bandas ? a.bandas.soma : null));
  const mudouTinta = new Set(tintas).size > 1;
  const mudouBandas = soma.some((s) => s !== null) && new Set(soma).size > 1;

  console.log('\n' + '='.repeat(80));
  console.log(' LEITURA');
  console.log('='.repeat(80));
  console.log('  a tinta MUDA entre amostras? ' + (mudouTinta ? 'SIM' : 'NAO'));
  console.log('  as bandas MUDAM?             ' + (mudouBandas ? 'SIM' : 'NAO / inacessiveis'));

  if (!mudouTinta && !mudouBandas) {
    console.log('\n  >>> Nem a tinta nem as bandas mudam: *o laco pode nao estar a');
    console.log('      correr neste modo — *o `deveRodar` a recusar.*');
  } else if (!mudouTinta && mudouBandas) {
    console.log('\n  >>> As bandas mudam e a tinta nao: *o desenho nao le o audio,*');
    console.log('      ou o `clip` deixa passar sempre a mesma faixa.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
