#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de VERIFICACAO COM SINAL RICO
 * file: sondas/as-16-com-musica-sintetica.mjs
 *
 * ===========================================================================
 * PORQUE O WAV DE ANTES NAO SERVIA
 * ===========================================================================
 * MEDIDO em `o-curva-barras-no-app-e-isolado.mjs`: a vitrine desenha o MESMO
 * que um canvas novo (razao `1,00`). *Logo o app nao tem defeito — *o numero
 * baixo (`1.008 px`) era o ESPECTRO.*
 *
 * ***E o espectro era fraco porque o WAV era fraco:*** *um acorde de quatro
 * senoides puras.* *Um `AnalyserNode` a ler isso ve' 4 picos e nada entre
 * eles — *e todas as 36 bandas ficam quase a zero.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — musica, e nao um tom
 * ===========================================================================
 * Gera um WAV de `8 s` com o que a musica tem e um acorde nao tem:
 *
 *   1. **ruido rosa** — *energia em todas as bandas, com decaimento `1/f`*
 *   2. **envelope de notas** — *notas que entram e saem, para o espectro mexer*
 *   3. **harmonicos** — *cada nota com 5 parciais*
 *   4. **dinamica** — *um ciclo de `4 s` que sobe e desce*
 *
 * *O ruido rosa e' a parte que importa:* **da' sinal em TODAS as 36 bandas,**
 * *que e' exactamente o que faltava.*
 *
 * Depois: as 16 combinacoes, medidas ATE ESTABILIZAR — *e com o disco em
 * `redondo`, que e' a armadilha ja' paga.*
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = `
async (parametros) => {
  const { combinacoes } = parametros;
  const log = [];
  const dizer = (m) => log.push(m);

  const canvas = document.querySelector('#vitrine-visualizador');
  if (!canvas) return { erro: 'sem canvas', log };
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const definidor = globalThis.definirOEqualizador;
  const leitor = globalThis.lerOEqualizador;
  const definirDisco = globalThis.definirODisco;
  if (typeof definidor !== 'function') return { erro: 'sem definirOEqualizador', log };

  // =====================================================================
  // O DISCO EM redondo — a armadilha ja' paga
  // =====================================================================
  // *Em capa a guarda efeitosPermitidos para o laco, e nada desenha.*
  if (typeof definirDisco === 'function') definirDisco('redondo');
  definidor({ ligado: true });
  await new Promise((k) => setTimeout(k, 500));

  // =====================================================================
  // A MUSICA — ruido rosa + notas + harmonicos + dinamica
  // =====================================================================
  const taxa = 44100, seg = 8, n = taxa * seg;
  const buf = new ArrayBuffer(44 + n * 2);
  const dv = new DataView(buf);
  const txt = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  txt(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); txt(8, 'WAVE');
  txt(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true); dv.setUint32(24, taxa, true);
  dv.setUint32(28, taxa * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  txt(36, 'data'); dv.setUint32(40, n * 2, true);

  // *O ruido rosa pelo filtro de Voss-McCartney: o mais barato que da' 1/f.*
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  let semente = 7919;
  const rnd = () => {
    semente = (semente * 1103515245 + 12345) & 0x7fffffff;
    return semente / 0x7fffffff * 2 - 1;
  };
  const proximoRosa = () => {
    const branco = rnd();
    b0 = 0.99886 * b0 + branco * 0.0555179;
    b1 = 0.99332 * b1 + branco * 0.0750759;
    b2 = 0.96900 * b2 + branco * 0.1538520;
    b3 = 0.86650 * b3 + branco * 0.3104856;
    b4 = 0.55000 * b4 + branco * 0.5329522;
    b5 = -0.7616 * b5 - branco * 0.0168980;
    const rosa = b0 + b1 + b2 + b3 + b4 + b5 + b6 + branco * 0.5362;
    b6 = branco * 0.115926;
    return rosa * 0.11;
  };

  // *As notas: uma escala que entra e sai, 4 notas por segundo.*
  const notas = [110, 138.6, 164.8, 196, 220, 261.6, 329.6, 392];
  for (let i = 0; i < n; i++) {
    const t = i / taxa;
    // dinamica: um ciclo de 4 s
    const din = 0.55 + 0.45 * Math.sin(2 * Math.PI * t / 4);
    // a nota do instante, com envelope
    const k = Math.floor(t * 4);
    const f0 = notas[k % notas.length];
    const fase = (t * 4) - k;
    const env = Math.exp(-3.5 * fase);
    // harmonicos
    let tom = 0;
    for (let h = 1; h <= 5; h++) tom += (1 / h) * Math.sin(2 * Math.PI * f0 * h * t);
    const v = 0.28 * din * (tom * env * 0.5 + proximoRosa());
    dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true);
  }

  // tocar
  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  if (audio) {
    audio.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
    audio.loop = true;
    // ===================================================================
    // 2026-10-27 - NAO SILENCIAR: o muted = true MATA o espectro
    // ===================================================================
    // MEDIDO com a-prova-do-grafo-de-audio.mjs:
    //
    //     muted = true ..... analisador max=0   nz=0    <- zero
    //     muted = false .... analisador max=45  nz=30   <- sinal
    //
    // *Um audio com muted = true NAO alimenta a MediaElementSource.
    // O muted cala a saida - e o grafo fica sem entrada.*
    //
    // *As sondas punham muted = true para nao fazer barulho - e mataram
    // o espectro em todas as medicoes de audio desde a ronda 22.*
    //
    // > ### ***"Silenciei o sujeito e fui medir-lhe a voz."***
    //
    // Cura: volume baixo, e nao mute.
    // ===================================================================
    audio.muted = false;
    audio.volume = 0.01;
    try { await audio.play(); } catch (e) { dizer('play falhou: ' + (e && e.name)); }
    await new Promise((k) => setTimeout(k, 800));
    dizer('audio: paused=' + audio.paused + ' t=' + audio.currentTime.toFixed(1));
  }

  // =====================================================================
  // MEDIR ATE ESTABILIZAR
  // =====================================================================
  const medir = () => {
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = img.data;
    let tinta = 0, h = 0x811c9dc5;
    for (let k = 0; k < px.length; k += 4) {
      if (px[k + 3] > 32) tinta++;
      h ^= px[k] + (px[k + 1] << 3) + (px[k + 2] << 6) + px[k + 3];
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return { tinta, hash: h.toString(16) };
  };

  const amostrar = async (vezes = 6) => {
    const vals = [];
    for (let k = 0; k < vezes; k++) {
      vals.push(medir().tinta);
      await new Promise((ok) => setTimeout(ok, 90));
    }
    const min = Math.min(...vals), max = Math.max(...vals);
    const med = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    return { min, max, mediana: med, amostras: vals };
  };

  const resultados = [];
  for (const c of combinacoes) {
    definidor({ ligado: true, estilo: c.estilo, forma: c.forma, modo: c.modo });
    const lido = typeof leitor === 'function' ? leitor() : {};
    await new Promise((ok) => setTimeout(ok, 250));
    const m = await amostrar();
    resultados.push({ pedido: c.estilo + '|' + c.forma + '|' + c.modo, lidoEstilo: lido.estilo, ...m });
  }

  return { log, resultados, canvas: { w: canvas.width, h: canvas.height } };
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

  console.log('='.repeat(84));
  console.log(' AS 16 COM MUSICA SINTETICA — ruido rosa, notas, harmonicos, dinamica');
  console.log('='.repeat(84));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  // abrir a vitrine se estiver fechada (ler o estado ANTES)
  await cdp.enviar('Runtime.evaluate', {
    expression: `(async () => {
      const v = document.querySelector('#vitrine');
      const aberta = v ? (v.open === true || (!v.hasAttribute('hidden') && v.offsetWidth > 0)) : false;
      if (v && !aberta) {
        const t = document.querySelector('#vitrine-toggle');
        if (t) { t.click(); await new Promise((k) => setTimeout(k, 600)); }
      }
      return true;
    })()`,
    awaitPromise: true, returnByValue: true, timeout: 30000,
  });

  const combos = [];
  for (const estilo of ['normal', 'circular', 'curva', 'segmentos']) {
    for (const forma of ['barras', 'onda']) {
      for (const modo of ['espelhado', 'continuo']) {
        combos.push({ estilo, forma, modo });
      }
    }
  }

  const expr = `(${FUNCAO})(${JSON.stringify({ combinacoes: combos })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 180000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); try { cdp.ws.close(); } catch {} return; }

  if (v.log && v.log.length) {
    console.log('\n  --- a pagina diz ---');
    for (const l of v.log) console.log('    ' + l);
  }

  console.log('\n  canvas: ' + v.canvas.w + 'x' + v.canvas.h);
  console.log('\n  %-28s %10s %8s %8s %8s'
    .replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'combinacao'.padEnd(28) + 'lido.estilo'.padStart(13)
    + 'min'.padStart(8) + 'med'.padStart(8) + 'max'.padStart(8));
  console.log('  ' + '-'.repeat(74));

  let zero = 0;
  const hashes = new Set();
  for (const x of v.resultados) {
    if (!x.mediana) zero++;
    console.log('  ' + String(x.pedido).padEnd(28)
      + String(x.lidoEstilo).padStart(13)
      + String(x.min).padStart(8)
      + String(x.mediana).padStart(8)
      + String(x.max).padStart(8)
      + (!x.mediana ? '  <<< ZERO' : ''));
  }

  console.log('\n' + '='.repeat(84));
  console.log(' VEREDITO');
  console.log('='.repeat(84));
  console.log('  combinacoes a ZERO ... ' + zero + ' de ' + v.resultados.length);

  const vivas = v.resultados.filter((x) => x.mediana > 0);
  if (vivas.length) {
    const maior = vivas.reduce((a, b) => (b.mediana > a.mediana ? b : a));
    const menor = vivas.reduce((a, b) => (b.mediana < a.mediana ? b : a));
    console.log('  mais tinta .......... ' + maior.pedido + '  (' + maior.mediana + ' px)');
    console.log('  menos tinta ......... ' + menor.pedido + '  (' + menor.mediana + ' px)');
    console.log('  razao maior/menor ... ' + (maior.mediana / Math.max(1, menor.mediana)).toFixed(1) + 'x');
  }

  // as que variam com o tempo = a animar
  const animando = v.resultados.filter((x) => x.max > x.min);
  console.log('  a ANIMAR (max > min)  ' + animando.length + ' de ' + v.resultados.length);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
