/**
 * language: JavaScript (ESM) — sonda de QUEM desenha o fio verde
 * file: sondas/quem-desenha-o-fio-verde.mjs
 *
 * ===========================================================================
 * O QUE EU AFIRMEI, E ELA DESMENTIU
 * ===========================================================================
 * *Na ronda 58 eu li:*
 *
 *     `const querOSquiggle = forma === 'onda';`
 *
 * *E concluí: **«no `barras` o squiggle nao desenha»**.*
 *
 * ***O print do operador, com `forma: barras`, mostra um fio verde-ondulado à
 * volta da capa.***
 *
 * > ### ***«Afirmei com base numa linha lida fora do contexto. *A imagem diz o
 * > ### contrario — e agora meço em vez de ler.»***
 *
 * ===========================================================================
 * OS TRES CANDIDATOS
 * ===========================================================================
 *   1. o `desenhar` (o `querOSquiggle`) — *o stroke da L2125*
 *   2. o `desenharOHalo` — *que saiu do `circular|barras` na ronda 58*
 *   3. o `clip-path` do CSS — *a borda da capa*
 *   4. **o `desenharCurvaEmAnel`** — *que eu nem considerei*
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * *Desenha em canvas separados, uma peca de cada vez, e mede a tinta na FAIXA
 * do `r0` — onde o fio verde aparece.*
 *
 *     (a) so' o `desenhar` com `circular|barras`
 *     (b) so' o `desenharOHalo`
 *     (c) `desenhar` + `desenharOHalo` (o que o runtime faz hoje)
 *
 * ***A que der tinta na faixa e' a que desenha o fio.***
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

const EXPR = `(async () => {
  const LADO = 475, N = 48;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const alturas = Array.from({ length: N }, (_, k) => {
    const p = k / N;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });
  const g = mod.geometriaDoAnel(LADO, LADO, N, 261);
  const raioDaFaixa = g.r0;
  const FAIXA = 10;

  const medir = (ctx) => {
    const img = ctx.getImageData(0, 0, LADO, LADO);
    const px = img.data;
    const cx = LADO / 2, cy = LADO / 2;
    let naFaixa = 0, fora = 0;
    // *a cor media na faixa — para saber se e' verde*
    let r = 0, g2 = 0, b = 0, n = 0;
    for (let y = 0; y < LADO; y++) {
      for (let x = 0; x < LADO; x++) {
        const i = (y * LADO + x) * 4;
        if (px[i + 3] <= 32) continue;
        const d = Math.hypot(x - cx, y - cy);
        if (Math.abs(d - raioDaFaixa) <= FAIXA) {
          naFaixa++;
          r += px[i]; g2 += px[i + 1]; b += px[i + 2]; n++;
        } else fora++;
      }
    }
    return {
      naFaixa, fora,
      corMedia: n ? '#' + [r / n, g2 / n, b / n].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('') : null,
    };
  };

  const r = [];
  const opcoes = {
    alturas, largura: LADO, altura: LADO,
    forma: 'barras', estilo: 'circular', fase: 0, cor: '#d4e04a',
    tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
    ladoDoAro: 261,
  };

  // (a) so' o desenhar
  {
    const c = document.createElement('canvas');
    c.width = LADO; c.height = LADO;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    mod.desenhar(ctx, opcoes);
    r.push({ caso: 'a) so o desenhar', ...medir(ctx) });
    c.remove();
  }

  // (b) so' o desenharOHalo
  {
    const c = document.createElement('canvas');
    c.width = LADO; c.height = LADO;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    mod.desenharOHalo(ctx, {
      largura: LADO, altura: LADO, fase: 0, cor: '#d4e04a',
      opacidade: 1, n: N, bater: 0,
    });
    r.push({ caso: 'b) so o desenharOHalo', ...medir(ctx) });
    c.remove();
  }

  // (c) os dois, na ordem do runtime
  {
    const c = document.createElement('canvas');
    c.width = LADO; c.height = LADO;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    mod.desenharOHalo(ctx, {
      largura: LADO, altura: LADO, fase: 0, cor: '#d4e04a',
      opacidade: 1, n: N, bater: 0,
    });
    mod.desenhar(ctx, { ...opcoes, limpar: false });
    r.push({ caso: 'c) halo + desenhar', ...medir(ctx) });
    c.remove();
  }

  return { raioDaFaixa: Math.round(raioDaFaixa), faixa: FAIXA, casos: r };
})()`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(78));
  console.log(' QUEM DESENHA O FIO VERDE — uma peca de cada vez');
  console.log('='.repeat(78));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v) {
    console.log('\n  [sem resultado]');
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  o raio da faixa: ' + v.raioDaFaixa + ' px  (a faixa tem ' + v.faixa + ' px de cada lado)');
  console.log('\n  %-24s %10s %10s %10s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'caso'.padEnd(24) + 'na faixa'.padStart(10) + 'fora'.padStart(10) + 'cor media'.padStart(11));
  console.log('  ' + '-'.repeat(58));

  for (const x of v.casos) {
    console.log('  ' + x.caso.padEnd(24)
      + String(x.naFaixa + ' px').padStart(10)
      + String(x.fora + ' px').padStart(10)
      + String(x.corMedia || '-').padStart(11));
  }

  console.log('\n' + '='.repeat(78));
  console.log(' LEITURA');
  console.log('='.repeat(78));

  const a = v.casos[0], b = v.casos[1], c = v.casos[2];
  console.log('\n  (a) so o `desenhar` ...... ' + a.naFaixa + ' px na faixa');
  console.log('  (b) so o halo ............ ' + b.naFaixa + ' px na faixa');
  console.log('  (c) os dois .............. ' + c.naFaixa + ' px na faixa');

  if (a.naFaixa > 500) {
    console.log('\n  >>> O desenhar DESENHA na faixa do r0 — o fio e dele.');
    console.log('      *E eu disse que nao desenhava. *A forma barras passa pelo querOSquiggle.*');
  } else if (b.naFaixa > 500) {
    console.log('\n  >>> O fio e do desenharOHalo — *que eu tirei do circular|barras na ronda 58.*');
    console.log('      *Mas ele continua a ser chamado no runtime — *verificar a condicao.*');
  } else {
    console.log('\n  >>> Nem um nem outro — o fio e do CSS (clip-path ou border).');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
