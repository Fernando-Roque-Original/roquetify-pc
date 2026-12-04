#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de APRESENTACAO
 * file: sondas/preparar-a-vitrine-para-ver.mjs
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ, e porque nao e' uma medicao
 * ===========================================================================
 * *O operador pediu: «reabra ele ai entao para eu ver».*
 *
 * **O app esta' aberto na janela dele** (`Roquetify — musica publica, do seu
 * jeito`, PID `14784`). *Esta sonda so' o POE NO SITIO CERTO para ele olhar:*
 *
 *   1. abre a vitrine
 *   2. poe o disco em `redondo`  — *em `capa` nao ha' efeitos, por decisao*
 *   3. liga o visualizador
 *   4. poe um dos estilos novos — o `segmentos`, que ele pediu e nao existia
 *   5. deixa um WAV sintetico a tocar  — *sem som alto, e SEM `muted`*
 *
 * **Nao mede nada e nao muda codigo.** *Devolve o estado para o operador saber
 * o que esta' a ver.*
 *
 * ---------------------------------------------------------------------------
 * O `muted = false` e' a licao da ronda anterior, escrita aqui
 * ---------------------------------------------------------------------------
 * *Um `<audio>` com `muted = true` NAO alimenta a `MediaElementSource` —* *o
 * grafo fica sem entrada e o visualizador desenha o silencio.* **Por isso
 * `volume` baixo, e nao mute.**
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(AQUI, '..');
const SAIDA = path.join(APP, 'backups', 'analise-visual');

const FUNCAO = `
async (parametros) => {
  const { estilo, forma, modo } = parametros;
  const r = { passos: [] };
  const dizer = (m) => r.passos.push(m);

  // =====================================================================
  // (1) ABRIR A VITRINE — *ler o estado ANTES, porque o botao ALTERNA*
  // =====================================================================
  const v = document.querySelector('#vitrine');
  const estaAberta = () => v
    ? (v.open === true || (!v.hasAttribute('hidden') && v.offsetWidth > 0))
    : false;

  r.abertaAntes = estaAberta();
  if (v && !r.abertaAntes) {
    const t = document.querySelector('#vitrine-toggle');
    if (t) { t.click(); await new Promise((k) => setTimeout(k, 700)); }
  }
  r.aberta = estaAberta();
  dizer('vitrine: ' + (r.aberta ? 'ABERTA' : 'fechada'));

  // =====================================================================
  // (2) O DISCO EM redondo — *em capa nao ha' efeitos, por decisao*
  // =====================================================================
  if (typeof globalThis.definirODisco === 'function') {
    globalThis.definirODisco('redondo');
    dizer('disco: redondo');
  }

  // =====================================================================
  // (3) LIGAR O VISUALIZADOR — *o dono e' #vtr-visual-ligar, e ALTERNA*
  // =====================================================================
  const lig = document.querySelector('#vtr-visual-ligar');
  if (lig) {
    if (lig.getAttribute('aria-pressed') !== 'true') { lig.click(); }
    await new Promise((k) => setTimeout(k, 500));
    dizer('visualizador: ' + (lig.getAttribute('aria-pressed') === 'true' ? 'LIGADO' : 'desligado'));
  }

  // =====================================================================
  // (4) O ESTILO — pelo caminho do app
  // =====================================================================
  const def = globalThis.definirOEqualizador;
  if (typeof def === 'function') {
    def({ ligado: true, estilo, forma, modo });
    await new Promise((k) => setTimeout(k, 500));
    const lido = typeof globalThis.lerOEqualizador === 'function'
      ? globalThis.lerOEqualizador() : null;
    dizer('estilo: ' + (lido ? lido.estilo : '?')
      + ' · forma: ' + (lido ? lido.forma : '?')
      + ' · modo: ' + (lido ? lido.modo : '?'));
    r.estado = lido;
  }

  // =====================================================================
  // (5) O AUDIO — *volume baixo, e NAO mute*
  // =====================================================================
  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  if (audio) {
    if (!audio.src || audio.src.length < 10) {
      // *gerar um WAV com ruido rosa + notas, como na sonda de musica*
      const taxa = 44100, seg = 12, n = taxa * seg;
      const buf = new ArrayBuffer(44 + n * 2);
      const dv = new DataView(buf);
      const txt = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
      txt(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); txt(8, 'WAVE');
      txt(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true);
      dv.setUint16(22, 1, true); dv.setUint32(24, taxa, true);
      dv.setUint32(28, taxa * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
      txt(36, 'data'); dv.setUint32(40, n * 2, true);

      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      let semente = 7919;
      const rnd = () => { semente = (semente * 1103515245 + 12345) & 0x7fffffff; return semente / 0x7fffffff * 2 - 1; };
      const rosa = () => {
        const w = rnd();
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520; b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
        const o = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
        b6 = w * 0.115926;
        return o * 0.11;
      };
      const notas = [110, 138.6, 164.8, 196, 220, 261.6, 329.6, 392];
      for (let i = 0; i < n; i++) {
        const t = i / taxa;
        const din = 0.55 + 0.45 * Math.sin(2 * Math.PI * t / 4);
        const k = Math.floor(t * 4);
        const f0 = notas[k % notas.length];
        const env = Math.exp(-3.5 * ((t * 4) - k));
        let tom = 0;
        for (let h = 1; h <= 5; h++) tom += (1 / h) * Math.sin(2 * Math.PI * f0 * h * t);
        const val = 0.28 * din * (tom * env * 0.5 + rosa());
        dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, val)) * 32767, true);
      }
      audio.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
      dizer('audio: WAV sintetico de 12 s gerado');
    }
    audio.loop = true;
    // *A licao: muted = true mata o espectro.*
    audio.muted = false;
    audio.volume = 0.08;
    try { await audio.play(); } catch (e) { dizer('play: ' + (e && e.name)); }
    await new Promise((k) => setTimeout(k, 900));
    dizer('audio: ' + (audio.paused ? 'PARADO' : 'a tocar')
      + ' · muted=' + audio.muted + ' · volume=' + audio.volume);
  }

  // =====================================================================
  // (6) O ESTADO FINAL — o que o operador esta' a ver
  // =====================================================================
  await new Promise((k) => setTimeout(k, 800));
  const no = globalThis.Roquetify && globalThis.Roquetify.__noDoVisualizador
    ? globalThis.Roquetify.__noDoVisualizador() : null;
  if (no && no.bandas) {
    const b = Array.from(no.bandas);
    const vivas = b.filter((x) => x > 8).length;
    dizer('espectro: ' + vivas + ' de ' + b.length + ' bandas vivas · max=' + Math.max(...b));
    r.bandasVivas = vivas;
  }

  const canvas = document.querySelector('#vitrine-visualizador');
  if (canvas) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let tinta = 0;
    for (let k = 3; k < img.data.length; k += 4) if (img.data[k] > 32) tinta++;
    dizer('canvas: ' + canvas.width + 'x' + canvas.height + ' · tinta=' + tinta);
    r.tinta = tinta;
  }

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
  return { ws, enviar, alvo };
}

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';
  const j = process.argv.indexOf('--estilo');
  const estilo = j >= 0 ? process.argv[j + 1] : 'segmentos';

  console.log('='.repeat(78));
  console.log(' A PREPARAR A VITRINE PARA O OPERADOR VER');
  console.log('='.repeat(78));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 70));
  await cdp.enviar('Runtime.enable');

  const expr = `(${FUNCAO})(${JSON.stringify({ estilo, forma: 'barras', modo: 'continuo' })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v) { console.log('  sem resultado'); try { cdp.ws.close(); } catch {} return; }

  console.log();
  for (const p of v.passos) console.log('  ' + p);

  // *um PNG para o registo*
  fs.mkdirSync(SAIDA, { recursive: true });
  try {
    const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    if (shot && shot.data) {
      const nome = 'VITRINE-a-correr-' + estilo + '.png';
      fs.writeFileSync(path.join(SAIDA, nome), Buffer.from(shot.data, 'base64'));
      console.log('\n  print gravado: backups/analise-visual/' + nome);
    }
  } catch (e) {
    console.log('\n  (captura falhou: ' + (e && e.message) + ')');
  }

  console.log('\n' + '='.repeat(78));
  console.log(' A JANELA ESTA ABERTA. Olhe o Roquetify.');
  console.log('='.repeat(78));
  console.log('\n  O que esta a ver:');
  console.log('    estilo ....... ' + estilo + ' (a barra de quadradinhos)');
  console.log('    disco ........ redondo, com efeitos');
  console.log('    audio ........ WAV sintetico a tocar, volume 8%');
  console.log('    espectro ..... ' + (v.bandasVivas ?? '?') + ' de 48 bandas vivas');
  console.log('    tinta ........ ' + (v.tinta ?? '?') + ' px no canvas');
  console.log('\n  Para experimentar outros estilos, no painel da vitrine:');
  console.log('    Estilo ...... Circular · Normal · Curva · Segmentos');
  console.log('    Forma ....... Barras · Onda');
  console.log('    Modo ........ Espelhado · Continuo');
  console.log('\n  NOTA: em disco «capa» nao ha efeitos — e a sua regra.');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
