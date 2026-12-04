#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda da BARRA MUDA no sitio certo
 * file: sondas/a-barra-muda-no-sitio-onde-ela-mora.mjs
 *
 * ===========================================================================
 * O ERRO DO INSTRUMENTO
 * ===========================================================================
 * *A sonda `as-bandas-que-nao-vao-a-zero.mjs` amostrou o anel a **meio do
 * curso**:*
 *
 *     raio = `r0 + curso * 0.5` = `8,41 + 108,9` = **`117,3`**
 *
 * ***Mas a barra MUDA mora no COMECO do curso:*** *`r0` a `r0 + 2,3`.*
 *
 * > ### ***«A barra muda ja' desenhava. *O instrumento e' que a procurava a
 * > ### meio do caminho, e ela mora no primeiro passo.»***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * Amostra o anel em **tres raios diferentes**, e compara:
 *
 *     perto do `r0` .......... `r0 + 6`      <- *onde a barra muda vive*
 *     a meio do curso ........ `r0 + curso/2`
 *     perto do tecto ......... `r0 + curso*0.9`
 *
 * *E conta os graus com tinta em cada um, com e sem zeros.*
 */
const FUNCAO = `
async (parametros) => {
  const { lado, cor, casos } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = { casos: [] };

  for (const caso of casos) {
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    mod.desenhar(ctx, {
      alturas: caso.alturas, largura: lado, altura: lado,
      forma: 'barras', estilo: 'circular', fase: 0, cor,
      tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
    });

    const img = ctx.getImageData(0, 0, lado, lado);
    const px = img.data;
    const cx = lado / 2, cy = lado / 2;
    const g = mod.geometriaDoAnel(lado, lado, caso.alturas.length);

    const amostrarEm = (raio) => {
      let comTinta = 0;
      for (let grau = 0; grau < 360; grau++) {
        const a = (grau * Math.PI) / 180 - Math.PI / 2;
        const x = Math.round(cx + Math.cos(a) * raio);
        const y = Math.round(cy + Math.sin(a) * raio);
        const alfa = (x >= 0 && y >= 0 && x < lado && y < lado) ? px[(y * lado + x) * 4 + 3] : 0;
        if (alfa > 32) comTinta++;
      }
      return comTinta;
    };

    r.casos.push({
      nome: caso.nome,
      zeros: caso.alturas.filter((x) => x === 0).length,
      pertoDoR0: amostrarEm(g.r0 + 6),
      aMeio: amostrarEm(g.r0 + g.curso * 0.5),
      pertoDoTecto: amostrarEm(g.r0 + g.curso * 0.9),
      r0: +g.r0.toFixed(1),
      curso: +g.curso.toFixed(1),
      comprimentoMudo: +g.m.amplitude.toFixed(2),
    });
    c.remove();
  }

  return r;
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
  const LADO = 480, N = 48;

  console.log('='.repeat(82));
  console.log(' A BARRA MUDA NO SITIO ONDE ELA MORA — tres raios');
  console.log('='.repeat(82));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const cheias = Array.from({ length: N }, () => 0.5);
  const metadeZero = Array.from({ length: N }, (_, k) => (k >= N / 2 ? 0 : 0.5));

  const casos = [
    { nome: 'todas a 0,5', alturas: cheias },
    { nome: '24 ultimas a ZERO', alturas: metadeZero },
  ];

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, cor: '#ff00ff', casos })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  console.log('\n  %-20s %6s %12s %10s %14s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'caso'.padEnd(20) + 'zeros'.padStart(6)
    + 'perto do r0'.padStart(13) + 'a meio'.padStart(10) + 'perto do tecto'.padStart(15));
  console.log('  ' + '-'.repeat(66));

  for (const x of v.casos) {
    console.log('  ' + x.nome.padEnd(20)
      + String(x.zeros).padStart(6)
      + String(x.pertoDoR0 + '°').padStart(13)
      + String(x.aMeio + '°').padStart(10)
      + String(x.pertoDoTecto + '°').padStart(15));
  }

  const a = v.casos[0], b = v.casos[1];
  console.log('\n    r0 ....... ' + a.r0 + ' px');
  console.log('    curso .... ' + a.curso + ' px');
  console.log('    a barra muda tem ' + a.comprimentoMudo + ' px de comprimento');

  console.log('\n' + '='.repeat(82));
  console.log(' VEREDITO');
  console.log('='.repeat(82));
  console.log('\n  com 24 bandas a zero, o anel a cada raio:');
  console.log('    perto do r0 ... ' + a.pertoDoR0 + '° -> ' + b.pertoDoR0 + '°');
  console.log('    a meio ........ ' + a.aMeio + '° -> ' + b.aMeio + '°');
  console.log('    perto do tecto  ' + a.pertoDoTecto + '° -> ' + b.pertoDoTecto + '°');

  const perto = a.pertoDoR0 - b.pertoDoR0;
  const meio = a.aMeio - b.aMeio;
  const tecto = a.pertoDoTecto - b.pertoDoTecto;

  console.log('\n  perda de tinta: perto ' + perto + '° · meio ' + meio + '° · tecto ' + tecto + '°');

  if (perto < meio) {
    console.log('\n  >>> PERTO DO `r0` a perda e\' MENOR (' + perto + '° contra ' + meio + '°).');
    console.log('      *A barra muda DESENHA — *so\' que so\' no primeiro passo do curso.*');
    console.log('      **O anel e\' continuo por dentro e abre buraco so\' a meio.**');
  } else {
    console.log('\n  >>> A perda e\' igual nos tres raios: *a barra muda nao desenha.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
