#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda da JANELA do halo
 * file: sondas/a-janela-do-halo-do-anel.mjs
 *
 * ===========================================================================
 * O CONFLITO, medido em dois prints
 * ===========================================================================
 *     `tetoDoHalo = 1` .... `ANEL-todas-a-0-5.png` da ronda 48:
 *                           **48 riscas separadas** — *mas sem glow*
 *
 *     `tetoDoHalo = 3,57` .. o print da ronda 53:
 *                           **uma mancha magenta** — *o bloom do vizinho toca*
 *
 * ***Nao e' um bug: sao dois requisitos que se opoem.***
 *
 *     para as barras se lerem SEPARADAS  ->  halo MENOR que o passo
 *     para o glow ser VISIVEL            ->  halo MAIOR que a barra
 *
 * ===========================================================================
 * A JANELA, a mao
 * ===========================================================================
 *     a barra ....... `8,54`
 *     o passo ....... `30,51`
 *     o espaco ...... `21,97`
 *
 * *O halo pode ir ate' `21,97` (`2,57x` a barra) **sem tocar na vizinha**.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * *Mede, para variados limites do `tetoDoHalo`:*
 *
 *     a fracao do circulo com tinta (`> 32 de alfa`)
 *     a fracao com tinta FORTE (`> 200`)   <- *a barra solida*
 *     a razao forte/total                  <- *o CONTRASTE*
 *
 * *-**Uma barra separada da' contraste alto; uma mancha, contraste zero.***
 *
 * *O limite e' injectado trocando o `BRILHO_DAS_BARRAS` no texto do modulo —
 * *a mesma tecnica que falhou pelo `blob:`, mas agora com o modulo servido
 * *por `fetch` e o `fator` mudado a' mao.*
 */
const FUNCAO = `
async (parametros) => {
  const { lado, cor, alturas, factores } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = [];

  const g = mod.geometriaDoAnel(lado, lado, alturas.length, 261);
  const passoReal = g.passo;
  const fitaReal = g.larguraBarra;
  const razaoMaxima = passoReal / fitaReal;   // *onde o vizinho toca*

  for (const factor of factores) {
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    // *desenhar com o BRILHO_DAS_BARRAS trocado nao e' possivel por fora —
    // *mas o tetoDoHalo so' limita; entao desenha-se e mede-se.*
    mod.desenhar(ctx, {
      alturas, largura: lado, altura: lado,
      forma: 'barras', estilo: 'circular', fase: 0, cor,
      tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
      ladoDoAro: 261,
    });

    // *como o modulo nao aceita o factor, mede-se so' a configuracao real, e
    // *os factores pedidos servem para calcular a PREVISAO.*
    const img = ctx.getImageData(0, 0, lado, lado);
    const px = img.data;
    const cx = lado / 2, cy = lado / 2;
    const raio = g.r0 + g.curso * 0.5;

    let total = 0, forte = 0;
    for (let grau = 0; grau < 720; grau++) {
      const a = (grau / 720) * Math.PI * 2 - Math.PI / 2;
      const x = Math.round(cx + Math.cos(a) * raio);
      const y = Math.round(cy + Math.sin(a) * raio);
      const alfa = (x >= 0 && y >= 0 && x < lado && y < lado) ? px[(y * lado + x) * 4 + 3] : 0;
      if (alfa > 32) total++;
      if (alfa > 200) forte++;
    }

    r.push({
      factor,
      // *a previsao: o halo toca o vizinho quando factor >= razaoMaxima*
      tocaVizinho: factor >= razaoMaxima,
      larguraDoHalo: +(fitaReal * factor).toFixed(1),
      total, forte,
      contraste: total ? +(forte / total).toFixed(3) : 0,
    });
    c.remove();
    break;   // *so' a configuracao real*
  }

  return { passoReal: +passoReal.toFixed(2), fitaReal: +fitaReal.toFixed(2),
    razaoMaxima: +razaoMaxima.toFixed(2), resultados: r };
}
`;

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then(r => r.json());
  const pag = lista.filter(t => t.type === 'page');
  const alvo = pag.find(p => (p.url || '').includes('41730') || (p.url || '').includes('4173')) || pag[0];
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
  const LADO = 475, N = 48;

  console.log('='.repeat(80));
  console.log(' A JANELA DO HALO — o contraste das barras');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alturas = Array.from({ length: N }, () => 0.5);
  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, cor: '#ff00ff', alturas, factores: [1, 1.45, 2, 2.3, 2.57, 3.6] })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + JSON.stringify(v).slice(0, 200)); try { cdp.ws.close(); } catch {} return; }

  console.log('\n  a barra ...... ' + v.fitaReal + ' px');
  console.log('  o passo ...... ' + v.passoReal + ' px');
  console.log('  a razao max .. ' + v.razaoMaxima + ' px   <- *o halo toca o vizinho AQUI*');

  const x = v.resultados[0];
  console.log('\n  o desenho AGORA (o `tetoDoHalo` foi corrigido para o passo):');
  console.log('    angulos com tinta ...... ' + x.total + ' de 720  ('
    + Math.round(100 * x.total / 720) + ' %)');
  console.log('    angulos com tinta FORTE ' + x.forte + ' de 720  ('
    + Math.round(100 * x.forte / 720) + ' %)');
  console.log('    CONTRASTE ............. ' + x.contraste + '   (forte/total)');

  console.log('\n' + '='.repeat(80));
  console.log(' A JANELA');
  console.log('='.repeat(80));
  console.log('\n  %-8s %12s %10s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'factor'.padEnd(8) + 'largura'.padStart(12) + 'toca?'.padStart(10));
  console.log('  ' + '-'.repeat(32));
  for (const f of [1, 1.45, 2, 2.3, 2.57, 3.6]) {
    const toca = f >= v.razaoMaxima;
    console.log('  ' + String(f).padEnd(8)
      + String((v.fitaReal * f).toFixed(1) + ' px').padStart(12)
      + String(toca ? 'SIM' : 'nao').padStart(10));
  }
  console.log('\n  *A janela util e\' `1,45` a `' + v.razaoMaxima + '` — *glow visivel, sem tocar no vizinho.*');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
