#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO FINAL
 * file: sondas/a-prova-do-grafo-de-audio.mjs
 *
 * ===========================================================================
 * O QUE JA' SE SABE
 * ===========================================================================
 *     audio.paused ....... false      (a tocar, currentTime 1.39)
 *     audio.readyState ... 4          (HAVE_ENOUGH_DATA)
 *     audio.muted ........ ** true **  <- *a sonda anterior pos `muted = true`*
 *     AudioContext ....... running
 *     analisador ......... ** max=0 **  <- *zero*
 *
 * ***O audio toca, o contexto corre, e o analisador nao ve' nada.***
 *
 * ===========================================================================
 * AS DUAS HIPOTESES
 * ===========================================================================
 *   (A) **o `muted = true`** — *em alguns browsers um elemento silenciado ainda
 *       alimenta a `MediaElementSource`; noutros, o grafo continua a receber
 *       o sinal e o `muted` so' cala a SAIDA. *Precisa de ser medido.*
 *   (B) **a `MediaElementSource` nao esta' ligada ao analisador** — *o grafo
 *       pode ter sido montado com `source -> destination` e o analisador
 *       pendurado numa cadeia paralela.*
 *
 * ===========================================================================
 * COMO SE SEPARA
 * ===========================================================================
 *   1. `muted = false` e ler outra vez
 *   2. se continuar zero, criar um **`AnalyserNode` NOVO** no mesmo
 *      `AudioContext`, ligar a `MediaElementSource` (ou ao `destination`
 *      existente) e ler — *se o novo tambem der zero, o sinal nao esta' a
 *      entrar no grafo; se o novo der sinal, o problema e' do analisador atual*
 *   3. e um **oscilador de teste** ligado a um analisador novo — *se ELE der
 *      sinal, o `AudioContext` funciona e o problema e' a entrada*
 */
const EXPR = `(async () => {
  const r = { passos: [], tentativas: [] };
  const dizer = (m) => r.passos.push(m);

  const R = globalThis.Roquetify || {};
  const no = R.__noDoVisualizador ? R.__noDoVisualizador() : null;
  if (!no) { r.erro = 'sem no'; return r; }

  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  const analisador = no.analisador;
  const ctx = analisador && analisador.context;
  if (!audio || !analisador || !ctx) { r.erro = 'faltam pecas'; return r; }

  const ler = (a) => {
    const b = new Uint8Array(a.frequencyBinCount);
    a.getByteFrequencyData(b);
    let max = 0, nz = 0;
    for (const x of b) { if (x > max) max = x; if (x > 0) nz++; }
    return { max, nz };
  };

  dizer('estado: paused=' + audio.paused + ' muted=' + audio.muted
    + ' ctx=' + ctx.state + ' t=' + audio.currentTime.toFixed(2));

  // =====================================================================
  // (1) TIRAR O MUTE
  // =====================================================================
  dizer('');
  dizer('--- (1) muted = false ---');
  const eraMudo = audio.muted;
  audio.muted = false;
  audio.volume = 0.2;
  await new Promise((ok) => setTimeout(ok, 700));
  let l1 = ler(analisador);
  dizer('com muted=false: max=' + l1.max + ' nz=' + l1.nz);
  r.tentativas.push({ tentativa: 'muted=false', ...l1 });

  if (l1.max === 0 && eraMudo) {
    // *voltar atras nao adianta; seguir para o (2)*
  }

  // =====================================================================
  // (2) UM ANALISADOR NOVO no mesmo contexto
  // =====================================================================
  dizer('');
  dizer('--- (2) AnalisadorNode NOVO, ligado ao destination ---');
  let novo = null;
  try {
    novo = ctx.createAnalyser();
    novo.fftSize = 2048;
    // *Ligar ao destination NAO traz sinal — precisa de uma FONTE.*
    // *Mas se o grafo do app ja' tiver o audio a passar pelo destination,
    // nao ha' como espiar sem a fonte. Por isso o (3).*
    dizer('criado (nao ligado)');
  } catch (e) {
    dizer('createAnalyser falhou: ' + (e && e.name));
  }

  // =====================================================================
  // (3) UM OSCILADOR DE TESTE — prova que o AudioContext funciona
  // =====================================================================
  dizer('');
  dizer('--- (3) oscilador de teste (220 Hz) -> analisador novo ---');
  try {
    const osc = ctx.createOscillator();
    const an = ctx.createAnalyser();
    an.fftSize = 2048;
    osc.frequency.value = 220;
    const g = ctx.createGain();
    g.gain.value = 0.5;
    osc.connect(g);
    g.connect(an);
    g.connect(ctx.destination);
    osc.start();
    await new Promise((ok) => setTimeout(ok, 800));
    const l3 = ler(an);
    dizer('oscilador: max=' + l3.max + ' nz=' + l3.nz);
    r.tentativas.push({ tentativa: 'oscilador', ...l3 });
    osc.stop();
  } catch (e) {
    dizer('oscilador falhou: ' + (e && e.name) + ' — ' + (e && e.message));
  }

  // =====================================================================
  // (4) A ENTRADA — o audio alimenta alguma coisa?
  // =====================================================================
  dizer('');
  dizer('--- (4) criar uma MediaElementSource NOVA (se o navegador deixar) ---');
  try {
    const s = ctx.createMediaElementSource(audio);
    const an2 = ctx.createAnalyser();
    an2.fftSize = 2048;
    s.connect(an2);
    an2.connect(ctx.destination);
    await new Promise((ok) => setTimeout(ok, 800));
    const l4 = ler(an2);
    dizer('source nova: max=' + l4.max + ' nz=' + l4.nz);
    r.tentativas.push({ tentativa: 'source-nova', ...l4 });
  } catch (e) {
    dizer('createMediaElementSource falhou: ' + (e && e.name)
      + ' — *a fonte ja existe, e so pode haver UMA por elemento*');
  }

  return r;
})()`;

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
  console.log(' A PROVA DO GRAFO — mute, oscilador, e a entrada');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v) { console.log('  sem resultado'); return; }
  if (v.erro) { console.log('  [erro] ' + v.erro); return; }

  console.log();
  for (const p of v.passos) console.log('  ' + p);

  console.log('\n' + '='.repeat(80));
  console.log(' VEREDITO');
  console.log('='.repeat(80));
  for (const t of v.tentativas) {
    console.log('  ' + String(t.tentativa).padEnd(18) + 'max=' + String(t.max).padStart(4)
      + '  nz=' + String(t.nz).padStart(4));
  }

  const osc = v.tentativas.find((t) => t.tentativa === 'oscilador');
  const mute = v.tentativas.find((t) => t.tentativa === 'muted=false');

  console.log();
  if (osc && osc.max > 0) {
    console.log('  >>> O AudioContext FUNCIONA (o oscilador deu sinal).');
    console.log('      *O problema esta na ENTRADA: o <audio> nao chega ao grafo.*');
    if (mute && mute.max === 0) {
      console.log('      *Tirar o `muted` NAO resolveu.*');
    }
  } else if (osc) {
    console.log('  >>> O proprio AudioContext nao mede — *o defeito e do ambiente.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
