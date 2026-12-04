#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de A/B HONESTO
 * file: sondas/ab-honesto-do-piso.mjs
 *
 * ===========================================================================
 * O QUE EU FIZ MAL, e como isto o corrige
 * ===========================================================================
 * *Comparei `9.591` (gaussiana fraca, 36 bandas) com `31.577` (a documentacao,
 * medida com `0.25 + 0.65*|sin(i*0.7)|`).* **Sujeitos diferentes.**
 *
 * > ### ***"Comparar dois numeros medidos com sinais diferentes, e chamar a
 * > ### diferenca de regressao — *sexta vez que faco isto nesta sessao."***
 *
 * O QUE ESTA SONDA FAZ
 * --------------------
 * **O mesmo sinal, os mesmos desenhos, e os DOIS valores do piso medidos
 * seguidos** — *para a comparacao ser entre o mesmo sujeito.*
 *
 * *O piso nao e' um parametro do `desenhar()` — e' uma constante do modulo.*
 * *Por isso esta sonda le' a constante e reporta-a junto com os numeros:*
 * **cada corrida diz com que piso foi feita.**
 *
 * Uso:
 *    1. com o piso atual, corre-se
 *    2. muda-se o piso, corre-se outra vez
 *    3. comparam-se os dois relatorios
 */
const FUNCAO = `
async (parametros) => {
  const { lado, casos, cor } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = { piso: mod.PISO_DO_RAIO, casos: [] };

  for (const caso of casos) {
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    mod.desenhar(ctx, {
      alturas: caso.alturas, largura: lado, altura: lado,
      forma: caso.forma, estilo: caso.estilo, fase: 0, cor,
      tocando: 1, continuo: caso.continuo, batida: 0, bater: 0, limpar: true,
    });

    const img = ctx.getImageData(0, 0, lado, lado);
    const px = img.data;
    let tinta = 0;
    let minY = lado, maxY = 0;
    for (let y = 0; y < lado; y++) {
      for (let x = 0; x < lado; x++) {
        if (px[(y * lado + x) * 4 + 3] <= 32) continue;
        tinta++;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    r.casos.push({ nome: caso.nome, tinta, alturaDaTinta: tinta ? maxY - minY : 0 });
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
  const LADO = 480;
  const j = process.argv.indexOf('--marcar');
  const marca = j >= 0 ? process.argv[j + 1] : 'corrida';

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  // *OS DOIS SINAIS, e ambos passados a TODOS os casos*
  const forte = Array.from({ length: 48 }, (_, i) => 0.25 + 0.65 * Math.abs(Math.sin(i * 0.7)));
  const fraca = Array.from({ length: 48 }, (_, k) => {
    const p = k / 48;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  const casos = [
    { nome: 'circular|barras · forte', alturas: forte, estilo: 'circular', forma: 'barras', continuo: true },
    { nome: 'circular|barras · fraca', alturas: fraca, estilo: 'circular', forma: 'barras', continuo: true },
    { nome: 'curva|barras|esp · forte', alturas: forte, estilo: 'curva', forma: 'barras', continuo: false },
    { nome: 'curva|barras|esp · fraca', alturas: fraca, estilo: 'curva', forma: 'barras', continuo: false },
    { nome: 'curva|barras|cont · forte', alturas: forte, estilo: 'curva', forma: 'barras', continuo: true },
    { nome: 'normal|onda|cont · forte', alturas: forte, estilo: 'normal', forma: 'onda', continuo: true },
  ];

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, casos, cor: '#ff00ff' })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  console.log('='.repeat(78));
  console.log(' AB HONESTO — ' + marca + '  (PISO_DO_RAIO = ' + v.piso + ')');
  console.log('='.repeat(78));
  console.log('\n  %-28s %10s %10s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'caso'.padEnd(28) + 'tinta'.padStart(10) + 'altura'.padStart(10));
  console.log('  ' + '-'.repeat(50));
  for (const x of v.casos) {
    console.log('  ' + x.nome.padEnd(28)
      + String(x.tinta).padStart(10)
      + String(x.alturaDaTinta).padStart(10));
  }
  console.log('\n  (uma linha JSON para comparar entre corridas:)');
  console.log('  ' + JSON.stringify({ piso: v.piso, casos: v.casos.map((c) => [c.nome, c.tinta]) }));

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
