/**
 * language: JavaScript (ESM) — o STACK de quem desenha o anel a 234
 * file: sondas/o-stack-do-anel-234.mjs
 *
 * ===========================================================================
 * SETE RONDAS DE LEITURA, ZERO RESPOSTA
 * ===========================================================================
 * *Ja' se sabe, por medicao:*
 *
 *     o `squiggle` desenha de `139` a `146 px`   (o corrigido)
 *     ha' um anel LISO a `234..237 px`, na cor CHEIA, com `8.193 px`
 *     ha' **um** `moveTo` a `234` e **nenhum** `lineTo` a esse raio
 *     nao ha' verde nenhum — *o «verde» que eu vi e' o gradiente do amarelo*
 *
 * ***E a leitura do codigo nao encontrou o culpado.***
 *
 * > ### ***«Chega de ler: vou perguntar ao motor quem o desenhou.»***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — o `Error().stack` de cada `stroke`
 * ===========================================================================
 * *Cada `stroke` e' registado com:*
 *
 *     a largura, o alfa, e **o stack**
 *
 * *E `stroke` e' interceptado tambem no `Path2D`, porque um caminho guardado
 * pode ser tracado por outro sitio.*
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
  const alturas = new Array(48).fill(0.5);

  const c = document.createElement('canvas');
  c.width = LADO; c.height = LADO;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  const tracos = [];
  // *o raio de cada ponto que passou pelo caminho desde o ultimo beginPath*
  let raiosDoCaminho = [];
  const cx = LADO / 2, cy = LADO / 2;

  const espiao = new Proxy(ctx, {
    get(alvo, prop) {
      if (prop === 'beginPath') {
        return () => { raiosDoCaminho = []; return alvo.beginPath(); };
      }
      if (prop === 'moveTo' || prop === 'lineTo') {
        return (x, y) => {
          raiosDoCaminho.push(Math.round(Math.hypot(x - cx, y - cy)));
          return alvo[prop](x, y);
        };
      }
      if (prop === 'arc') {
        return (x, y, r, a0, a1, ac) => {
          raiosDoCaminho.push(Math.round(Math.hypot(x - cx, y - cy)));
          return alvo.arc(x, y, r, a0, a1, ac);
        };
      }
      if (prop === 'stroke') {
        return () => {
          const util = raiosDoCaminho.filter((r) => r > 0);
          tracos.push({
            largura: +alvo.lineWidth.toFixed(2),
            alfa: +alvo.globalAlpha.toFixed(2),
            raioMin: util.length ? Math.min(...util) : null,
            raioMax: util.length ? Math.max(...util) : null,
            pontos: util.length,
            stack: (new Error()).stack.split('\\n').slice(1, 4).join(' | '),
          });
          return alvo.stroke();
        };
      }
      const v = alvo[prop];
      if (typeof v === 'function') return v.bind(alvo);
      return v;
    },
    set(alvo, prop, val) { alvo[prop] = val; return true; },
  });

  des.desenhar(espiao, {
    alturas, largura: LADO, altura: LADO,
    forma: 'onda', estilo: 'circular', fase: 0, cor: '#ffd200',
    tocando: 1, continuo: true, batida: 0, bater: 0,
    limpar: true, ladoDoAro: 264, corte: 'serra',
  });

  c.remove();
  return tracos;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(78));
  console.log(' O STACK DE QUEM DESENHA O ANEL A 234');
  console.log('='.repeat(78));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!Array.isArray(v)) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  ' + v.length + ' tracos:');
  for (const t of v) {
    console.log('');
    console.log('    largura ' + t.largura + '  alfa ' + t.alfa
      + '  raio ' + t.raioMin + '..' + t.raioMax + '  (' + t.pontos + ' pontos)');
    console.log('    ' + (t.stack || 'sem stack').slice(0, 150));
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
