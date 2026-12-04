#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda do CONTORNO à volta da capa
 * file: sondas/quem-desenha-o-contorno-da-capa.mjs
 *
 * ===========================================================================
 * O QUE EU VI NO PRINT, e o que o codigo diz
 * ===========================================================================
 * *O print da vitrine mostra, à volta do disco:*
 *
 *     1. um **contorno ondulado** (amarelo-esverdeado)
 *     2. as **barras radiais** por cima/por fora
 *
 * *E eu disse «é o squiggle, e tem de sair».*
 *
 * ***E o codigo desmente-me:***
 *
 *     `const querOSquiggle = forma === 'onda';`
 *
 * *O print e' `forma: barras`. **O `querOSquiggle` e' `false` — o squiggle nao
 * desenha.***
 *
 * > ### ***«Vi um contorno e chamei-lhe um nome. *O codigo diz que esse nome
 * > ### nao corre nessa forma.»***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — desenha SEM cada peca, e compara
 * ===========================================================================
 * *Nao ha' como desligar pecas por parametro — *por isso mede-se o que cada
 * uma deixa:*
 *
 *     (a) o desenho completo
 *     (b) so' as barras (o `desenhar`, sem o halo do runtime)
 *
 * *E compara a tinta na **faixa do contorno** (perto do `r0`).*
 *
 * **Se o (b) nao tiver contorno, ele vem do halo. Se tiver, vem das barras.**
 */
const FUNCAO = `
async (parametros) => {
  const { lado, cor, alturas, ladoDoAro } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = [];

  // *a faixa do contorno: perto do r0, onde as barras nascem*
  const g = mod.geometriaDoAnel(lado, lado, alturas.length, ladoDoAro);

  for (const caso of [
    { nome: 'completo (barras)', comHalo: false },
    { nome: 'barras + halo', comHalo: true },
  ]) {
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    // *o halo do runtime desenha-se ANTES do desenhar*
    if (caso.comHalo) {
      mod.desenharOHalo(ctx, {
        largura: lado, altura: lado, fase: 0, cor,
        opacidade: 1, n: alturas.length, bater: 0,
      });
    }
    mod.desenhar(ctx, {
      alturas, largura: lado, altura: lado,
      forma: 'barras', estilo: 'circular', fase: 0, cor,
      tocando: 1, continuo: true, batida: 0, bater: 0, limpar: !caso.comHalo,
      ladoDoAro,
    });

    const img = ctx.getImageData(0, 0, lado, lado);
    const px = img.data;
    const cx = lado / 2, cy = lado / 2;

    // *a faixa de 8 px em volta do r0*
    const faixa = 8;
    let noContorno = 0, fora = 0;
    for (let y = 0; y < lado; y++) {
      for (let x = 0; x < lado; x++) {
        if (px[(y * lado + x) * 4 + 3] <= 32) continue;
        const d = Math.hypot(x - cx, y - cy);
        if (Math.abs(d - g.r0) <= faixa) noContorno++; else fora++;
      }
    }

    r.push({ nome: caso.nome, noContorno, fora, r0: Math.round(g.r0) });
    c.remove();
  }

  return r;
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
  console.log(' QUEM DESENHA O CONTORNO DA CAPA — o halo, ou as barras?');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alturas = Array.from({ length: N }, (_, k) => {
    const p = k / N;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, cor: '#ffd200', alturas, ladoDoAro: 261 })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!Array.isArray(v)) { console.log('  [erro] ' + JSON.stringify(v).slice(0, 200)); try { cdp.ws.close(); } catch {} return; }

  console.log('\n  %-22s %14s %10s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'caso'.padEnd(22) + 'na faixa do r0'.padStart(15) + 'fora'.padStart(10));
  console.log('  ' + '-'.repeat(48));

  for (const x of v) {
    console.log('  ' + x.nome.padEnd(22)
      + String(x.noContorno + ' px').padStart(15)
      + String(x.fora + ' px').padStart(10));
  }

  console.log('\n  (a faixa e\' de 8 px em volta do `r0` = ' + v[0].r0 + ' px)');

  console.log('\n' + '='.repeat(80));
  const sem = v[0], com = v[1];
  const diferenca = com.noContorno - sem.noContorno;
  console.log('  o halo acrescenta ' + diferenca + ' px na faixa do contorno');

  if (diferenca > sem.noContorno * 0.5) {
    console.log('\n  >>> O CONTORNO VEM DO HALO.');
    console.log('      *O `desenharOHalo` segue as pontas das barras, e como');
    console.log('      elas quase nao se movem, forma uma LINHA em volta.*');
  } else {
    console.log('\n  >>> O contorno vem das BARRAS, e nao do halo.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
