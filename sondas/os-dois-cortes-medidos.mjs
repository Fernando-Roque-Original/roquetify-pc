/**
 * language: JavaScript (ESM) — sonda dos DOIS CORTES, lado a lado
 * file: sondas/os-dois-cortes-medidos.mjs
 *
 * ===========================================================================
 * O QUE A RONDA 3 FECHOU
 * ===========================================================================
 *     *a preferencia `corte` existe ...
 *     *e atravessa os cinco elos ......
 *     *e tem `<select>` nos ajustes ...
 *
 * ***Mas nao foi medido NO APP.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — os dois estados, e a diferenca entre eles
 * ===========================================================================
 * *Para `serra` e `liso`:*
 *
 *     1. aplica o `corte`
 *     2. espera dois quadros
 *     3. mede o `clip-path` do `.vitrine-capa-aro`  (*o recorte da capa*)
 *     4. mede a tinta na COROA (fora da capa)        (*o que se ve'*)
 *     5. mede o `r0` da geometria                    (*onde a barra nasce*)
 *     6. tira um PNG
 *
 * ***E compara.*** *Se os dois forem iguais, o `corte` nao chegou ao desenho.*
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
async (parametros) => {
  const { corte } = parametros;
  const r = { corte, passos: [] };
  const dizer = (m) => r.passos.push(m);

  const def = globalThis.definirOEqualizador;
  if (typeof def !== 'function') { r.erro = 'sem definirOEqualizador'; return r; }

  // *aplicar o corte*
  def({ ligado: true, estilo: 'circular', forma: 'barras', corte });
  await new Promise((k) => setTimeout(k, 700));

  const lido = typeof globalThis.lerOEqualizador === 'function' ? globalThis.lerOEqualizador() : {};
  dizer('corte lido ....... ' + lido.corte);

  // *o clip-path da capa*
  const aro = document.querySelector('.vitrine-capa-aro');
  if (aro) {
    const cp = getComputedStyle(aro).clipPath || 'none';
    dizer('clip-path ........ ' + cp.slice(0, 50) + (cp.length > 50 ? '  (' + cp.length + ' chars)' : ''));
    r.clipPath = cp.length;
  }

  // *o r0 da geometria*
  const des = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const ladoDoAro = aro ? Math.round(aro.getBoundingClientRect().width) : null;
  const g = des.geometriaDoAnel(475, 475, 48, ladoDoAro, corte);
  dizer('ladoDoAro ........ ' + ladoDoAro + ' px');
  dizer('r0 ............... ' + g.r0.toFixed(1) + ' px   (onda = ' + (g.onda || 0).toFixed(2) + ')');
  dizer('curso ............ ' + g.curso.toFixed(1) + ' px');
  r.r0 = g.r0;
  r.onda = g.onda || 0;

  // *a tinta na coroa (fora da capa) e dentro*
  const canvas = document.querySelector('#vitrine-visualizador');
  if (canvas) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = img.data;
    const cx = canvas.width / 2, cy = canvas.height / 2;
    const raioDaCapa = (ladoDoAro || 261) / 2;
    let fora = 0, dentro = 0;
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        if (px[(y * canvas.width + x) * 4 + 3] <= 32) continue;
        if (Math.hypot(x - cx, y - cy) > raioDaCapa) fora++; else dentro++;
      }
    }
    dizer('tinta FORA ....... ' + fora + ' px   <- a que se ve');
    dizer('tinta DENTRO ..... ' + dentro + ' px');
    r.fora = fora;
    r.dentro = dentro;
  }

  return r;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';
  const fs = await import('node:fs');
  const path = await import('node:path');
  const SAIDA = path.resolve(process.cwd(), 'backups', 'analise-visual');
  fs.mkdirSync(SAIDA, { recursive: true });

  console.log('='.repeat(80));
  console.log(' OS DOIS CORTES MEDIDOS — serra e liso, no app');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const resultados = [];
  for (const corte of ['serra', 'liso']) {
    const expr = `(${FUNCAO})(${JSON.stringify({ corte })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
    });
    const v = r.result.value;
    if (!v || v.erro) { console.log('\n  [' + corte + '] erro: ' + JSON.stringify(v).slice(0, 150)); continue; }
    resultados.push(v);

    console.log('\n  --- ' + corte.toUpperCase() + ' ---');
    for (const p of v.passos) console.log('      ' + p);

    try {
      const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
      if (shot && shot.data) {
        const nome = 'CORTE-' + corte + '.png';
        fs.writeFileSync(path.join(SAIDA, nome), Buffer.from(shot.data, 'base64'));
        console.log('      print: ' + nome);
      }
    } catch { /* ok */ }
  }

  console.log('\n' + '='.repeat(80));
  console.log(' A COMPARACAO');
  console.log('='.repeat(80));

  if (resultados.length === 2) {
    const [a, b] = resultados;
    console.log('\n  %-22s %14s %14s %12s'.replace(/%-?\\d+s/g, (m) => m));
    console.log('  ' + 'o quê'.padEnd(22) + 'serra'.padStart(14) + 'liso'.padStart(14) + 'muda?'.padStart(13));
    console.log('  ' + '-'.repeat(64));
    const linha = (nome, va, vb) => console.log('  ' + nome.padEnd(22)
      + String(va).padStart(14) + String(vb).padStart(14)
      + String(va !== vb ? 'SIM' : 'nao').padStart(13));
    linha('o `clip-path` (chars)', a.clipPath, b.clipPath);
    linha('o `r0` (px)', a.r0.toFixed(1), b.r0.toFixed(1));
    linha('a onda (px)', a.onda.toFixed(2), b.onda.toFixed(2));
    linha('a tinta fora', a.fora, b.fora);
    linha('a tinta dentro', a.dentro, b.dentro);

    console.log('\n' + '='.repeat(80));
    const mudou = a.r0 !== b.r0 && a.onda !== b.onda;
    const clipMudou = a.clipPath !== b.clipPath;
    if (mudou && clipMudou) {
      console.log('\n  >>> O CORTE MUDA AS DUAS COISAS: *a geometria (`r0`/onda) e o `clip-path`.*');
    } else if (mudou) {
      console.log('\n  >>> O corte muda a geometria, mas NAO o `clip-path` da capa.');
    } else if (clipMudou) {
      console.log('\n  >>> O corte muda o `clip-path`, mas NAO a geometria do anel.');
    } else {
      console.log('\n  >>> O corte NAO mudou nada. *Nao chegou ao desenho.*');
    }
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
