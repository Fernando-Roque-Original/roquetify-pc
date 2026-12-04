#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de MEDICAO
 * file: sondas/o-perfil-do-raio-do-anel.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * O `curva|onda` desenha um **circulo com UMA protuberancia no topo** — *nao
 * uma curva.*
 *
 * *A soma de gaussianas devia dar uma silhueta ondulada ao longo de todo o
 * anel.* **Em vez disso ha' um pico e o resto liso.**
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * O RAIO de tinta em cada um de 360 angulos, e depois:
 *
 *   1. quantos angulos tem raio ACIMA do meio (a "corcunda")
 *   2. a distribuicao dos raios (histograma)
 *   3. o desvio padrao — *um anel liso tem desvio baixo; uma curva a serio
 *      tem desvio alto*
 *   4. quantas ONDAS a silhueta tem (mudancas de sinal em `r - medio`)
 *
 * **O numero que importa e' o (4):** *a referencia tem uma onda a cada
 * `16 px` de circunferencia — com raio `220`, isso da' `~86` ondas.*
 * *Se a nossa der `1` ou `2`, o desenho nao esta a somar gaussianas: esta' a
 * desenhar um pico.*
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = `
async (parametros) => {
  const { lado, n, alturas, desenharSrc, continuo } = parametros;
  const mod = await import(desenharSrc);

  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  mod.desenhar(ctx, {
    alturas, largura: lado, altura: lado,
    forma: 'onda', estilo: 'curva', fase: 0, cor: '#2fd45f',
    tocando: 1, continuo, batida: 0, bater: 0, limpar: true,
  });

  const img = ctx.getImageData(0, 0, lado, lado);
  const px = img.data;
  const cx = lado / 2, cy = lado / 2;

  // o raio MEDIO de tinta em cada angulo (nao o maximo: o maximo apanha o
  // brilho, e o brilho e' a mesma curva mais gorda)
  const soma = new Array(360).fill(0);
  const cont = new Array(360).fill(0);
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      if (px[(y * lado + x) * 4 + 3] <= 64) continue;
      const dx = x - cx, dy = y - cy;
      const r = Math.hypot(dx, dy);
      let a = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
      if (a < 0) a += 360;
      if (a >= 360) a -= 360;
      soma[a] += r;
      cont[a]++;
    }
  }

  const raios = [];
  for (let a = 0; a < 360; a++) {
    raios.push(cont[a] ? +(soma[a] / cont[a]).toFixed(2) : null);
  }
  return { raios, n };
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
  const LADO = 480, N = 36;

  console.log('='.repeat(80));
  console.log(' O PERFIL DO RAIO DO ANEL — curva | onda');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alturas = Array.from({ length: N }, (_, k) => {
    const p = k / N;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  for (const continuo of [false, true]) {
    const expr = `(${FUNCAO})(${JSON.stringify({
      lado: LADO, n: N, alturas, continuo,
      desenharSrc: './src/visualizador-desenho.mjs?bust=' + Date.now(),
    })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 30000,
    });
    const v = r.result.value;
    const rot = continuo ? 'continuo' : 'espelhado';

    console.log('\n' + '-'.repeat(80));
    console.log(' ' + rot);
    console.log('-'.repeat(80));

    if (v.erro) { console.log('  ERRO: ' + v.erro); continue; }

    const rr = v.raios.filter((x) => x !== null);
    if (!rr.length) { console.log('  sem tinta'); continue; }

    const min = Math.min(...rr), max = Math.max(...rr);
    const media = rr.reduce((a, b) => a + b, 0) / rr.length;
    const variancia = rr.reduce((a, b) => a + (b - media) ** 2, 0) / rr.length;
    const desvio = Math.sqrt(variancia);

    console.log(`  angulos com tinta ... ${rr.length} de 360`);
    console.log(`  raio min ............ ${min}`);
    console.log(`  raio max ............ ${max}`);
    console.log(`  raio medio .......... ${media.toFixed(2)}`);
    console.log(`  DESVIO PADRAO ....... ${desvio.toFixed(2)}`);

    // quantas ondas: mudancas de sinal de (r - media)
    let ondas = 0;
    let anterior = null;
    for (const x of v.raios) {
      if (x === null) continue;
      const s = x > media ? 1 : -1;
      if (anterior !== null && s !== anterior) ondas++;
      anterior = s;
    }
    console.log(`  ONDAS (mudancas de sinal) ${ondas}`);

    // o histograma do raio
    console.log('\n  histograma do raio:');
    const faixas = 6;
    const passo = (max - min) / faixas || 1;
    for (let f = 0; f < faixas; f++) {
      const a = min + f * passo;
      const b = a + passo;
      const k = v.raios.filter((x) => x !== null && x >= a && (f === faixas - 1 ? x <= b : x < b)).length;
      const barra = '#'.repeat(Math.round(k * 40 / rr.length));
      console.log(`    ${a.toFixed(1).padStart(6)}..${b.toFixed(1).padStart(6)}  ${String(k).padStart(3)} ${barra}`);
    }

    // a circunferencia e o que a referencia daria
    const circ = 2 * Math.PI * media;
    console.log(`\n  circunferencia ...... ${circ.toFixed(0)} px`);
    console.log(`  a referencia (onda a cada 16 px) daria ${Math.round(circ / 16)} ondas`);
  }

  console.log('\n' + '='.repeat(80));
  console.log(' LEITURA');
  console.log('='.repeat(80));
  console.log('\n  *Se as ONDAS forem 1 ou 2, o desenho nao esta a somar gaussianas:');
  console.log('   esta a desenhar UM pico e um circulo.*');
  console.log('  *Se o DESVIO for baixo em relacao a amplitude, idem.*');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
