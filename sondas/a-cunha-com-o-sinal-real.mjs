/**
 * language: JavaScript (ESM) — sonda da cunha com o sinal REAL do app
 * file: sondas/a-cunha-com-o-sinal-real.mjs
 *
 * ===========================================================================
 * O QUE ESTA RONDA PERGUNTA
 * ===========================================================================
 * *A cunha foi medida com um sinal **sintetico** que cai a `0,04` nas pontas:*
 *
 *     a silhueta varia ...... `142,2` a `230,2 px`   =  **`88 px`**
 *     a irregularidade ...... **`9,1 %`**
 *
 * ***Mas o app recebe outro sinal.*** *E' possivel que, com o sinal real, a
 * cunha seja muito menor — *ou muito maior.*
 *
 * > ### ***«A cunha que eu vi e' a cunha DO SINAL SINTETICO. *E preciso
 * > ### medi-la com o sinal que o operador ouve.»***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * *Le^ as bandas reais do app, passa-as pelo analisador com a sensibilidade
 * real, e mede a silhueta do anel — *como a `a-cunha-do-anel-medida.mjs`, mas
 * com o sinal verdadeiro.*
 *
 * *E faz o mesmo com tres sinais sinteticos, para comparar:*
 *
 *     plano (`0,5` em todas) ..... *sem cunha por construcao*
 *     o do print (`0,04..1`) ...... *o que eu usei*
 *     o real ....................... *o que a app recebe*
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
  // A GUARDA: se a pagina esta' oculta, o requestAnimationFrame esta'
  // suspenso e o canvas mostra o ULTIMO quadro. Medir seria medir o passado.
  // (Sem backticks neste comentario: ele vive DENTRO de uma template string.)
  if (document.hidden === true) {
    return { erro: 'JANELA OCULTA - a sonda recusa medir. Traga a janela para a frente.' };
  }
  const LADO = 475;
  const des = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const vis = await import('./src/visualizador.mjs?bust=' + Date.now());

  const ler = globalThis.lerOEqualizador;
  const pref = typeof ler === 'function' ? ler() : {};
  const sensibilidade = pref.sensibilidade ?? 1.2;

  const g = des.geometriaDoAnel(LADO, LADO, 48, 261, 'serra');

  const medir = (alturas) => {
    const comprimentos = alturas.map((b) => Math.max(0, Math.min(1, b)) * g.comprimentoMaximo);
    const raios = comprimentos.map((c) => g.r0 + c);
    const media = raios.reduce((a, c) => a + c, 0) / raios.length;
    const desvios = raios.map((r) => Math.abs(r - media));
    const desvioMedio = desvios.reduce((a, c) => a + c, 0) / desvios.length;
    return {
      min: +Math.min(...raios).toFixed(1),
      max: +Math.max(...raios).toFixed(1),
      amplitude: +(Math.max(...raios) - Math.min(...raios)).toFixed(1),
      irregularidade: +(desvioMedio / media * 100).toFixed(1),
    };
  };

  const r = { sensibilidade, r0: +g.r0.toFixed(1), curso: +g.comprimentoMaximo.toFixed(1), casos: [] };

  // --- 1. o sinal REAL ---
  const R = globalThis.Roquetify || {};
  const fn = R.__noDoVisualizador;
  const no = typeof fn === 'function' ? fn() : null;
  if (no && no.bandas) {
    const bytes = Array.from(no.bandas);
    const an = vis.criarAnalisador({ bandas: 48, sensibilidade });
    let alturas = null;
    for (let k = 0; k < 8; k++) alturas = an.atualizar(bytes, 1 / 30);
    const arr = Array.from(alturas);
    r.casos.push({ nome: 'o sinal REAL', alturas: arr.map((x) => +x.toFixed(2)), ...medir(arr) });
  }

  // --- 2. o sintetico do print ---
  const doPrint = Array.from({ length: 48 }, (_, k) => {
    const p = k / 48;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });
  r.casos.push({ nome: 'o sintetico do print', ...medir(doPrint) });

  // --- 3. plano ---
  const plano = new Array(48).fill(0.5);
  r.casos.push({ nome: 'plano (0,5 em todas)', ...medir(plano) });

  return r;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(80));
  console.log(' A CUNHA COM O SINAL REAL — e nao so com o do print');
  console.log('='.repeat(80));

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

  console.log('\n  a sensibilidade .. ' + v.sensibilidade);
  console.log('  o `r0` ........... ' + v.r0 + ' px');
  console.log('  o curso .......... ' + v.curso + ' px');

  console.log('\n  %-22s %8s %8s %10s %8s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'sinal'.padEnd(22) + 'min'.padStart(8) + 'max'.padStart(8)
    + 'amplitude'.padStart(11) + 'irreg.'.padStart(8));
  console.log('  ' + '-'.repeat(60));

  for (const c of v.casos) {
    console.log('  ' + c.nome.padEnd(22)
      + String(c.min).padStart(8) + String(c.max).padStart(8)
      + String(c.amplitude).padStart(11)
      + String(c.irregularidade + ' %').padStart(8));
  }

  const real = v.casos.find((c) => c.nome.includes('REAL'));
  if (real && real.alturas) {
    console.log('\n  --- as 48 alturas REAIS ---');
    let linha = '  ';
    for (const a of real.alturas) {
      linha += a < 0.1 ? '.' : a < 0.25 ? '-' : a < 0.5 ? '+' : a < 0.75 ? '#' : '@';
    }
    console.log(linha);
  }

  console.log('\n' + '='.repeat(80));
  console.log(' A LEITURA');
  console.log('='.repeat(80));

  const print = v.casos.find((c) => c.nome.includes('sintetico'));
  if (real && print) {
    console.log('\n  a cunha do print ......... ' + print.irregularidade + ' %');
    console.log('  a cunha com o sinal real . ' + real.irregularidade + ' %');
    console.log('');
    if (real.irregularidade < print.irregularidade / 2) {
      console.log('  >>> Com o SINAL REAL a cunha e\' MENOS DA METADE.');
      console.log('      *A cunha que eu vi era a do sinal sintetico — *que cai a');
      console.log('      `0,04` nas pontas e produz a montanha mais exagerada possivel.*');
    } else if (real.irregularidade > print.irregularidade * 1.2) {
      console.log('  >>> Com o SINAL REAL a cunha e\' MAIOR do que no print.');
    } else {
      console.log('  >>> A cunha e\' parecida nos dois sinais.');
    }
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
