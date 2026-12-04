/**
 * language: JavaScript (ESM) — o stack do `circular|onda` NA VITRINE
 * file: sondas/o-stack-da-onda-na-vitrine.mjs
 *
 * ===========================================================================
 * PORQUE NA VITRINE, E NAO NO CANVAS DA SONDA
 * ===========================================================================
 * *A sonda `os-seis-modos-em-png.mjs` chama o `desenhar` — *mas a vitrine
 * chama o runtime, que chama o `desenhar` **e o `desenharOHalo`**.*
 *
 * ***E o print da vitrine mostra tracos radiais que a sonda nao reproduz.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — intercepta o `stroke` no canvas REAL
 * ===========================================================================
 * *Substitui o `stroke` do `ctx` da vitrine por um espiao temporario, espera
 * `600 ms`, repoe, e devolve:*
 *
 *     os tracos, com a largura, o alfa, o raio e o STACK
 *
 * *Abre a vitrine e poe o `circular|onda` antes de medir.*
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
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const r = { passos: [] };
  const dizer = (m) => r.passos.push(m);

  // *0. a visibilidade: sem ela o laco nao corre*
  dizer('visibilityState ... ' + document.visibilityState);

  // *1. abrir a vitrine e por o circular|onda*
  const v = document.querySelector('#vitrine');
  const aberta = () => (v ? (v.open === true || (!v.hasAttribute('hidden') && v.offsetWidth > 0)) : false);
  if (v && !aberta()) {
    const t = document.querySelector('#vitrine-toggle');
    if (t) { t.click(); await esperar(600); }
  }
  const def = globalThis.definirOEqualizador;
  if (typeof def === 'function') {
    def({ ligado: true, estilo: 'circular', forma: 'onda', modo: 'continuo', corte: 'serra' });
  }
  if (typeof globalThis.definirODisco === 'function') globalThis.definirODisco('redondo');
  await esperar(900);

  const c = document.querySelector('#vitrine-visualizador');
  if (!c) { r.erro = 'sem canvas'; return r; }
  dizer('canvas ....... ' + c.width + 'x' + c.height);
  dizer('disco ....... ' + document.body.dataset.disco);

  // *2. interceptar o stroke no canvas REAL*
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const tracos = [];
  const cx = c.width / 2, cy = c.height / 2;
  let raios = [];
  const strokeOriginal = ctx.stroke;
  const beginOriginal = ctx.beginPath;
  const moveOriginal = ctx.moveTo;
  const lineOriginal = ctx.lineTo;

  ctx.beginPath = function () { raios = []; return beginOriginal.call(ctx); };
  ctx.moveTo = function (x, y) { raios.push(Math.round(Math.hypot(x - cx, y - cy))); return moveOriginal.call(ctx, x, y); };
  ctx.lineTo = function (x, y) { raios.push(Math.round(Math.hypot(x - cx, y - cy))); return lineOriginal.call(ctx, x, y); };
  ctx.stroke = function (...a) {
    const util = raios.filter((x) => x > 0);
    tracos.push({
      largura: +ctx.lineWidth.toFixed(2),
      alfa: +ctx.globalAlpha.toFixed(2),
      raioMin: util.length ? Math.min(...util) : null,
      raioMax: util.length ? Math.max(...util) : null,
      pontos: util.length,
      stack: (new Error()).stack.split('\\n').slice(1, 3).join(' | '),
    });
    return strokeOriginal.call(ctx, ...a);
  };

  await esperar(700);

  // *3. repor*
  ctx.stroke = strokeOriginal;
  ctx.beginPath = beginOriginal;
  ctx.moveTo = moveOriginal;
  ctx.lineTo = lineOriginal;

  // *4. resumir: varias chamadas ao mesmo sitio*
  const porSitio = new Map();
  for (const t of tracos) {
    const chave = t.largura + ' @ a' + t.alfa + ' raio ' + t.raioMin + '..' + t.raioMax;
    if (!porSitio.has(chave)) porSitio.set(chave, { n: 0, stack: t.stack, pontos: t.pontos });
    porSitio.get(chave).n++;
  }
  r.tracos = [...porSitio.entries()].map(([k, x]) => ({ chave: k, ...x }));
  r.total = tracos.length;
  return r;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(80));
  console.log(' O STACK DO `circular|onda` NA VITRINE — quem desenha');
  console.log('='.repeat(80));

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
  console.log('\n  ' + v.total + ' `stroke` em 700 ms\n');
  for (const t of v.tracos) {
    console.log('  ' + t.chave + '   ×' + t.n + '   (' + t.pontos + ' pontos)');
    console.log('      ' + (t.stack || 'sem stack').slice(0, 140));
    console.log('');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
