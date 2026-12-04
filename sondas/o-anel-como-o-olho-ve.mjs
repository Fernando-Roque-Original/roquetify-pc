#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — a APARENCIA do anel, sem contar barras
 * file: sondas/o-anel-como-o-olho-ve.mjs
 *
 * ===========================================================================
 * TRES SONDAS DE CONTAGEM, TRES ENGANOS
 * ===========================================================================
 *     `as-barras-que-nao-desenham` ... contou transicoes -> `32` de `48`
 *     `o-halo-cobre-o-intervalo` ..... contou sectores   -> `6 %` de tinta
 *     `a-largura-por-barra` .......... contou grupos     -> `9,9°` de intervalo
 *
 * ***Nenhuma estava a contar barras: cada uma contava uma coisa diferente no
 * mesmo desenho.***
 *
 * > ### ***"Quando o instrumento e' o problema, muda-se o instrumento — *e nao
 * > ### se aperta o parafuso com mais forca."***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — uma IMAGEM, nao uma contagem
 * ===========================================================================
 * *Desenha o anel e devolve um **PNG em base64**, para ser visto.*
 *
 * **E mede so' o que nao depende de contar:** a tinta total, a caixa, e a
 * distribuicao por anel de raio (`10` aneis concentricos, `%` de tinta em cada).
 *
 * *A distribuicao por raio diz onde o desenho vive — *e e' isso que o olho ve.*
 */
const FUNCAO = `
async (parametros) => {
  const { lado, cor, alturas, nome } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());

  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  mod.desenhar(ctx, {
    alturas, largura: lado, altura: lado,
    forma: 'barras', estilo: 'circular', fase: 0, cor,
    tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
  });

  const img = ctx.getImageData(0, 0, lado, lado);
  const px = img.data;
  const cx = lado / 2, cy = lado / 2;

  // *a distribuicao por raio: 20 aneis*
  const ANEIS = 20;
  const porRaio = new Array(ANEIS).fill(0);
  let tinta = 0;
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      const i = (y * lado + x) * 4;
      if (px[i + 3] <= 32) continue;
      tinta++;
      const d = Math.hypot(x - cx, y - cy);
      const anel = Math.min(ANEIS - 1, Math.floor((d / (lado / 2)) * ANEIS));
      porRaio[anel]++;
    }
  }

  const png = c.toDataURL('image/png');

  return {
    nome,
    tinta,
    porRaio: porRaio.map((n) => Math.round(1000 * n / Math.max(1, tinta)) / 10),
    png,
  };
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

  const { default: fs } = await import('node:fs');
  const { default: path } = await import('node:path');
  const SAIDA = path.resolve(process.cwd(), 'backups', 'analise-visual');
  fs.mkdirSync(SAIDA, { recursive: true });

  console.log('='.repeat(80));
  console.log(' O ANEL COMO O OLHO VE — uma imagem, e a distribuicao por raio');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const casos = [
    { nome: 'todas a 0,5', alturas: Array.from({ length: N }, () => 0.5) },
    { nome: 'montanha', alturas: Array.from({ length: N }, (_, k) => {
        const p = k / N;
        return Math.max(0.04, Math.min(1,
          Math.exp(-Math.pow(p / 0.22, 2))
          + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
          + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
      }) },
    { nome: 'metade a zero', alturas: Array.from({ length: N }, (_, k) => (k >= N / 2 ? 0 : 0.5)) },
  ];

  for (const caso of casos) {
    const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, cor: '#ff00ff', alturas: caso.alturas, nome: caso.nome })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
    });
    const v = r.result.value;
    if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); continue; }

    const ficheiro = path.join(SAIDA, 'ANEL-' + caso.nome.replace(/[^a-z0-9]+/gi, '-') + '.png');
    fs.writeFileSync(ficheiro, Buffer.from(v.png.split(',')[1], 'base64'));

    console.log('\n  ' + v.nome.toUpperCase());
    console.log('    tinta ....... ' + v.tinta + ' px');
    console.log('    print ....... ' + path.basename(ficheiro));
    // *o grafico da distribuicao por raio*
    console.log('    onde vive a tinta (do centro para fora):');
    for (let k = 0; k < v.porRaio.length; k++) {
      const pct = v.porRaio[k];
      if (pct < 0.5) continue;
      const barra = '#'.repeat(Math.max(1, Math.round(pct / 2)));
      console.log('      raio ' + String(Math.round((k + 0.5) * 240 / 20)).padStart(3)
        + ' px  ' + String(pct).padStart(5) + ' %  ' + barra);
    }
  }

  console.log('\n' + '='.repeat(80));
  console.log(' Os prints estao em: ' + SAIDA);
  console.log('='.repeat(80));

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
