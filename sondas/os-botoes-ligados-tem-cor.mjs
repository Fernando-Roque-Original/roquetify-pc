/**
 * language: JavaScript (ESM) — os botoes LIGADOS tem cor do tema?
 * file: sondas/os-botoes-ligados-tem-cor.mjs
 *
 * ===========================================================================
 * O QUE O OPERADOR VIU
 * ===========================================================================
 * > ### ***"esses dois botoes que eu circulei em vermelho, como a caixa de
 * > ### selecao e branca e o tema aplicado e branco eles ficam invisiveis —
 * > ### entao temos que fazer com que os botoes se adaptem a cor do tema"***
 *
 * ***A causa era `color: white` nas regras de `[aria-pressed="true"]`.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE — a cor COMPUTADA, com o botao ligado
 * ===========================================================================
 *   1. abre a vitrine e liga o `#vtr-letra` e o `#vtr-disco`
 *   2. le o `color`, o `background-color` e o **contraste** entre os dois
 *
 *     *contraste abaixo de `1.5` ....... o icone desaparece*
 *     *contraste acima de `3` .......... le^-se*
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
  const r = { passos: [], botoes: [] };
  const dizer = (m) => r.passos.push(m);

  // *abrir a vitrine*
  const v = document.querySelector('#vitrine');
  const aberta = () => (v ? (v.open === true || (!v.hasAttribute('hidden') && v.offsetWidth > 0)) : false);
  if (v && !aberta()) {
    const t = document.querySelector('#vitrine-toggle');
    if (t) { t.click(); await esperar(700); }
  }
  dizer('a vitrine aberta ... ' + aberta());

  // *ligar os dois botoes*
  for (const id of ['vtr-letra', 'vtr-disco']) {
    const b = document.querySelector('#' + id);
    if (!b) { r.botoes.push({ id, erro: 'nao existe' }); continue; }
    if (b.getAttribute('aria-pressed') !== 'true') { b.click(); await esperar(350); }
  }
  await esperar(500);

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
  const contraste = (a, b2) => {
    const la = lum(a), lb = lum(b2);
    if (la === null || lb === null) return null;
    const alto = Math.max(la, lb), baixo = Math.min(la, lb);
    return +((alto + 0.05) / (baixo + 0.05)).toFixed(2);
  };

  for (const id of ['player-shuffle', 'player-repeat', 'lyrics-toggle', 'mini-player-toggle',
                    'tools-toggle', 'queue-toggle', 'eq-toggle', 'disco-toggle',
                    'vitrine-toggle', 'player-download',
                    'vtr-shuffle', 'vtr-repeat', 'vtr-letra', 'vtr-disco']) {
    const b = document.querySelector('#' + id);
    if (!b) { r.botoes.push({ id, erro: 'nao existe' }); continue; }
    const cs = getComputedStyle(b);
    // *o fundo que se ve': se o botao e' transparente, e' o do pai*
    let fundo = cs.backgroundColor;
    let pai = b.parentElement;
    let guarda = 0;
    while (guarda++ < 8 && pai) {
      const cp = getComputedStyle(pai).backgroundColor;
      if (cp && cp !== 'rgba(0, 0, 0, 0)' && cp !== 'transparent') { fundo = cp; break; }
      pai = pai.parentElement;
    }
    r.botoes.push({
      id,
      ligado: b.getAttribute('aria-pressed') === 'true',
      cor: cs.color,
      fundo,
      contraste: contraste(cs.color, fundo),
    });
  }

  r.tema = getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()
    + ' / texto ' + getComputedStyle(document.documentElement).getPropertyValue('--text').trim();
  return r;
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 500));

  console.log('='.repeat(84));
  console.log(' OS BOTOES LIGADOS — cor, fundo e contraste');
  console.log('='.repeat(84) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || !v.botoes) {
    console.log('  [erro] ' + JSON.stringify(v).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  for (const p of v.passos) console.log('  ' + p);
  console.log('\n  o tema ..... ' + v.tema + '\n');

  console.log('  ' + 'botao'.padEnd(16) + 'ligado'.padStart(7)
    + '  ' + 'cor'.padEnd(22) + 'fundo'.padEnd(24) + 'contraste');
  console.log('  ' + '-'.repeat(80));
  for (const b of v.botoes) {
    if (b.erro) { console.log('  ' + b.id.padEnd(16) + '  ' + b.erro); continue; }
    const marca = b.ligado && b.contraste !== null && b.contraste < 1.5 ? '  !!' : '    ';
    console.log('  ' + b.id.padEnd(16) + (b.ligado ? 'sim' : '-').padStart(7)
      + '  ' + b.cor.padEnd(22) + b.fundo.padEnd(24)
      + (b.contraste === null ? '?' : b.contraste) + marca);
  }

  const maus = v.botoes.filter((b) => b.ligado && b.contraste !== null && b.contraste < 1.5);
  console.log('\n' + '='.repeat(84));
  if (maus.length === 0) {
    console.log('  >>> TODOS os botoes ligados tem contraste suficiente.');
  } else {
    console.log('  >>> ' + maus.length + ' botao(oes) ligado(s) com o icone INVISIVEL:'
      + maus.map((b) => ' #' + b.id).join(','));
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
