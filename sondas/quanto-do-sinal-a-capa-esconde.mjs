/**
 * language: JavaScript (ESM) — quanto do SINAL a capa esconde
 * file: sondas/quanto-do-sinal-a-capa-esconde.mjs
 *
 * ===========================================================================
 * A PERGUNTA DE COMPOSICAO, e como a responder com NUMEROS
 * ===========================================================================
 * *Nos dois modos do painel, a capa tapa o centro:*
 *
 *     `normal|barras` .. ** `30,2 %` ** da tinta debaixo da capa
 *     `normal|onda` ... ** `26,5 %` **
 *
 * ***Mas «tinta» nao e' «sinal»: o que interessa e' quais BANDAS ficam
 * escondidas, e se sao as que o espectro tem energia.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * *Com o `normal|barras` no canvas de `475 x 475` e a capa de `264`:*
 *
 *     para cada uma das `48` bandas, a coluna `x` dela
 *     e se essa coluna cai DENTRO do circulo da capa
 *
 * ***E soma a energia (`alturas[i]`) das bandas escondidas.***
 *
 *     *se a energia escondida for grande* ... *a capa come o espectro*
 *     *se for pequena* ................... *esconde o silencio*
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
  const LADO = 475;
  const RAIO_DA_CAPA = 264 / 2;
  const cx = LADO / 2, cy = LADO / 2;
  const n = 48;

  // *o sinal REAL do app, se houver; senao o sintetico*
  const R = globalThis.Roquetify || {};
  const fn = R.__noDoVisualizador;
  const no = typeof fn === 'function' ? fn() : null;
  let alturas = null;
  let origem = 'sintetico';
  if (no && no.bandas) {
    const vis = await import('./src/visualizador.mjs?bust=' + Date.now());
    const ler = globalThis.lerOEqualizador;
    const pref = typeof ler === 'function' ? ler() : {};
    const an = vis.criarAnalisador({ bandas: 48, sensibilidade: pref.sensibilidade ?? 1.2 });
    let a = null;
    for (let k = 0; k < 6; k++) a = an.atualizar(Array.from(no.bandas), 1 / 30);
    alturas = Array.from(a);
    origem = 'o sinal real do app';
  }
  if (!alturas) {
    alturas = Array.from({ length: n }, (_, k) => {
      const p = k / n;
      return Math.max(0.04, Math.min(1,
        Math.exp(-Math.pow(p / 0.22, 2))
        + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
        + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
    });
  }

  // *a coluna de cada banda no painel: x = (i + 0,5) * largura/n*
  const banda = [];
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * (LADO / n);
    // *a barra vai do chao ate' y, e a capa e' um circulo no meio*
    // *a coluna esta' dentro da capa se |x - cx| < raio*
    const dx = Math.abs(x - cx);
    const meiaCorda = dx < RAIO_DA_CAPA ? Math.sqrt(RAIO_DA_CAPA ** 2 - dx ** 2) : 0;
    banda.push({
      i,
      x: +x.toFixed(0),
      nivel: +alturas[i].toFixed(2),
      dentroDaCapa: meiaCorda > 0,
      // *quanto da altura da barra cai dentro do circulo (em fracao do canvas)*
      fracaoTapada: meiaCorda ? +((2 * meiaCorda) / LADO).toFixed(3) : 0,
    });
  }

  const escondidas = banda.filter((b) => b.dentroDaCapa);
  const energiaTotal = alturas.reduce((a, c) => a + c, 0);
  const energiaEscondida = escondidas.reduce((a, c) => a + alturas[c.i], 0);

  return {
    origem,
    totalBandas: n,
    bandasNaCapa: escondidas.length,
    energiaTotal: +energiaTotal.toFixed(2),
    energiaEscondida: +energiaEscondida.toFixed(2),
    percentagemDaEnergia: energiaTotal ? +((energiaEscondida / energiaTotal) * 100).toFixed(1) : 0,
    // *as bandas escondidas, com o nivel*
    escondidas: escondidas.map((b) => b.i + ':' + b.nivel),
  };
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(76));
  console.log(' QUANTO DO SINAL A CAPA ESCONDE — no `normal|barras`');
  console.log('='.repeat(76));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 400));

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  a fonte do sinal ....... ' + v.origem);
  console.log('  as bandas .............. ' + v.totalBandas);
  console.log('  as bandas na capa ...... ' + v.bandasNaCapa + '  ('
    + Math.round(100 * v.bandasNaCapa / v.totalBandas) + ' %)');
  console.log('');
  console.log('  a energia total ........ ' + v.energiaTotal);
  console.log('  a energia escondida .... ' + v.energiaEscondida);
  console.log('  a % escondida .......... ' + v.percentagemDaEnergia + ' %');
  console.log('');
  console.log('  as bandas escondidas (indice:nivel):');
  console.log('    ' + v.escondidas.join('  '));

  console.log('\n' + '='.repeat(76));
  console.log(' A LEITURA');
  console.log('='.repeat(76));
  console.log('\n  *A capa tapa ' + v.bandasNaCapa + ' de ' + v.totalBandas + ' bandas — '
    + Math.round(100 * v.bandasNaCapa / v.totalBandas) + ' % das colunas.*');
  console.log('  *E esconde ' + v.percentagemDaEnergia + ' % da ENERGIA.*');

  if (v.percentagemDaEnergia > 35) {
    console.log('\n  >>> A CAPA ESCONDE MAIS DE UM TERCO DO ESPECTRO.');
    console.log('      *Nao e profundidade: e o desenho a perder o seu conteudo.*');
  } else {
    console.log('\n  >>> A capa esconde ' + v.percentagemDaEnergia + ' % da energia.');
    console.log('      *As colunas que ela tapa tem pouco sinal: sao as dos medios,');
    console.log('      e a referencia delas tambem as esconde.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
