#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de MEDICAO
 * file: sondas/o-anel-com-tres-sinais.mjs
 *
 * ===========================================================================
 * A PERGUNTA, e ela e' de metodo
 * ===========================================================================
 * MEDIDO: o `curva|onda` tem **8 ondas** de raio, e a referencia (onda a cada
 * `16 px` numa circunferencia de `1344`) daria **84**.
 *
 * *Antes de acusar o desenho, tem de se saber se o DESENHO e' pobre ou se o
 * SINAL e' pobre.*
 *
 * ---------------------------------------------------------------------------
 * A CONTA DO SINAL, feita a mao, com o sinal sintetico de sempre:
 * ---------------------------------------------------------------------------
 *     bandas com valor > +0,1 ..... ** 11 **
 *     bandas com valor < −0,1 ..... 15
 *     bandas quase ZERO ........... 10
 *
 * ***So' 11 bandas levantam o raio.*** *Somar gaussianas sobre 11 picos da'
 * ~8 ondas — *e e' o que a sonda mediu.*
 *
 * > ### ***"Um sinal de 11 picos desenha 8 ondas. *Nao se pode pedir 84 a um
 * > ### sinal que so' tem 11."***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — tres sinais, o MESMO desenho
 * ===========================================================================
 *   1. `graves` ..... o sintetico de sempre (11 bandas acima de +0,1)
 *   2. `alternado` .. picos e vales em todas as 36 bandas (36 picos)
 *   3. `ruido` ...... pseudo-aleatorio reproducivel (30+ picos)
 *
 * **Se o desenho responder ao `alternado` com 30+ ondas, ele esta' certo e o
 * problema era o sinal.** *Se continuar com 8, o defeito e' do desenho.*
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = `
async (parametros) => {
  const { lado, alturas, desenharSrc } = parametros;
  const mod = await import(desenharSrc);

  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  mod.desenhar(ctx, {
    alturas, largura: lado, altura: lado,
    forma: 'onda', estilo: 'curva', fase: 0, cor: '#2fd45f',
    tocando: 1, continuo: false, batida: 0, bater: 0, limpar: true,
  });

  const img = ctx.getImageData(0, 0, lado, lado);
  const px = img.data;
  const cx = lado / 2, cy = lado / 2;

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
  for (let a = 0; a < 360; a++) raios.push(cont[a] ? soma[a] / cont[a] : null);
  return { raios };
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

function ondasDe(raios) {
  const rr = raios.filter((x) => x !== null);
  const media = rr.reduce((a, b) => a + b, 0) / rr.length;
  let ondas = 0, anterior = null;
  for (const x of raios) {
    if (x === null) continue;
    const s = x > media ? 1 : -1;
    if (anterior !== null && s !== anterior) ondas++;
    anterior = s;
  }
  const min = Math.min(...rr), max = Math.max(...rr);
  const desvio = Math.sqrt(rr.reduce((a, b) => a + (b - media) ** 2, 0) / rr.length);
  return { ondas, min: +min.toFixed(1), max: +max.toFixed(1), media: +media.toFixed(1), desvio: +desvio.toFixed(2) };
}

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';
  const LADO = 480, N = 36;

  console.log('='.repeat(80));
  console.log(' O ANEL DA CURVA COM TRES SINAIS — o desenho e o dado');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  // 1. graves (o de sempre)
  const graves = Array.from({ length: N }, (_, k) => {
    const p = k / N;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  // 2. alternado — pico em todas as bandas pares
  const alternado = Array.from({ length: N }, (_, k) => (k % 2 === 0 ? 0.95 : 0.05));

  // 3. ruido reproducivel (LCG)
  let semente = 12345;
  const rnd = () => { semente = (semente * 1103515245 + 12345) & 0x7fffffff; return semente / 0x7fffffff; };
  const ruido = Array.from({ length: N }, () => 0.05 + 0.9 * rnd());

  const sinais = [['graves', graves], ['alternado', alternado], ['ruido', ruido]];

  console.log('\n  %-12s %10s %10s %10s'
    .replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'sinal'.padEnd(12) + 'picos'.padStart(10)
    + 'ondas'.padStart(10) + 'desvio'.padStart(10));
  console.log('  ' + '-'.repeat(56));

  for (const [nome, alturas] of sinais) {
    // quantas bandas estao acima de +0,1 no valor normalizado
    const vals = alturas.map((g) => (g - 0.5) * 2);
    const picos = vals.filter((v) => v > 0.1).length;

    const expr = `(${FUNCAO})(${JSON.stringify({
      lado: LADO, alturas,
      desenharSrc: './src/visualizador-desenho.mjs?bust=' + Date.now(),
    })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 30000,
    });
    const v = r.result.value;
    if (v.erro) { console.log(`  ${nome}: ERRO ${v.erro}`); continue; }

    const m = ondasDe(v.raios);
    console.log('  ' + nome.padEnd(12)
      + String(picos).padStart(10)
      + String(m.ondas).padStart(10)
      + String(m.desvio).padStart(10)
      + `   raio ${m.min}..${m.max}`);
  }

  console.log('\n' + '='.repeat(80));
  console.log(' LEITURA');
  console.log('='.repeat(80));
  console.log('\n  *Se o `alternado` der MUITO mais ondas que o `graves`, o desenho');
  console.log('   esta certo e o `graves` e que e pobre.*');
  console.log('  *Se os tres derem ~8, o defeito e do DESENHO.*');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
