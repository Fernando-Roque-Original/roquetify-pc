/**
 * language: JavaScript (ESM) — sonda do COMPRIMENTO com o sinal do app
 * file: sondas/o-comprimento-com-o-sinal-do-app.mjs
 *
 * ===========================================================================
 * O QUE A IMAGEM DO OPERADOR MOSTRA
 * ===========================================================================
 * *Com a sensibilidade a `110 %`, as barras sao **curtas e quase iguais** —
 * *uma coroa fina de espinhos, nao um espectro com dentes de alturas
 * diferentes.*
 *
 * A CONTA, com o `ladoDoAro = 261` (o aro a `55 %` do disco de `475`)::
 *
 *     `r0` ................ `130,5 px`   (a barra nasce na capa)
 *     `espaco` ............ `103,5 px`   (`raioDoCanvas - 3 - r0`)
 *     `comprimentoMaximo` . `~ 99 px`
 *     `comprimento` ....... `bruto * 99`
 *
 * ***Logo `bruto = 0,3` da' `30 px` de barra — *um terco do que cabe.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE — o `bruto` REAL, e nao o de um sintetico
 * ===========================================================================
 * *Le^ as 48 bandas do app, passa-as pelo analisador do modulo com **a
 * sensibilidade real**, e mede:*
 *
 *     a altura de cada banda (`0..1`)
 *     o comprimento que o `desenhar` lhe daria
 *     quantas chegam a metade do curso
 *
 * ***Se quase nenhuma chegar, o problema e' o GANHO — e nao o curso.***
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
  const r = { passos: [] };
  const dizer = (m) => r.passos.push(m);

  const R = globalThis.Roquetify || {};
  const ler = globalThis.lerOEqualizador;
  const pref = typeof ler === 'function' ? ler() : {};
  dizer('estilo: ' + pref.estilo + ' · forma: ' + pref.forma + ' · sensibilidade: ' + pref.sensibilidade);

  const fn = R.__noDoVisualizador;
  const no = typeof fn === 'function' ? fn() : null;
  if (!no || !no.bandas) { r.erro = 'sem bandas'; return r; }

  // *as 48 bandas REAIS*
  const bytes = Array.from(no.bandas);
  dizer('bandas: max=' + Math.max(...bytes) + ' vivas=' + bytes.filter((x) => x > 8).length);

  // *o analisador do modulo, com a sensibilidade real*
  const mod = await import('./src/visualizador.mjs?bust=' + Date.now());
  const an = mod.criarAnalisador({ bandas: 48, sensibilidade: pref.sensibilidade ?? 1.2 });
  let alturas = null;
  for (let k = 0; k < 6; k++) alturas = an.atualizar(bytes, 1 / 30);
  const arr = Array.from(alturas);

  const max = Math.max(...arr);
  const media = arr.reduce((a, c) => a + c, 0) / arr.length;
  dizer('as alturas: max=' + max.toFixed(3) + ' media=' + media.toFixed(3)
    + ' > 0.5: ' + arr.filter((x) => x > 0.5).length + ' de 48');

  // *e o comprimento que o desenho lhes da*
  const des = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const g = des.geometriaDoAnel(475, 475, 48, 261);
  const comprimentos = arr.map((b) => Math.min(1, Math.max(0, b)) * g.comprimentoMaximo);
  dizer('');
  dizer('o curso ......... ' + g.comprimentoMaximo.toFixed(1) + ' px');
  dizer('o r0 ............ ' + g.r0.toFixed(1) + ' px');
  dizer('o maior comprimento .. ' + Math.max(...comprimentos).toFixed(1) + ' px  ('
    + Math.round(100 * Math.max(...comprimentos) / g.comprimentoMaximo) + ' % do curso)');
  dizer('o comprimento medio .. ' + (comprimentos.reduce((a, c) => a + c, 0) / 48).toFixed(1) + ' px  ('
    + Math.round(100 * (comprimentos.reduce((a, c) => a + c, 0) / 48) / g.comprimentoMaximo) + ' % do curso)');

  r.alturas = arr;
  r.comprimentoMaximo = g.comprimentoMaximo;
  r.maxComprimento = Math.max(...comprimentos);
  return r;
})()`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(80));
  console.log(' O COMPRIMENTO COM O SINAL DO APP — quanto do curso a barra percorre');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 200));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log();
  for (const p of v.passos) console.log('  ' + p);

  console.log('\n  --- as 48 alturas ---');
  let linha = '  ';
  for (const a of v.alturas) {
    linha += a < 0.1 ? '.' : a < 0.25 ? '-' : a < 0.5 ? '+' : a < 0.75 ? '#' : '@';
  }
  console.log(linha);
  console.log('  (. <0.1   - <0.25   + <0.5   # <0.75   @ >=0.75)');

  console.log('\n' + '='.repeat(80));
  console.log(' A LEITURA');
  console.log('='.repeat(80));

  const pctMax = Math.round(100 * v.maxComprimento / v.comprimentoMaximo);
  if (pctMax < 60) {
    console.log('\n  >>> A BARRA MAIS COMPRIDA usa so\' ' + pctMax + ' % do curso.');
    console.log('      ***O problema e\' o GANHO, nao o curso:** *a altura maxima e\' baixa.');
    console.log('      *Aumentar o curso nao muda nada — *as barras ficam todas mais');
    console.log('      compridas na mesma proporcao, e o desenho continua achatado.*');
  } else {
    console.log('\n  >>> A barra mais comprida usa ' + pctMax + ' % do curso — *ha\' margem.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
