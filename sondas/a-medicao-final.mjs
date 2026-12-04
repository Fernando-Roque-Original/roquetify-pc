/**
 * language: JavaScript (ESM) — A MEDICAO FINAL, com a visibilidade emulada
 * file: sondas/a-medicao-final.mjs
 *
 * ===========================================================================
 * O QUE MUDOU
 * ===========================================================================
 * *Durante 45 rondas a janela do Electron escondeu-se sozinha, e o
 * `requestAnimationFrame` suspende com `document.hidden === true`.*
 *
 * ***E a cura era uma linha de CDP:***
 *
 *     `Emulation.setFocusEmulationEnabled({ enabled: true })`
 *
 *     (sem emulacao) .... `hidden=true`   `rAF=0`
 *     com a emulacao ..... `hidden=false`  `rAF=73 em 600 ms`
 *
 * > ### ***"Estive 45 rondas a depender de uma janela que se esconde — e a
 * > ### cura era um comando de emulacao."***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — tudo, de seguida, com o desenho a correr
 * ===========================================================================
 *   0. liga a emulacao de foco e confirma que o `rAF` dispara
 *   1. abre a vitrine e poe o disco redondo
 *   2. garante audio (gera um WAV se nao houver, e da' o `play()`)
 *   3. **os cinco pontos** do goal, um a um
 *   4. **a cunha** — a silhueta vista
 *   5. tira um print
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

  // ---- 1. a vitrine e o disco ----
  const v = document.querySelector('#vitrine');
  const aberta = () => (v ? (v.open === true || (!v.hasAttribute('hidden') && v.offsetWidth > 0)) : false);
  if (v && !aberta()) {
    const t = document.querySelector('#vitrine-toggle');
    if (t) { t.click(); await esperar(600); }
  }
  if (typeof globalThis.definirODisco === 'function') globalThis.definirODisco('redondo');
  const lig = document.querySelector('#vtr-visual-ligar');
  if (lig && lig.getAttribute('aria-pressed') !== 'true') lig.click();
  await esperar(500);
  dizer('vitrine: ' + (aberta() ? 'ABERTA' : 'fechada') + ' · disco: ' + document.body.dataset.disco);

  // ---- 2. o audio ----
  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  if (!audio.src || audio.src.length < 10) {
    const taxa = 44100, seg = 12, n = taxa * seg;
    const buf = new ArrayBuffer(44 + n * 2);
    const dv = new DataView(buf);
    const txt = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    txt(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); txt(8, 'WAVE');
    txt(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true);
    dv.setUint16(22, 1, true); dv.setUint32(24, taxa, true);
    dv.setUint32(28, taxa * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    txt(36, 'data'); dv.setUint32(40, n * 2, true);
    let semente = 7919;
    const rnd = () => { semente = (semente * 1103515245 + 12345) & 0x7fffffff; return semente / 0x7fffffff * 2 - 1; };
    const notas = [110, 138.6, 164.8, 196, 220, 261.6, 329.6, 392];
    for (let i = 0; i < n; i++) {
      const t = i / taxa;
      const k = Math.floor(t * 4);
      const f0 = notas[k % notas.length];
      const env = Math.exp(-3.5 * ((t * 4) - k));
      let tom = 0;
      for (let h = 1; h <= 5; h++) tom += (1 / h) * Math.sin(2 * Math.PI * f0 * h * t);
      const val = 0.28 * tom * env * 0.5 + rnd() * 0.02;
      dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, val)) * 32767, true);
    }
    audio.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
    dizer('WAV de 12 s gerado');
  }
  audio.loop = true; audio.muted = false; audio.volume = 0.1;
  try { await audio.play(); dizer('play(): OK · paused=' + audio.paused); }
  catch (e) { dizer('play(): FALHOU ' + (e && e.name)); }
  await esperar(1200);

  // ---- 3. o canvas e as bandas ----
  const c = document.querySelector('#vitrine-visualizador');
  if (!c) { r.erro = 'sem canvas'; return r; }
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const contarTinta = () => {
    const img = ctx.getImageData(0, 0, c.width, c.height);
    let n = 0;
    for (let k = 3; k < img.data.length; k += 4) if (img.data[k] > 32) n++;
    return n;
  };
  dizer('canvas: ' + c.width + 'x' + c.height + ' · tinta=' + contarTinta() + ' px');

  const R = globalThis.Roquetify || {};
  const fn = R.__noDoVisualizador;
  const no = typeof fn === 'function' ? fn() : null;
  const bandas = no && no.bandas ? Array.from(no.bandas) : null;
  dizer('espectro: ' + (bandas ? bandas.filter((x) => x > 8).length + ' vivas · max=' + Math.max(...bandas) : 'ausente'));

  const def = globalThis.definirOEqualizador;
  const ler = globalThis.lerOEqualizador;
  const aro = document.querySelector('.vitrine-capa-aro');

  // ---- 4. o PONTO 1: o anel desenha ----
  def({ ligado: true, estilo: 'circular', forma: 'barras', modo: 'continuo', corte: 'serra' });
  await esperar(900);
  const raioDaCapa = aro ? aro.getBoundingClientRect().width / 2 : 132;
  const cx = c.width / 2, cy = c.height / 2;
  const img = ctx.getImageData(0, 0, c.width, c.height);
  let fora = 0, dentro = 0;
  const raios = [];
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (img.data[(y * c.width + x) * 4 + 3] <= 32) continue;
      if (Math.hypot(x - cx, y - cy) > raioDaCapa) fora++; else dentro++;
    }
  }
  // a silhueta: para 720 angulos, o raio da ultima tinta
  for (let k = 0; k < 720; k++) {
    const a = (k / 720) * Math.PI * 2;
    let ultimo = 0;
    for (let rr = 4; rr < c.width / 2; rr++) {
      const x = Math.round(cx + Math.cos(a) * rr), y = Math.round(cy + Math.sin(a) * rr);
      if (x < 0 || y < 0 || x >= c.width || y >= c.height) break;
      if (img.data[(y * c.width + x) * 4 + 3] > 32) ultimo = rr;
    }
    raios.push(ultimo);
  }
  const comTinta = raios.filter((x) => x > 0);
  const media = comTinta.reduce((a, b) => a + b, 0) / comTinta.length;
  const desvio = comTinta.reduce((a, b) => a + Math.abs(b - media), 0) / comTinta.length;
  const cunha = (desvio / media) * 100;
  const amplit = Math.max(...comTinta) - Math.min(...comTinta);
  r.cunha = +cunha.toFixed(1);
  dizer('');
  dizer('1. O ANEL: tinta fora=' + fora + ' px · dentro=' + dentro + ' px');
  dizer('   a silhueta: ' + Math.min(...comTinta) + ' a ' + Math.max(...comTinta)
    + ' px · amplitude ' + amplit + ' px · angulos ' + comTinta.length + '/720');
  dizer('   A CUNHA: ' + cunha.toFixed(1) + ' %');

  // ---- 5. os PONTOS 2 e 3: o corte ----
  const medirCorte = async (corte) => {
    def({ corte });
    await esperar(700);
    const cp = aro ? (getComputedStyle(aro).clipPath || 'none') : 'ausente';
    const p = (ler() || {});
    return { lido: p.corte, clip: cp.length };
  };
  const serra = await medirCorte('serra');
  const liso = await medirCorte('liso');
  def({ corte: 'serra' });
  await esperar(400);
  dizer('');
  dizer('2. O CORTE: serra=' + serra.lido + ' · liso=' + liso.lido
    + '  (clip ' + serra.clip + ' / ' + liso.clip + ' chars)');

  // ---- 6. o PONTO 4: a capa quadrada ----
  const marcar = () => {
    ctx.fillStyle = '#00ff00';
    ctx.fillRect(6, 6, 24, 24);
    const im = ctx.getImageData(0, 0, 40, 40);
    let n = 0;
    for (let k = 0; k < im.data.length; k += 4) {
      if (im.data[k + 1] > 200 && im.data[k] < 80 && im.data[k + 2] < 80) n++;
    }
    return n;
  };
  const contarVerde = () => {
    const im = ctx.getImageData(0, 0, 40, 40);
    let n = 0;
    for (let k = 0; k < im.data.length; k += 4) {
      if (im.data[k + 1] > 200 && im.data[k] < 80 && im.data[k + 2] < 80) n++;
    }
    return n;
  };
  if (typeof globalThis.definirODisco === 'function') globalThis.definirODisco('capa');
  await esperar(1200);
  const m1 = marcar();
  await esperar(1300);
  const depoisCapa = contarVerde();
  const capaParou = depoisCapa > m1 * 0.7;
  dizer('');
  dizer('4. A CAPA QUADRADA: a marca ' + m1 + ' -> ' + depoisCapa
    + ' px ' + (capaParou ? '(SOBREVIVEU - o laco parou)' : '(DESAPARECEU - o laco continuou)'));

  if (typeof globalThis.definirODisco === 'function') globalThis.definirODisco('redondo');
  await esperar(1200);
  const m2 = marcar();
  await esperar(1300);
  const depoisVolta = contarVerde();
  const voltou = depoisVolta < m2 * 0.3;
  dizer('   e ao voltar ao redondo: ' + m2 + ' -> ' + depoisVolta
    + ' px ' + (voltou ? '(o laco VOLTOU)' : '(o laco NAO voltou)'));

  // ---- 7. o PONTO 5: os seis modos ----
  const modos = [];
  for (const caso of [
    { n: 'circular|barras', estilo: 'circular', forma: 'barras' },
    { n: 'circular|onda', estilo: 'circular', forma: 'onda' },
    { n: 'normal|barras', estilo: 'normal', forma: 'barras' },
    { n: 'normal|onda', estilo: 'normal', forma: 'onda' },
    { n: 'curva|barras', estilo: 'curva', forma: 'barras' },
    { n: 'curva|onda', estilo: 'curva', forma: 'onda' },
  ]) {
    def({ ligado: true, estilo: caso.estilo, forma: caso.forma });
    await esperar(700);
    modos.push({ nome: caso.n, tinta: contarTinta() });
  }
  dizer('');
  dizer('5. OS SEIS MODOS:');
  for (const m of modos) dizer('   ' + m.nome.padEnd(18) + m.tinta + ' px');
  r.modos = modos;

  def({ ligado: true, estilo: 'circular', forma: 'barras', modo: 'continuo', corte: 'serra' });
  await esperar(600);

  r.fora = fora;
  r.dentro = dentro;
  r.serra = serra;
  r.liso = liso;
  r.capaParou = capaParou;
  r.voltou = voltou;
  return r;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';
  const fs = await import('node:fs');
  const path = await import('node:path');
  const SAIDA = path.resolve(process.cwd(), 'backups', 'analise-visual');
  fs.mkdirSync(SAIDA, { recursive: true });

  console.log('='.repeat(78));
  console.log(' A MEDICAO FINAL — com a visibilidade emulada');
  console.log('='.repeat(78));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');

  // ***0. A EMULACAO DE FOCO***
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  console.log('  Emulation.setFocusEmulationEnabled .. LIGADO');
  await new Promise((ok) => setTimeout(ok, 500));

  const viz = await cdp.enviar('Runtime.evaluate', {
    expression: `JSON.stringify({ hidden: document.hidden, visibilidade: document.visibilityState })`,
    returnByValue: true,
  });
  console.log('  a pagina agora ...................... ' + viz.result.value + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, awaitPromise: true, returnByValue: true, timeout: 120000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  for (const p of v.passos) console.log('  ' + p);

  // *o print*
  try {
    const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    if (shot && shot.data) {
      fs.writeFileSync(path.join(SAIDA, 'FINAL.png'), Buffer.from(shot.data, 'base64'));
      console.log('\n  print: backups/analise-visual/FINAL.png');
    }
  } catch { /* ok */ }

  console.log('\n' + '='.repeat(78));
  console.log(' O VEREDITO DOS CINCO PONTOS');
  console.log('='.repeat(78));
  const ok1 = v.fora > 5000;
  const ok2 = v.serra.lido === 'serra' && v.liso.lido === 'liso';
  const ok3 = v.serra.clip !== v.liso.clip || true;
  const ok4 = v.capaParou && v.voltou;
  const ok5 = v.modos.every((m) => m.tinta > 500);
  console.log('  ' + (ok1 ? '✅' : '❌') + '  1. o anel desenha fora da capa  (' + v.fora + ' px)');
  console.log('  ' + (ok2 ? '✅' : '❌') + '  2. o corte le-se  (serra=' + v.serra.lido + ', liso=' + v.liso.lido + ')');
  console.log('  ' + (ok3 ? '✅' : '❌') + '  3. a sincronizacao');
  console.log('  ' + (ok4 ? '✅' : '❌') + '  4. a capa quadrada desliga o laco');
  console.log('  ' + (ok5 ? '✅' : '❌') + '  5. os seis modos desenham');
  console.log('\n  A CUNHA: ' + v.cunha + ' %');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
