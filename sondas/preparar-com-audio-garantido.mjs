/**
 * language: JavaScript (ESM) — o preparador, corrigido
 * file: sondas/preparar-com-audio-garantido.mjs
 *
 * ===========================================================================
 * O QUE ESTAVA MAL NO `preparar-a-vitrine-para-ver.mjs`
 * ===========================================================================
 *     audio: a tocar ┬À muted=false ┬À volume=0.08
 *     espectro: 0 de 48 bandas vivas ┬À max=0          <- *** ZERO ***
 *
 * ***O `preparar` DIZIA «a tocar» e o espectro estava a zero.***
 *
 * E o `porque-o-audio-de-teste-nao-arranca.mjs` mostrou que o audio **funciona**:
 *
 *     currentTime ... `11,54 -> 0,05`   <- *o WAV de 12 s DEU A VOLTA (o `loop`)*
 *     bytes ......... `max=93 nz=114`    <- *ha' sinal*
 *     bandas ........ `max=79 vivas=21`
 *
 * > ### ***«O `play()` resolveu na PRIMEIRA vez e o som so' arrancou quando eu
 * > ### o chamei outra vez. *O preparador media antes de o som existir.»***
 *
 * O QUE ESTE PREPARADOR FAZ DE DIFERENTE
 * --------------------------------------
 *   1. chama `play()` e **espera o `play()` resolver**
 *   2. verifica que o `currentTime` AVANCA (ou deu a volta)
 *   3. **espera que o espectro tenha sinal** — *ate' `3 s`, com 10 tentativas*
 *   4. so' entao mede
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const pag = lista.filter((t) => t.type === 'page');
  const alvo = pag.find((p) => (p.url || '').includes('41730')) || pag[0];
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

const EXPR = `(async () => {
  const r = { passos: [] };
  const dizer = (m) => r.passos.push(m);

  // ---- 1. abrir a vitrine (ler o estado ANTES) ----
  const v = document.querySelector('#vitrine');
  const estaAberta = () => (v ? (v.open === true || (!v.hasAttribute('hidden') && v.offsetWidth > 0)) : false);
  if (v && !estaAberta()) {
    const t = document.querySelector('#vitrine-toggle');
    if (t) { t.click(); await new Promise((k) => setTimeout(k, 600)); }
  }
  dizer('vitrine: ' + (estaAberta() ? 'ABERTA' : 'fechada'));

  // ---- 2. disco redondo + visualizador ligado ----
  if (typeof globalThis.definirODisco === 'function') globalThis.definirODisco('redondo');
  const lig = document.querySelector('#vtr-visual-ligar');
  if (lig && lig.getAttribute('aria-pressed') !== 'true') lig.click();
  await new Promise((k) => setTimeout(k, 500));

  // ---- 3. o estilo ----
  const def = globalThis.definirOEqualizador;
  if (typeof def === 'function') def({ ligado: true, estilo: 'circular', forma: 'barras', modo: 'continuo' });
  await new Promise((k) => setTimeout(k, 400));
  dizer('estilo: circular · barras · continuo');

  // ---- 4. o AUDIO, com o play a' vista ----
  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  if (!audio) { r.erro = 'sem <audio>'; return r; }

  if (!audio.src || audio.src.length < 10) {
    // *gerar o WAV*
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
    dizer('WAV de 12 s gerado');
  }
  audio.loop = true;
  audio.muted = false;
  audio.volume = 0.1;

  // *o play, e o erro a' vista*
  let playOk = null;
  try { await audio.play(); playOk = 'OK'; }
  catch (e) { playOk = 'FALHOU: ' + (e && e.name); }
  dizer('play(): ' + playOk);
  dizer('  paused=' + audio.paused + ' readyState=' + audio.readyState);

  // ---- 5. ESPERAR o espectro ter sinal (ate' 3 s) ----
  const R = globalThis.Roquetify || {};
  const fn = R.__noDoVisualizador;
  let vivas = 0, tentativas = 0;
  for (let k = 0; k < 10; k++) {
    tentativas++;
    const no = typeof fn === 'function' ? fn() : null;
    if (no && no.bandas) {
      const b = Array.from(no.bandas);
      vivas = b.filter((x) => x > 8).length;
      if (vivas > 0) break;
    }
    // *re-chamar o play — *na 1a vez pode ter sido rejeitado sem erro visivel*
    try { await audio.play(); } catch (e) { /* ignora */ }
    await new Promise((ok) => setTimeout(ok, 300));
  }
  dizer('espectro com sinal: ' + vivas + ' vivas (em ' + tentativas + ' tentativas)');

  // ---- 6. deixar desenhar ----
  await new Promise((k) => setTimeout(k, 600));

  const canvas = document.querySelector('#vitrine-visualizador');
  if (canvas) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let tinta = 0;
    for (let k = 3; k < img.data.length; k += 4) if (img.data[k] > 32) tinta++;
    dizer('canvas: ' + canvas.width + 'x' + canvas.height + ' ┬À tinta=' + tinta);
    r.tinta = tinta;
  }

  // ---- 7. o pulso ----
  const aro = document.querySelector('.vitrine-capa-aro');
  const p1 = aro ? Number.parseFloat(aro.style.getPropertyValue('--pulso') || '1') : 1;
  await new Promise((k) => setTimeout(k, 400));
  const p2 = aro ? Number.parseFloat(aro.style.getPropertyValue('--pulso') || '1') : 1;
  dizer('pulso: ' + p1.toFixed(4) + ' -> ' + p2.toFixed(4) + (Math.abs(p2 - p1) > 0.0005 ? '  (MUDA)' : '  (igual)'));

  r.vivas = vivas;
  return r;
})()`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';
  const fs = await import('node:fs');
  const path = await import('node:path');

  console.log('='.repeat(78));
  console.log(' PREPARAR COM AUDIO GARANTIDO — e o pulso medido');
  console.log('='.repeat(78));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v) {
    console.log('\n  [sem resultado]');
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }
  if (v.erro) {
    console.log('\n  [erro] ' + v.erro);
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log();
  for (const p of v.passos) console.log('  ' + p);

  // *o print*
  try {
    const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    if (shot && shot.data) {
      const SAIDA = path.resolve(process.cwd(), 'backups', 'analise-visual');
      fs.mkdirSync(SAIDA, { recursive: true });
      const nome = 'VITRINE-COM-AUDIO.png';
      fs.writeFileSync(path.join(SAIDA, nome), Buffer.from(shot.data, 'base64'));
      console.log('\n  print gravado: backups/analise-visual/' + nome);
    }
  } catch (e) {
    console.log('\n  (captura falhou: ' + (e && e.message) + ')');
  }

  console.log('\n' + '='.repeat(78));
  if (v.vivas > 0 && v.tinta > 0) {
    console.log('  >>> O AUDIO ARRANCOU e o anel DESENHA: ' + v.vivas + ' vivas, ' + v.tinta + ' px de tinta.');
  } else {
    console.log('  >>> Ainda sem sinal: ' + v.vivas + ' vivas, ' + v.tinta + ' px.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
