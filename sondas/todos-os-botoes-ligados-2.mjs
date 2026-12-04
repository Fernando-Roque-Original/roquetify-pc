/**
 * language: JavaScript (ESM) — todos os botoes ligados que ESTAO VISIVEIS
 * file: sondas/todos-os-botoes-ligados-2.mjs
 *
 * *Reescrita do `todos-os-botoes-ligados.mjs` depois de tres substituicoes
 * quebrarem o ficheiro:* *o `\r` de `rgb` numa string Python virava nova linha
 * e partia o comentario.* ***Esta versao nao tem `rgb` em comentarios.***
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
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

  const luminancia = (cor) => {
    const m = cor.match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    const p = m[1].split(',').map((x) => parseFloat(x));
    const f = p.slice(0, 3).map((x) => {
      const s = x / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
  };
  const razao = (a, b) => {
    const la = luminancia(a), lb = luminancia(b);
    if (la === null || lb === null) return null;
    const alto = Math.max(la, lb), baixo = Math.min(la, lb);
    return +((alto + 0.05) / (baixo + 0.05)).toFixed(2);
  };

  const temaDePartida = document.documentElement.getAttribute('data-theme');

  // *abrir a vitrine e o painel de ferramentas, para os botoes de dentro existirem*
  for (const tid of ['vitrine-toggle', 'tools-toggle']) {
    const t = document.querySelector('#' + tid);
    if (t && t.getAttribute('aria-pressed') !== 'true') {
      try { t.click(); } catch (e) { /* ignora */ }
      await esperar(500);
    }
  }
  await esperar(400);

  // *so' os que estao VISIVEIS — *um escondido devolve a cor inicial e mente*
  const alvos = [...document.querySelectorAll('button[aria-pressed]')]
    .filter((b) => b.offsetWidth > 0 && b.offsetHeight > 0);

  const partida = alvos.map((b) => b.getAttribute('aria-pressed'));

  for (const b of alvos) {
    if (b.getAttribute('aria-pressed') !== 'true') {
      try { b.click(); } catch (e) { /* ignora */ }
      await esperar(90);
    }
  }
  await esperar(500);

  const medir = (b) => {
    const cs = getComputedStyle(b);
    let fundo = cs.backgroundColor;
    let pai = b.parentElement, g = 0;
    while (g++ < 8 && pai) {
      const cp = getComputedStyle(pai).backgroundColor;
      if (cp && cp !== 'rgba(0, 0, 0, 0)' && cp !== 'transparent') { fundo = cp; break; }
      pai = pai.parentElement;
    }
    return { cor: cs.color, fundo, contraste: razao(cs.color, fundo) };
  };

  const resultado = alvos.map((b) => ({
    id: b.id || '(' + (b.getAttribute('aria-label') || 'sem id').slice(0, 14) + ')',
    ligado: b.getAttribute('aria-pressed') === 'true',
    ...medir(b),
  }));

  let repostos = 0;
  for (let i = 0; i < alvos.length; i++) {
    if (alvos[i].getAttribute('aria-pressed') !== partida[i]) {
      try { alvos[i].click(); repostos++; } catch (e) { /* ignora */ }
      await esperar(60);
    }
  }

  // *e o tema de volta*
  if (temaDePartida) document.documentElement.setAttribute('data-theme', temaDePartida);
  else document.documentElement.removeAttribute('data-theme');

  return {
    tema: document.documentElement.getAttribute('data-theme') || 'dark',
    resultado, repostos, medidos: alvos.length,
  };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 500));

  console.log('='.repeat(88));
  console.log(' TODOS OS BOTOES LIGADOS (visiveis)');
  console.log('='.repeat(88) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v || !v.resultado) {
    console.log('  cru: ' + String(JSON.stringify(v)).slice(0, 300));
    if (r.exceptionDetails) {
      console.log('  excepcao: '
        + String(r.exceptionDetails.exception && r.exceptionDetails.exception.description).slice(0, 300));
    }
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  o tema .... ' + v.tema + '\n');
  console.log('  ' + 'botao'.padEnd(22) + 'ligado'.padStart(7)
    + '  ' + 'cor'.padEnd(22) + 'fundo'.padEnd(23) + 'contraste');
  console.log('  ' + '-'.repeat(84));

  let maus = 0;
  for (const b of v.resultado) {
    const ruim = b.ligado && b.contraste !== null && b.contraste < 1.5;
    if (ruim) maus++;
    console.log('  ' + b.id.padEnd(22) + (b.ligado ? 'sim' : '-').padStart(7)
      + '  ' + b.cor.padEnd(22) + b.fundo.padEnd(23)
      + (b.contraste === null ? '?' : b.contraste)
      + (ruim ? '   <== VISIVEL? NAO' : ''));
  }

  console.log('\n' + '='.repeat(88));
  console.log('  os botoes visiveis medidos .. ' + v.medidos);
  console.log('  com o icone invisivel ....... ' + maus);
  console.log('  repostos ao estado inicial .. ' + v.repostos);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
