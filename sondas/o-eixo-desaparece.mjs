/**
 * language: JavaScript (ESM) — o eixo do `curva` desaparece com a capa?
 * file: sondas/o-eixo-desaparece.mjs
 *
 * ===========================================================================
 * A CORRECCAO, e a falta de prova
 * ===========================================================================
 * *METI no `desenhar`:*
 *
 *     `const haCapaNoMeio = Boolean(ladoDoAro && ladoDoAro > 0);`
 *     `if (!continuo && !haCapaNoMeio) { ...o eixo... }`
 *
 * ***E os testes ficaram a `1955/1955`.*** *Mas os `4` tracos do `curva|barras`
 * nao mudaram, e as larguras (`1.0`, `11.0`, `5.0`) **nao incluem** os `2,85`
 * do eixo.*
 *
 * > ### ***«Logo os `4` tracos nunca incluíram o eixo — *e eu nao tenho prova
 * > ### visual de que ele desapareceu.»***
 *
 * ===========================================================================
 * A PROVA — desenhar com e sem `ladoDoAro`
 * ===========================================================================
 *   1. `curva|barras` com `ladoDoAro: 0`   .. *o eixo DEVE estar*
 *   2. `curva|barras` com `ladoDoAro: 261` .. *o eixo NAO deve estar*
 *
 * *Conta-se a tinta numa FAIXA HORIZONTAL centrada no `y` do eixo, e compara-se.*
 * *Se a tinta da faixa cair muito no (2), o eixo desapareceu.*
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

  const r = [];

  const medir = (ladoDoAro) => {
    const c = document.createElement('canvas');
    c.width = LADO; c.height = LADO;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const estilos = new Map();
    const espiao = new Proxy(ctx, {
      get(alvo, prop) {
        if (prop === 'stroke') {
          return () => {
            const k = alvo.lineWidth.toFixed(2) + ' @ a' + alvo.globalAlpha.toFixed(2);
            estilos.set(k, (estilos.get(k) || 0) + 1);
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
      forma: 'barras', estilo: 'curva', fase: 0.4, cor: '#ffd200',
      tocando: 1, continuo: false, batida: 0.3, bater: 0.4,
      limpar: true, ladoDoAro, corte: 'serra',
    });

    // *a faixa do eixo: y = altura - fracaoDaBase * altura*
    // *fracaoDaBase e' 0,5 no espelhado — logo y = 237,5*
    const img = ctx.getImageData(0, 0, LADO, LADO);
    const px = img.data;
    let naFaixa = 0;
    for (let y = 234; y <= 241; y++) {
      for (let x = 0; x < LADO; x++) {
        if (px[(y * LADO + x) * 4 + 3] > 32) naFaixa++;
      }
    }

    c.remove();
    return { naFaixa, estilos: [...estilos.entries()].sort((a, b) => b[1] - a[1]) };
  };

  r.push({ nome: 'SEM aro (o eixo deve estar)', ...medir(0) });
  r.push({ nome: 'COM aro 261 (o eixo nao)', ...medir(261) });
  return r;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(76));
  console.log(' O EIXO DESAPARECE COM A CAPA? — a prova pela faixa horizontal');
  console.log('='.repeat(76));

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

  for (const x of v) {
    console.log('\n  ' + x.nome);
    console.log('    a tinta na faixa do eixo (y 234..241) .. ' + x.naFaixa + ' px');
    console.log('    os `stroke` .......................... ' + JSON.stringify(x.estilos));
  }

  console.log('\n' + '='.repeat(76));
  console.log(' A LEITURA');
  console.log('='.repeat(76));
  const sem = v[0], com = v[1];
  const diferenca = sem.naFaixa - com.naFaixa;
  console.log('\n  a faixa, sem aro .... ' + sem.naFaixa);
  console.log('  a faixa, com aro .... ' + com.naFaixa);
  console.log('  a diferenca ......... ' + diferenca);

  if (diferenca > 600) {
    console.log('\n  >>> O EIXO DESAPARECE COM A CAPA.');
    console.log('      *A faixa perde ' + diferenca + ' px — *e sao os `475 x 2,85` do eixo.*');
  } else if (Math.abs(diferenca) < 200) {
    console.log('\n  >>> A CORRECCAO NAO TEM EFEITO: a faixa e a mesma.');
    console.log('      *O eixo nao esta a ser escondido — *ou nao e este o eixo.*');
  } else {
    console.log('\n  >>> A faixa muda ' + diferenca + ' px — *mas não o suficiente para ser o eixo todo.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
