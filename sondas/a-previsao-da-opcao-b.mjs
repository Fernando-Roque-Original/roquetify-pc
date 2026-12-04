/**
 * language: JavaScript (ESM) — a PREVISAO da opcao B, sem a aplicar
 * file: sondas/a-previsao-da-opcao-b.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA EXISTE
 * ===========================================================================
 * *A opcao B — as barras a crescerem DE FORA PARA DENTRO — nunca foi medida.*
 * *So' foi descrita.*
 *
 * ***E aplicar sem medir e' o que eu fiz a sessao inteira.***
 *
 * ===========================================================================
 * O QUE A B MUDA
 * ===========================================================================
 *     agora .. a barra nasce em `r0` (a capa) e cresce para FORA
 *              ate' `r0 + comprimento`
 *
 *     B ...... a barra nasce no RAIO DO CANVAS e cresce para DENTRO
 *              ate' `raioDoCanvas - comprimento`
 *
 * ***A borda externa deixa de depender do sinal: e' sempre o raio do canvas.***
 * *E a borda interna e' que varia — *mas a capa tapa-a.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE — as tres coisas que interessam
 * ===========================================================================
 *     1. a IRREGULARIDADE da silhueta de FORA  (*o que se ve'*)
 *     2. o COMPRIMENTO visivel de cada barra   (*fora da capa*)
 *     3. quanta tinta fica debaixo da capa     (*desperdicio*)
 *
 * *Com o sinal real do app, e com o sintetico do print — *para comparar.*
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
  const LADO = 475;
  const des = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const g = des.geometriaDoAnel(LADO, LADO, 48, 264, 'serra');

  const raioDoCanvas = LADO / 2;
  const raioDaCapa = 264 / 2;

  // *as alturas REAIS do app*
  const R = globalThis.Roquetify || {};
  const fn = R.__noDoVisualizador;
  const no = typeof fn === 'function' ? fn() : null;
  let reais = null;
  if (no && no.bandas) {
    const vis = await import('./src/visualizador.mjs?bust=' + Date.now());
    const ler = globalThis.lerOEqualizador;
    const pref = typeof ler === 'function' ? ler() : {};
    const an = vis.criarAnalisador({ bandas: 48, sensibilidade: pref.sensibilidade ?? 1.2 });
    let a = null;
    for (let k = 0; k < 8; k++) a = an.atualizar(Array.from(no.bandas), 1 / 30);
    reais = Array.from(a);
  }

  const doPrint = Array.from({ length: 48 }, (_, k) => {
    const p = k / 48;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  const medir = (alturas, nome) => {
    // *o comprimento que a barra teria*
    const comprimentos = alturas.map((b) => Math.max(0, Math.min(1, b)) * g.comprimentoMaximo);

    // --- AGORA: a barra nasce na capa e cresce para FORA ---
    const foraAgora = comprimentos.map((c) => g.r0 + c);
    const visivelAgora = comprimentos.map((c) => Math.max(0, (g.r0 + c) - raioDaCapa));

    // --- B: a barra nasce no canvas e cresce para DENTRO ---
    // *a borda externa e' FIXA no raio do canvas, menos a folga e meia barra*
    const bordaB = raioDoCanvas - 3 - g.m.espessura / 2;
    const foraB = comprimentos.map(() => bordaB);
    // *o comprimento visto: o que sai de dentro da capa*
    const visivelB = comprimentos.map((c) => Math.max(0, bordaB - Math.max(raioDaCapa, bordaB - c)));

    const irregular = (raios) => {
      const media = raios.reduce((a, c) => a + c, 0) / raios.length;
      const dm = raios.reduce((a, c) => a + Math.abs(c - media), 0) / raios.length;
      return +(dm / media * 100).toFixed(1);
    };
    const media = (arr) => +(arr.reduce((a, c) => a + c, 0) / arr.length).toFixed(1);

    return {
      nome,
      agora: {
        irregularidade: irregular(foraAgora),
        comprimentoVisivelMedio: media(visivelAgora),
        comprimentoVisivelMax: +Math.max(...visivelAgora).toFixed(1),
      },
      b: {
        irregularidade: irregular(foraB),
        comprimentoVisivelMedio: media(visivelB),
        comprimentoVisivelMax: +Math.max(...visivelB).toFixed(1),
      },
    };
  };

  const r = {
    r0: +g.r0.toFixed(1),
    curso: +g.comprimentoMaximo.toFixed(1),
    raioDoCanvas,
    raioDaCapa,
    casos: [],
  };
  if (reais) r.casos.push(medir(reais, 'o sinal REAL'));
  r.casos.push(medir(doPrint, 'o sintetico do print'));
  return r;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(82));
  console.log(' A PREVISAO DA OPCAO B — as barras de fora para dentro');
  console.log('='.repeat(82));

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

  console.log('\n  o `r0` ........... ' + v.r0 + ' px');
  console.log('  o curso .......... ' + v.curso + ' px');
  console.log('  o raio do canvas . ' + v.raioDoCanvas + ' px');
  console.log('  o raio da capa ... ' + v.raioDaCapa + ' px');

  for (const c of v.casos) {
    console.log('\n  === ' + c.nome + ' ===');
    console.log('    %-26s %12s %12s'.replace(/%-?\\d+s/g, (m) => m));
    console.log('    ' + 'o quê'.padEnd(26) + 'AGORA'.padStart(12) + 'opcao B'.padStart(13));
    console.log('    ' + '-'.repeat(52));
    console.log('    ' + 'a irregularidade'.padEnd(26)
      + String(c.agora.irregularidade + ' %').padStart(12)
      + String(c.b.irregularidade + ' %').padStart(13));
    console.log('    ' + 'o comprimento medio visto'.padEnd(26)
      + String(c.agora.comprimentoVisivelMedio + ' px').padStart(12)
      + String(c.b.comprimentoVisivelMedio + ' px').padStart(13));
    console.log('    ' + 'o comprimento maximo visto'.padEnd(26)
      + String(c.agora.comprimentoVisivelMax + ' px').padStart(12)
      + String(c.b.comprimentoVisivelMax + ' px').padStart(13));
  }

  console.log('\n' + '='.repeat(82));
  console.log(' A LEITURA');
  console.log('='.repeat(82));

  const real = v.casos.find((c) => c.nome.includes('REAL'));
  if (real) {
    console.log('\n  com o sinal REAL:');
    console.log('    a irregularidade ... ' + real.agora.irregularidade + ' %  ->  '
      + real.b.irregularidade + ' %');
    console.log('    o comprimento medio  ' + real.agora.comprimentoVisivelMedio + ' px -> '
      + real.b.comprimentoVisivelMedio + ' px');

    const ganhaForma = real.b.irregularidade < real.agora.irregularidade;
    const ganhaComprimento = real.b.comprimentoVisivelMedio >= real.agora.comprimentoVisivelMedio;

    console.log('');
    if (ganhaForma && ganhaComprimento) {
      console.log('  >>> A OPCAO B GANHA NOS DOIS: *mais circular E mais comprida.*');
    } else if (ganhaForma) {
      console.log('  >>> A B da forma (mais circular) mas PERDE comprimento.');
      console.log('      *E o operador pediu barras MAIS COMPRIDAS.*');
    } else {
      console.log('  >>> A B NAO melhora a forma com este sinal.');
    }
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
