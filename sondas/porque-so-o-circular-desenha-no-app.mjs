#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/porque-so-o-circular-desenha-no-app.mjs
 *
 * ===========================================================================
 * O DEFEITO, medido no app a correr
 * ===========================================================================
 * `sondas/as-16-no-app-limpo.mjs`, com o canvas limpo antes de cada uma:
 *
 *     circular|* ....... 8.495 a 12.148 px   ** desenham **
 *     as outras 12 ..... ** 0 px **          *e o mesmo hash (o canvas vazio)*
 *
 * ***No canvas isolado as 16 desenham. No app, so' o `circular` desenha.***
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * *O `circular` e' o `ESTILO_PADRAO`.* **As outras 12 partilham algo que ele
 * nao tem.**
 *
 * *Hipotese: o `estoque` de tinta e' do `circular` porque:
 *
 *   (a) o `definirOEqualizador` NAO aplica `estilo` (so' `ligado`)?
 *   (b) o loop so' desenha quando estilo === 'circular'?
 *   (c) o clip deixa tudo de fora?
 *
 * **Esta sonda le' o estado DEPOIS de cada definirOEqualizador** — *se o
 * estilo mudou, (a) esta' de fora.*
 */

const FUNCAO = `
async (parametros) => {
  const { combinacoes } = parametros;
  const passos = [];
  const dizer = (m) => passos.push(m);

  const canvas = document.querySelector('#vitrine-visualizador');
  const ctx = canvas && canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { erro: 'sem contexto', passos };

  const definidor = globalThis.definirOEqualizador
    || (globalThis.Roquetify && globalThis.Roquetify.definirOEqualizador);
  const leitor = globalThis.lerOEqualizador
    || (globalThis.Roquetify && globalThis.Roquetify.lerOEqualizador);

  if (typeof definidor !== 'function') return { erro: 'sem definirOEqualizador', passos };
  if (typeof leitor !== 'function') return { erro: 'sem lerOEqualizador', passos };

  const medir = () => {
    const w = canvas.width, h = canvas.height;
    const img = ctx.getImageData(0, 0, w, h);
    let n = 0;
    for (let k = 3; k < img.data.length; k += 4) if (img.data[k] > 32) n++;
    return n;
  };

  const resultados = [];
  for (const c of combinacoes) {
    // limpar
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // aplicar
    const ok = definidor({ ligado: true, estilo: c.estilo, forma: c.forma, modo: c.modo });
    // LER o que ficou — *e' esta leitura que separa «nao aplicou» de «aplicou e nao desenhou»*
    const lido = leitor();
    await new Promise((k) => setTimeout(k, 150));

    resultados.push({
      pedido: c.estilo + '|' + c.forma + '|' + c.modo,
      ok,
      lidoEstilo: lido.estilo, lidoForma: lido.forma, lidoModo: lido.modo,
      lidoLigado: lido.ligado,
      tinta: medir(),
    });
  }

  return { passos, resultados };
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

  console.log('='.repeat(84));
  console.log(' PORQUE SO O CIRCULAR DESENHA NO APP');
  console.log('='.repeat(84));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const combos = [
    { estilo: 'circular', forma: 'barras', modo: 'espelhado' },
    { estilo: 'normal', forma: 'barras', modo: 'espelhado' },
    { estilo: 'curva', forma: 'barras', modo: 'espelhado' },
    { estilo: 'segmentos', forma: 'barras', modo: 'espelhado' },
  ];

  const expr = `(${FUNCAO})(${JSON.stringify({ combinacoes: combos })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  console.log('\n  %-28s %10s %10s %10s %10s %8s'
    .replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'pedido'.padEnd(28) + 'ok'.padStart(10)
    + 'lido.estilo'.padStart(13) + 'lido.forma'.padStart(12)
    + 'lido.modo'.padStart(12) + 'tinta'.padStart(9));
  console.log('  ' + '-'.repeat(82));

  for (const x of v.resultados) {
    console.log('  ' + String(x.pedido).padEnd(28)
      + String(x.ok).padStart(10)
      + String(x.lidoEstilo).padStart(13)
      + String(x.lidoForma).padStart(12)
      + String(x.lidoModo).padStart(12)
      + String(x.tinta).padStart(9));
  }

  console.log('\n' + '='.repeat(84));
  console.log(' LEITURA');
  console.log('='.repeat(84));
  const aplica = v.resultados.every((x) => x.lidoEstilo === String(x.pedido).split('|')[0]);
  console.log('\n  o `definirOEqualizador` APLICA o estilo? ' + (aplica ? 'SIM' : 'NAO'));
  if (!aplica) {
    console.log('\n  >>> O ESTADO NAO MUDA. *O defeito esta no `definirOEqualizador`.');
  } else {
    console.log('\n  >>> O ESTADO MUDA e o desenho nao aparece. *O defeito esta no laco,');
    console.log('      no `clip`, ou em ter sido desenhado fora do quadro lido.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
