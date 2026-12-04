/**
 * language: JavaScript (ESM) — as tres opcoes do repouso, medidas
 * file: sondas/as-tres-opcoes-do-repouso.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * *O print `FINAL.png` mostrou uma **coroa uniforme** — *as barras quase todas
 * do mesmo comprimento, e a cunha de `6,0 %` sem se ver.*
 *
 * ***E o espectro deixou de se ler.***
 *
 * *A hipotese: o `REPOUSO_DA_BARRA = 0,18` (o valor do `swiftify`) levanta
 * tanto o chao que as barras fracas ficam todas iguais.*
 *
 * ===========================================================================
 * AS TRES OPCOES
 * ===========================================================================
 *     `A` .... `0,18`  — *o valor deles, o que esta'*
 *     `B` .... `0,08`  — *metade do efeito*
 *     `C` .... `0`     — *sem repouso (o que era: `m.amplitude`)*
 *
 * ===========================================================================
 * AS DUAS COISAS QUE INTERESSAM, e sao opostas
 * ===========================================================================
 *     a **CUNHA** ............ *quanto a silhueta varia* — *menos e' mais circular*
 *     o **ESPECTRO** ......... *quanto as barras diferem entre si* — *mais e' mais musical*
 *
 * ***A primeira quer o repouso ALTO; a segunda quer o repouso BAIXO.***
 * *E' essa a troca, e ela mede-se.*
 *
 * *Para o espectro, mede-se o DESVIO dos comprimentos ao comprimento medio:*
 * *um anel de barras iguais tem desvio `0`, e nao se le^.*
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
  const vis = await import('./src/visualizador.mjs?bust=' + Date.now());
  const LADO = 475;

  const ler = globalThis.lerOEqualizador;
  const pref = (typeof ler === 'function' ? ler() : null) || {};

  const R = globalThis.Roquetify || {};
  const fn = R.__noDoVisualizador;
  const no = typeof fn === 'function' ? fn() : null;
  const bytes = no && no.bandas ? Array.from(no.bandas) : null;

  const r = { sensibilidade: pref.sensibilidade, bandas: bytes ? bytes.filter((x) => x > 8).length : 0, max: bytes ? Math.max(...bytes) : 0, casos: [] };
  if (!bytes) { r.erro = 'sem bandas'; return r; }

  const g = des.geometriaDoAnel(LADO, LADO, 48, 264, 'serra');

  const medir = (alturas, repouso) => {
    const maximo = g.comprimentoMaximo;
    const comprimentos = alturas.map((b) => {
      const nivel = Math.max(0, Math.min(1, b));
      return Math.max(repouso, nivel * maximo);
    });
    const media = comprimentos.reduce((a, c) => a + c, 0) / comprimentos.length;
    const desvio = comprimentos.reduce((a, c) => a + Math.abs(c - media), 0) / comprimentos.length;
    const raios = comprimentos.map((c) => g.r0 + c);
    const mediaR = raios.reduce((a, c) => a + c, 0) / raios.length;
    const desvioR = raios.reduce((a, c) => a + Math.abs(c - mediaR), 0) / raios.length;
    return {
      cunha: +((desvioR / mediaR) * 100).toFixed(1),
      espectro: +((desvio / media) * 100).toFixed(1),
      min: +Math.min(...comprimentos).toFixed(1),
      max: +Math.max(...comprimentos).toFixed(1),
    };
  };

  // *as alturas com a sensibilidade REAL*
  const an = vis.criarAnalisador({ bandas: 48, sensibilidade: pref.sensibilidade ?? 1.2 });
  let alturas = null;
  for (let k = 0; k < 8; k++) alturas = an.atualizar(bytes, 1 / 30);
  const arr = Array.from(alturas);
  r.alturasMax = +Math.max(...arr).toFixed(3);
  r.alturasDesvio = +((arr.reduce((a, c) => a + Math.abs(c - (arr.reduce((a2, c2) => a2 + c2, 0) / arr.length)), 0) / arr.length) * 100).toFixed(1);

  const maximo = g.comprimentoMaximo;
  for (const [nome, fracao] of [['A (0,18)', 0.18], ['B (0,08)', 0.08], ['C (sem repouso)', 0]]) {
    const repouso = Math.max(g.larguraBarra, maximo * fracao);
    r.casos.push({ nome, repouso: +repouso.toFixed(1), ...medir(arr, repouso) });
  }

  r.r0 = +g.r0.toFixed(1);
  r.curso = +maximo.toFixed(1);
  return r;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(80));
  console.log(' AS TRES OPCOES DO REPOUSO — a cunha contra o espectro');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  a sensibilidade .. ' + v.sensibilidade + '   (o padrao e 1,2)');
  console.log('  as bandas ........ ' + v.bandas + ' vivas · max=' + v.max);
  console.log('  as alturas ....... max=' + v.alturasMax + ' · desvio=' + v.alturasDesvio + ' %');
  console.log('  o `r0` ........... ' + v.r0 + ' px · o curso ' + v.curso + ' px');

  console.log('\n  %-16s %8s %9s %10s %9s %8s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'opcao'.padEnd(16) + 'repouso'.padStart(8) + 'a cunha'.padStart(9)
    + 'o espectro'.padStart(11) + 'o min'.padStart(9) + 'o max'.padStart(8));
  console.log('  ' + '-'.repeat(64));

  for (const c of v.casos) {
    console.log('  ' + c.nome.padEnd(16)
      + String(c.repouso + ' px').padStart(8)
      + String(c.cunha + ' %').padStart(9)
      + String(c.espectro + ' %').padStart(11)
      + String(c.min).padStart(9)
      + String(c.max).padStart(8));
  }

  console.log('\n' + '='.repeat(80));
  console.log(' A TROCA, dita');
  console.log('='.repeat(80));
  console.log('\n  *A `cunha` quer o repouso ALTO. O `espectro` quer o repouso BAIXO.*');
  console.log('  *E sao a mesma coisa vista de dois lados:*');
  console.log('');
  const A = v.casos[0], B = v.casos[1], C = v.casos[2];
  console.log('  A (0,18) .. cunha ' + A.cunha + ' %  ·  espectro ' + A.espectro + ' %');
  console.log('  B (0,08) .. cunha ' + B.cunha + ' %  ·  espectro ' + B.espectro + ' %');
  console.log('  C (0) .... cunha ' + C.cunha + ' %  ·  espectro ' + C.espectro + ' %');
  console.log('');
  if (C.espectro > A.espectro * 1.5) {
    console.log('  >>> O repouso custa AO ESPECTRO: ' + A.espectro + ' % contra ' + C.espectro + ' %.');
    console.log('      *O `0,18` do `swiftify` achata as barras fracoas num painel de 48 bandas');
    console.log('      *— *e no anel o efeito e o mesmo.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
