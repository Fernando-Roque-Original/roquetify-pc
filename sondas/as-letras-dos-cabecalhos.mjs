/**
 * language: JavaScript (ESM) — as letras dos cabecalhos (hero) e o contraste
 * file: sondas/as-letras-dos-cabecalhos.mjs
 *
 * ===========================================================================
 * O OPERADOR
 * ===========================================================================
 * > ### ***"as letras dos topicos ainda nao sao adaptativas de acordo com o tema.
 * > ### veja que biblioteca e recentes quase nao da pra ser lidas, devido que o
 * > ### tema e branco e o fundo azul e letra preta — ai quase nao da pra ler.
 * > ### tem que ser adaptivo porque as vezes vamos ter tons claros ou escuros."***
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * *Cada cabecalho grande das paginas (`.library-heading`, `.history-heading`,
 * `.home-hero`…) e o **contraste entre a cor do texto e o fundo do bloco**.*
 *
 *     *abaixo de `3` .... nao se le^*
 *     *entre 3 e 4.5 ..... le^-se mal*
 *     *acima de 4.5 ...... le^-se*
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
  const lum = (c) => {
    const m = c.match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    const p = m[1].split(',').map((x) => parseFloat(x));
    const f = p.slice(0, 3).map((x) => {
      const s = x / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
  };
  const razao = (a, b) => {
    const la = lum(a), lb = lum(b);
    if (la === null || lb === null) return null;
    const alto = Math.max(la, lb), baixo = Math.min(la, lb);
    return +((alto + 0.05) / (baixo + 0.05)).toFixed(2);
  };

  const rotas = ['#/home', '#/search', '#/library', '#/history'];
  const saida = [];
  for (const rota of rotas) {
    location.hash = rota;
    await esperar(1200);
    // *os titulos grandes e os cabecalhos das paginas*
    const sel = 'h1, .library-heading, .history-heading, .search-heading, .home-hero, .collection-hero-copy h1';
    const vistos = new Set();
    for (const e of document.querySelectorAll(sel)) {
      const r = e.getBoundingClientRect();
      if (r.width < 40 || r.height < 12) continue;
      const texto = (e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 26);
      if (!texto || vistos.has(texto)) continue;
      vistos.add(texto);
      const cs = getComputedStyle(e);
      // *o fundo: o primeiro ancestral com cor propria*
      let fundo = cs.backgroundColor;
      let pai = e.parentElement, g = 0;
      while (g++ < 10 && pai) {
        const cp = getComputedStyle(pai).backgroundColor;
        if (cp && cp !== 'rgba(0, 0, 0, 0)' && cp !== 'transparent') { fundo = cp; break; }
        pai = pai.parentElement;
      }
      saida.push({
        rota, texto,
        tag: e.tagName + (e.id ? '#' + e.id : ''),
        cor: cs.color,
        fundo,
        contraste: razao(cs.color, fundo),
        tamanho: Math.round(parseFloat(cs.fontSize)),
        fundoDoBloco: cs.backgroundColor,
      });
    }
  }
  return saida;
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(96));
  console.log(' AS LETRAS DOS CABECALHOS — cor do texto contra o fundo do bloco');
  console.log('='.repeat(96) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!Array.isArray(v)) {
    console.log('  cru: ' + String(JSON.stringify(v)).slice(0, 300));
    if (r.exceptionDetails) console.log('  excepcao: '
      + String(r.exceptionDetails.exception && r.exceptionDetails.exception.description).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  ' + 'rota'.padEnd(11) + 'texto'.padEnd(24) + 'cor'.padEnd(22)
    + 'fundo'.padEnd(22) + 'contraste'.padStart(10));
  console.log('  ' + '-'.repeat(90));
  let maus = 0;
  for (const x of v) {
    const ruim = x.contraste !== null && x.contraste < 3;
    if (ruim) maus++;
    console.log('  ' + x.rota.padEnd(11) + x.texto.padEnd(24)
      + x.cor.padEnd(22) + x.fundo.padEnd(22)
      + String(x.contraste).padStart(10) + (ruim ? '   <== ILEGIVEL' : ''));
  }

  console.log('\n' + '='.repeat(96));
  console.log('  os titulos medidos ........ ' + v.length);
  console.log('  ilegiveis (contraste < 3) .. ' + maus);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
