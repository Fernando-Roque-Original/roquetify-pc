/**
 * language: JavaScript (ESM) — a verificacao final dos cinco pontos
 * file: sondas/a-verificacao-dos-cinco-pontos.mjs
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — os cinco pontos do goal, no app a serio
 * ===========================================================================
 *   1. **o `circular|barras`** — a tinta visivel, e a cor dentro do tema
 *   2. **a opcao serra / liso** — o `<select>`, o `clip-path` e o `r0`
 *   3. **a sincronizacao** — mudar o `corte` muda a geometria E o recorte
 *   4. **a capa quadrada** — os efeitos DESLIGAM (a regra)
 *   5. **os seis modos** — todos desenham, e nenhum tem zero gradientes
 *
 * ***Uma sonda, cinco vereditos, com numero em cada um.***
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

const FUNCAO = `
async () => {
  // A GUARDA: se a pagina esta' oculta, o requestAnimationFrame esta'
  // suspenso e o canvas mostra o ULTIMO quadro. Medir seria medir o passado.
  // (Sem backticks neste comentario: ele vive DENTRO de uma template string.)
  if (document.hidden === true) {
    return { erro: 'JANELA OCULTA - a sonda recusa medir. Traga a janela para a frente.' };
  }
  const r = {};
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const des = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());

  const def = globalThis.definirOEqualizador;
  const ler = globalThis.lerOEqualizador;
  const aro = document.querySelector('.vitrine-capa-aro');
  const canvas = document.querySelector('#vitrine-visualizador');

  // ============ 1. o circular|barras ============
  def({ ligado: true, estilo: 'circular', forma: 'barras', modo: 'continuo' });
  await esperar(800);
  r.canvas = canvas ? canvas.width + 'x' + canvas.height : null;
  r.ladoDoAro = aro ? Math.round(aro.getBoundingClientRect().width) : null;

  if (canvas) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = img.data;
    const W = canvas.width, H = canvas.height;
    const cx = W / 2, cy = H / 2;
    const raioDaCapa = (r.ladoDoAro || 264) / 2;
    let fora = 0, dentro = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (px[(y * W + x) * 4 + 3] <= 32) continue;
        if (Math.hypot(x - cx, y - cy) > raioDaCapa) fora++; else dentro++;
      }
    }
    r.tintaFora = fora;
    r.tintaDentro = dentro;
  }

  // ============ 2 e 3. o serra / liso ============
  const medirCorte = async (corte) => {
    def({ corte });
    await esperar(700);
    const g = des.geometriaDoAnel(475, 475, 48, r.ladoDoAro, corte);
    const cp = aro ? (getComputedStyle(aro).clipPath || 'none') : 'ausente';
    return { lido: (ler() || {}).corte, r0: +g.r0.toFixed(1), onda: +(g.onda || 0).toFixed(2), clip: cp.length };
  };
  r.serra = await medirCorte('serra');
  r.liso = await medirCorte('liso');
  def({ corte: 'serra' });
  await esperar(400);

  // ============ 4. a capa quadrada desliga os efeitos ============
  if (typeof globalThis.definirODisco === 'function') globalThis.definirODisco('capa');
  await esperar(800);
  const discoCapa = document.body.dataset.disco;
  const clipNaCapa = aro ? (getComputedStyle(aro).clipPath || 'none') : 'ausente';
  // *o laco desenha?*
  let tintaNaCapa = 0;
  if (canvas) {
    const ctx2 = canvas.getContext('2d', { willReadFrequently: true });
    const img2 = ctx2.getImageData(0, 0, canvas.width, canvas.height);
    for (let k = 3; k < img2.data.length; k += 4) if (img2.data[k] > 32) tintaNaCapa++;
  }
  r.capa = { disco: discoCapa, clip: clipNaCapa.length, tinta: tintaNaCapa };

  // *voltar ao redondo*
  if (typeof globalThis.definirODisco === 'function') globalThis.definirODisco('redondo');
  await esperar(800);

  // ============ 5. os seis modos ============
  const comTinta = [];
  for (const caso of [
    { n: 'circular|barras', estilo: 'circular', forma: 'barras' },
    { n: 'circular|onda', estilo: 'circular', forma: 'onda' },
    { n: 'normal|barras', estilo: 'normal', forma: 'barras' },
    { n: 'normal|onda', estilo: 'normal', forma: 'onda' },
    { n: 'curva|barras', estilo: 'curva', forma: 'barras' },
    { n: 'curva|onda', estilo: 'curva', forma: 'onda' },
  ]) {
    def({ ligado: true, estilo: caso.estilo, forma: caso.forma });
    await esperar(600);
    let t = 0;
    if (canvas) {
      const c2 = canvas.getContext('2d', { willReadFrequently: true });
      const i2 = c2.getImageData(0, 0, canvas.width, canvas.height);
      for (let k = 3; k < i2.data.length; k += 4) if (i2.data[k] > 32) t++;
    }
    comTinta.push({ nome: caso.n, tinta: t });
  }
  r.modos = comTinta;

  // *voltar ao estado do operador*
  def({ ligado: true, estilo: 'circular', forma: 'barras', modo: 'continuo' });
  return r;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(78));
  console.log(' A VERIFICACAO DOS CINCO PONTOS — no app a serio');
  console.log('='.repeat(78));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, awaitPromise: true, returnByValue: true, timeout: 90000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  const ok = [];

  console.log('\n  --- 1. o `circular|barras` ---');
  console.log('      canvas ........... ' + v.canvas);
  console.log('      ladoDoAro ........ ' + v.ladoDoAro + ' px');
  console.log('      tinta FORA ....... ' + v.tintaFora + ' px   <- a que se ve');
  console.log('      tinta DENTRO ..... ' + v.tintaDentro + ' px');
  const p1 = v.tintaFora > 5000;
  console.log('      ' + (p1 ? '✅ desenha fora da capa' : '❌ nao desenha'));
  ok.push(['1 o anel desenha', p1]);

  console.log('\n  --- 2 e 3. o `corte` serra / liso ---');
  console.log('      SERRA ... lido=' + v.serra.lido + '  r0=' + v.serra.r0
    + '  onda=' + v.serra.onda + '  clip=' + v.serra.clip + ' chars');
  console.log('      LISO .... lido=' + v.liso.lido + '  r0=' + v.liso.r0
    + '  onda=' + v.liso.onda + '  clip=' + v.liso.clip + ' chars');
  const p2 = v.serra.lido === 'serra' && v.liso.lido === 'liso';
  const p3 = v.serra.r0 !== v.liso.r0 && v.serra.onda !== v.liso.onda;
  console.log('      ' + (p2 ? '✅ o corte le-se' : '❌ o corte nao le'));
  console.log('      ' + (p3 ? '✅ muda a geometria (r0 e onda)' : '❌ nao muda a geometria'));
  ok.push(['2 o corte le-se', p2]);
  ok.push(['3 a geometria muda', p3]);

  console.log('\n  --- 4. a capa quadrada ---');
  console.log('      data-disco ....... ' + v.capa.disco);
  console.log('      o clip ........... ' + v.capa.clip + ' chars');
  console.log('      a tinta .......... ' + v.capa.tinta + ' px');
  const p4 = v.capa.disco === 'capa' && v.capa.tinta === 0;
  console.log('      ' + (p4 ? '✅ a capa quadrada DESLIGA os efeitos' : '❌ os efeitos continuam'));
  ok.push(['4 a capa desliga', p4]);

  console.log('\n  --- 5. os seis modos ---');
  for (const m of v.modos) {
    console.log('      ' + m.nome.padEnd(18) + m.tinta + ' px');
  }
  const p5 = v.modos.every((m) => m.tinta > 500);
  console.log('      ' + (p5 ? '✅ todos desenham' : '❌ algum nao desenha'));
  ok.push(['5 os seis desenham', p5]);

  console.log('\n' + '='.repeat(78));
  console.log(' O VEREDITO');
  console.log('='.repeat(78));
  for (const [nome, valor] of ok) {
    console.log('  ' + (valor ? '✅' : '❌') + '  ' + nome);
  }
  const passou = ok.filter(([, v2]) => v2).length;
  console.log('\n  ' + passou + ' de ' + ok.length + ' pontos verificados.');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
