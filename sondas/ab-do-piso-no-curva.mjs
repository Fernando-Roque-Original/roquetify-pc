#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de A/B do piso
 * file: sondas/ab-do-piso-no-curva.mjs
 *
 * ===========================================================================
 * O FATO ESTRANHO
 * ===========================================================================
 * `sondas/os-tres-desenhos-com-o-piso-novo.mjs` deu:
 *
 *     `curva|barras|esp` ... `9.538`  (a documentacao esperava `31.577`)
 *
 * ***Mas o `desenharCurva` nao le' o `PISO_DO_RAIO`.*** *O diff do ficheiro
 * mostra **duas linhas** de codigo mudadas:*
 *
 *     `PISO_DO_RAIO   0.35 -> 0.02`
 *     `comprimentoMaximo` do laco das barras
 *
 * ---------------------------------------------------------------------------
 * A SUSPEITA, e e' de instrumento
 * ---------------------------------------------------------------------------
 * *O `31.577` da documentacao foi medido com o canvas de **`480`** e um
 * sintetico de **`36`** bandas* (`as-combinacoes-medidas.mjs`).
 *
 * ***Esta sonda usa o canvas de `480` e um sintetico de `48` bandas.***
 *
 * *O `curva` desenha uma montanha gaussiana cujo pico depende do numero de
 * bandas e da forma do sinal —* **e `48` bandas com este sinal pode dar uma
 * montanha muito mais estreita que `36` bandas com o outro.**
 *
 * > ### ***"Comparar dois numeros medidos com sujeitos diferentes, e chamar
 * > ### a diferenca de regressao, e' o erro que eu ja' fiz cinco vezes."***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * Desenha o `curva|barras|espelhado` com:
 *
 *     (a) 48 bandas, o sinal desta sessao
 *     (b) 36 bandas, o sinal das sondas antigas
 *
 * *E reporta os dois numeros.* *Se o (b) der o `31.577`, a "regressao" era o
 * instrumento.*
 */
const FUNCAO = `
async (parametros) => {
  const { lado, casos, cor } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = [];

  for (const caso of casos) {
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    mod.desenhar(ctx, {
      alturas: caso.alturas, largura: lado, altura: lado,
      forma: 'barras', estilo: 'curva', fase: 0, cor,
      tocando: 1, continuo: caso.continuo, batida: 0, bater: 0, limpar: true,
    });

    const img = ctx.getImageData(0, 0, lado, lado);
    const px = img.data;
    let tinta = 0;
    for (let k = 3; k < px.length; k += 4) if (px[k] > 32) tinta++;

    r.push({ nome: caso.nome, n: caso.alturas.length, tinta });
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

  console.log('='.repeat(80));
  console.log(' A/B DO PISO NO CURVA — 48 bandas contra 36 bandas');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  // *O sinal ORIGINAL da documentacao (`as-combinacoes-medidas.mjs` L126):*
  // **`0.25 + 0.65 * |sin(i * 0.7)|`** - *forte e oscilante, nunca abaixo de 0,25.*
  // *Era este que deu o `31.577`, e nao a gaussiana desta sessao.*
  const s48 = Array.from({ length: 48 }, (_, i) => 0.25 + 0.65 * Math.abs(Math.sin(i * 0.7)));
  // *o mesmo sinal, com 36 bandas*
  const s36 = Array.from({ length: 36 }, (_, i) => 0.25 + 0.65 * Math.abs(Math.sin(i * 0.7)));

  const casos = [
    { nome: 'curva|esp · 48 bandas', alturas: s48, continuo: false },
    { nome: 'curva|esp · 36 bandas', alturas: s36, continuo: false },
    { nome: 'curva|cont · 48 bandas', alturas: s48, continuo: true },
    { nome: 'curva|cont · 36 bandas', alturas: s36, continuo: true },
  ];

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, casos, cor: '#ff00ff' })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  console.log('\n  %-26s %6s %10s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'caso'.padEnd(26) + 'bandas'.padStart(6) + 'tinta'.padStart(10));
  console.log('  ' + '-'.repeat(46));

  for (const x of v) {
    console.log('  ' + x.nome.padEnd(26) + String(x.n).padStart(6) + String(x.tinta).padStart(10));
  }

  console.log('\n' + '='.repeat(80));
  console.log(' A COMPARACAO COM O NUMERO DA DOCUMENTACAO');
  console.log('='.repeat(80));
  const esp = v.find((x) => x.nome.includes('36') && x.nome.includes('esp'));
  if (esp) {
    const dif = Math.round(100 * (esp.tinta - 31577) / 31577);
    console.log('\n  documentacao (36 bandas) ... 31.577');
    console.log('  medido agora (36 bandas) ... ' + esp.tinta
      + '   (' + (dif > 0 ? '+' : '') + dif + ' %)');
    if (Math.abs(dif) <= 10) {
      console.log('\n  >>> O NUMERO BATE. *A "regressao" era comparar 48 bandas com 36.*');
    } else {
      console.log('\n  >>> NAO bate. *A regressao e\' real.*');
    }
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
