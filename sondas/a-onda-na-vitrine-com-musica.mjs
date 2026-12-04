/**
 * language: JavaScript (ESM) — o `circular|onda` NA VITRINE, com musica
 * file: sondas/a-onda-na-vitrine-com-musica.mjs
 *
 * ===========================================================================
 * O QUE JA' ESTA' PROVADO (na sonda, sem musica)
 * ===========================================================================
 *     a AREA ............ `2` gradientes, `23.706 px`
 *     o GLOW ............ largura `10,3` (`3,6x` de `2,85`)
 *     o HALO ............ largura `4,1` (`1,45x`)
 *     o BASS BOOST ...... `+9,2 px` de raio de `bater: 0` a `bater: 1`
 *
 * ***Mas tudo isto foi medido com `cor: '#ffd200'` fixo e `bater: 0,4` fixo.***
 *
 * ===========================================================================
 * O QUE FALTA NO APP REAL
 * ===========================================================================
 *   1. a COR respeita o tema?  (o print do operador tinha a borda VERMELHA)
 *   2. o `bater` REAL chega ao desenho?
 *   3. ha' ERRO na consola?
 *
 * *E mede-se o raio maximo em `10` quadros — *se variar, o bass boost esta'
 * a tremer com a musica.*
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
  const r = { passos: [] };
  const dizer = (m) => r.passos.push(m);
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

  // ---- 1. a vitrine, o disco, o audio ----
  const v = document.querySelector('#vitrine');
  const aberta = () => (v ? (v.open === true || (!v.hasAttribute('hidden') && v.offsetWidth > 0)) : false);
  if (v && !aberta()) {
    const t = document.querySelector('#vitrine-toggle');
    if (t) { t.click(); await esperar(600); }
  }
  if (typeof globalThis.definirODisco === 'function') globalThis.definirODisco('redondo');

  const def = globalThis.definirOEqualizador;
  def({ ligado: true, estilo: 'circular', forma: 'onda', modo: 'continuo', corte: 'serra' });
  await esperar(500);

  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  if (audio) {
    audio.loop = true; audio.muted = false; audio.volume = 0.1;
    try { await audio.play(); } catch (e) { /* ignora */ }
  }
  await esperar(1500);

  const c = document.querySelector('#vitrine-visualizador');
  if (!c) { r.erro = 'sem canvas'; return r; }
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const cx = c.width / 2, cy = c.height / 2;

  const lerFaixa = () => {
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const px = img.data;
    let raioMax = 0, tinta = 0;
    let mr = 0, mg = 0, mb = 0, n = 0;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        if (px[i + 3] <= 32) continue;
        tinta++;
        const d = Math.hypot(x - cx, y - cy);
        if (d > raioMax) raioMax = d;
        mr += px[i]; mg += px[i + 1]; mb += px[i + 2]; n++;
      }
    }
    return {
      raioMax: +raioMax.toFixed(1),
      tinta,
      cor: n ? '#' + [mr / n, mg / n, mb / n].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('') : '-',
    };
  };

  const pref = (typeof globalThis.lerOEqualizador === 'function' ? globalThis.lerOEqualizador() : {}) || {};
  dizer('estilo ....... ' + pref.estilo + ' · forma ' + pref.forma + ' · corte ' + pref.corte);
  dizer('audio ........ ' + (audio ? (audio.paused ? 'PARADO' : 'a tocar') : 'ausente'));
  dizer('tema ......... ' + (document.body.dataset.tema || document.body.dataset.theme || '?'));

  // ---- 2. o raio em 10 quadros ----
  const raios = [];
  const tintas = [];
  let cor = '-';
  for (let k = 0; k < 10; k++) {
    const f = lerFaixa();
    raios.push(f.raioMax);
    tintas.push(f.tinta);
    cor = f.cor;
    await esperar(180);
  }

  dizer('');
  dizer('os raios em 10 quadros ... ' + raios.join('  '));
  dizer('o raio minimo / maximo .. ' + Math.min(...raios) + ' / ' + Math.max(...raios));
  dizer('a variacao .............. ' + (Math.max(...raios) - Math.min(...raios)).toFixed(1) + ' px');
  dizer('a cor media ............. ' + cor);
  dizer('a tinta media ........... ' + Math.round(tintas.reduce((a, b2) => a + b2, 0) / tintas.length));

  r.raioMin = Math.min(...raios);
  r.raioMax = Math.max(...raios);
  r.cor = cor;
  return r;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(74));
  console.log(' O `circular|onda` NA VITRINE — com musica a tocar');
  console.log('='.repeat(74));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 500));

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log();
  for (const p of v.passos) console.log('  ' + p);

  console.log('\n' + '='.repeat(74));
  console.log(' A LEITURA');
  console.log('='.repeat(74));
  const variacao = v.raioMax - v.raioMin;
  console.log('\n  a variacao do raio em 10 quadros .... ' + variacao.toFixed(1) + ' px');

  if (variacao > 2) {
    console.log('\n  >>> A ONDA TREME COM A MUSICA: *o raio mudou ' + variacao.toFixed(1)
      + ' px em 1,8 s.*');
  } else if (v.raioMax > 0) {
    console.log('\n  >>> A onda DESENHA mas o raio nao varia — *o `bater` pode estar a 0.*');
  } else {
    console.log('\n  >>> A onda NAO desenha na vitrine.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
