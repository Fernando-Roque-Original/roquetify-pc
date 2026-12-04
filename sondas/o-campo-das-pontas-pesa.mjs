/**
 * language: JavaScript (ESM) — o campo das pontas e' o culpado?
 * file: sondas/o-campo-das-pontas-pesa.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * *O perfil do `normal|barras` mede `185 -> 204` (`19` de variacao) e o do anel
 * `123 -> 227` (`104`).* ***O gradiente existe nos dois e funciona (`203 -> 112`
 * a' mao).***
 *
 * *Ja' se eliminou o halo como culpado (o halo passou a levar o mesmo pincel e o
 * perfil nao mudou).* *O ultimo suspeito e' o **campo de luz das pontas***
 * (L4218-4235), que pinta a cor CHEIA em tres bandas por cima das barras.*
 *
 * ===========================================================================
 * COMO SE MEDE — com um `ctx` que IGNORA o `fill`
 * ===========================================================================
 *   1. desenha o `normal|barras` normal        -> o perfil `A`
 *   2. desenha com um espiao que **nao faz `fill`** -> o perfil `B`
 *
 * ***Se `B` tiver muito mais variacao que `A`, o campo das pontas e' o culpado.***
 *
 * *Nao se desliga nada no codigo: o espiao so' intercepta o `fill`.*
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
  const des = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const LADO = 475;
  const alturas = Array.from({ length: 48 }, (_, k) => {
    const p = k / 48;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  const medirPerfil = (ctx) => {
    const img = ctx.getImageData(0, 0, LADO, LADO);
    const px = img.data;
    let cumeMin = 999, baseMax = 0;
    for (let y = 0; y < LADO; y++) {
      for (let x = 0; x < LADO; x++) {
        const i = (y * LADO + x) * 4;
        if (px[i + 3] <= 32) continue;
        const lum = px[i] * 0.3 + px[i + 1] * 0.6 + px[i + 2] * 0.1;
        if (y < LADO * 0.35) cumeMin = Math.min(cumeMin, lum);
        if (y > LADO * 0.65) baseMax = Math.max(baseMax, lum);
      }
    }
    return { cumeMin: +cumeMin.toFixed(0), baseMax: +baseMax.toFixed(0),
      variacao: +(baseMax - cumeMin).toFixed(0) };
  };

  const opcoes = {
    alturas, largura: LADO, altura: LADO,
    forma: 'barras', estilo: 'normal', fase: 0.4, cor: '#ffd200',
    tocando: 1, continuo: true, batida: 0.3, bater: 0.4, limpar: true, ladoDoAro: 264,
  };

  // ---- A. normal ----
  const cA = document.createElement('canvas');
  cA.width = LADO; cA.height = LADO;
  const ctxA = cA.getContext('2d', { willReadFrequently: true });
  let fills = 0;
  const espiaoA = new Proxy(ctxA, {
    get(alvo, prop) {
      if (prop === 'fill') return () => { fills++; return alvo.fill(); };
      const v = alvo[prop];
      if (typeof v === 'function') return v.bind(alvo);
      return v;
    },
    set(alvo, prop, val) { alvo[prop] = val; return true; },
  });
  des.desenhar(espiaoA, opcoes);
  const A = medirPerfil(ctxA);

  // ---- B. sem o fill ----
  const cB = document.createElement('canvas');
  cB.width = LADO; cB.height = LADO;
  const ctxB = cB.getContext('2d', { willReadFrequently: true });
  const espiaoB = new Proxy(ctxB, {
    get(alvo, prop) {
      if (prop === 'fill') return () => 0;   // *nao pinta*
      const v = alvo[prop];
      if (typeof v === 'function') return v.bind(alvo);
      return v;
    },
    set(alvo, prop, val) { alvo[prop] = val; return true; },
  });
  des.desenhar(espiaoB, opcoes);
  const B = medirPerfil(ctxB);

  cA.remove(); cB.remove();
  return { A, B, fills };
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(74));
  console.log(' O CAMPO DAS PONTAS PESA? — o perfil com e sem o `fill`');
  console.log('='.repeat(74));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  o `fill` foi chamado ' + v.fills + ' vezes');
  console.log('');
  console.log('  %-18s %10s %10s %12s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'caso'.padEnd(18) + 'cume min'.padStart(10) + 'base max'.padStart(10) + 'variacao'.padStart(12));
  console.log('  ' + '-'.repeat(52));
  console.log('  ' + 'A. com o fill'.padEnd(18)
    + String(v.A.cumeMin).padStart(10) + String(v.A.baseMax).padStart(10)
    + String(v.A.variacao).padStart(12));
  console.log('  ' + 'B. sem o fill'.padEnd(18)
    + String(v.B.cumeMin).padStart(10) + String(v.B.baseMax).padStart(10)
    + String(v.B.variacao).padStart(12));

  console.log('\n' + '='.repeat(74));
  console.log(' A LEITURA');
  console.log('='.repeat(74));

  const ganho = v.B.variacao - v.A.variacao;
  console.log('\n  a variacao sem o `fill` .... ' + v.B.variacao);
  console.log('  a variacao com o `fill` .... ' + v.A.variacao);
  console.log('  o ganho .................... ' + (ganho > 0 ? '+' : '') + ganho);

  if (ganho > 15) {
    console.log('\n  >>> O CAMPO DAS PONTAS E O CULPADO: sem ele o perfil mede '
      + v.B.variacao + '.');
    console.log('      *Ele pinta a cor CHEIA em tres bandas por cima das barras.*');
  } else if (ganho > 3) {
    console.log('\n  >>> O campo pesa um pouco (' + ganho + '), mas nao e a causa toda.');
  } else {
    console.log('\n  >>> O CAMPO NAO E A CAUSA. *O perfil continua apagado sem ele.*');
    console.log('      *Falta outro suspeito.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
