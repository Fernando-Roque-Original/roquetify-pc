/**
 * language: JavaScript (ESM) — TODOS os botoes da vitrine, ligados e desligados
 * file: sondas/todos-os-botoes-da-vitrine.mjs
 *
 * ===========================================================================
 * O OPERADOR
 * ===========================================================================
 * > ### ***"voce mudou somente dois botoes na vitrine a cor porem existem outros
 * > ### botoes la. se somente dois se adaptarem ao tema vai ficar estranho e
 * > ### desconexo dos outros"***
 *
 * *A correccao anterior mexeu nos `#vtr-shuffle`, `#vtr-repeat`, `#vtr-letra` e
 * `#vtr-disco`.* ***Falta ver os OUTROS da vitrine*** — *ligados e desligados,
 * com a cor, o fundo e o contraste de cada um.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * *Cada `<button>` dentro de `#vitrine`, nos dois estados, com:*
 *
 *     a cor computada, o fundo visivel, o contraste, e o `aria-pressed`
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

  // *abrir a vitrine*
  const v0 = document.querySelector('#vitrine');
  const aberta = () => (v0 ? (v0.open === true
    || (!v0.hasAttribute('hidden') && v0.offsetWidth > 0)) : false);
  if (v0 && !aberta()) {
    const t = document.querySelector('#vitrine-toggle');
    if (t) { t.click(); await esperar(900); }
  }
  // *e o painel de ferramentas, para os botoes de dentro existirem*
  const tt = document.querySelector('#tools-toggle');
  if (tt && tt.getAttribute('aria-pressed') !== 'true') { tt.click(); await esperar(600); }
  await esperar(300);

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

  // *os botoes da vitrine, VISIVEIS*
  const alvos = [...document.querySelectorAll('#vitrine button')]
    .filter((b) => b.offsetWidth > 0 && b.offsetHeight > 0);

  const estadoDePartida = alvos.map((b) => b.getAttribute('aria-pressed'));

  const medir = (b) => {
    const cs = getComputedStyle(b);
    let fundo = cs.backgroundColor;
    let pai = b.parentElement, g = 0;
    while (g++ < 10 && pai) {
      const cp = getComputedStyle(pai).backgroundColor;
      if (cp && cp !== 'rgba(0, 0, 0, 0)' && cp !== 'transparent') { fundo = cp; break; }
      pai = pai.parentElement;
    }
    const temPressed = b.hasAttribute('aria-pressed');
    return {
      id: b.id || '(sem id)',
      classe: (b.className || '').toString().slice(0, 26),
      temPressed,
      ligado: b.getAttribute('aria-pressed') === 'true',
      cor: cs.color,
      fundo,
      contraste: razao(cs.color, fundo),
      texto: (b.textContent || '').trim().slice(0, 18),
    };
  };

  const antes = alvos.map(medir);

  // *ligar todos os que TEM aria-pressed*
  for (const b of alvos) {
    if (b.hasAttribute('aria-pressed') && b.getAttribute('aria-pressed') !== 'true') {
      try { b.click(); } catch (e) { /* ignora */ }
      await esperar(80);
    }
  }
  await esperar(400);
  const depois = alvos.map(medir);

  // *devolver*
  for (let i = 0; i < alvos.length; i++) {
    if (alvos[i].getAttribute('aria-pressed') !== estadoDePartida[i]) {
      try { alvos[i].click(); } catch (e) { /* ignora */ }
      await esperar(50);
    }
  }

  return { antes, depois, tema: document.documentElement.getAttribute('data-theme') || 'dark' };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(96));
  console.log(' TODOS OS BOTOES DA VITRINE');
  console.log('='.repeat(96) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v || !v.antes) {
    console.log('  cru: ' + String(JSON.stringify(v)).slice(0, 250));
    if (r.exceptionDetails) {
      console.log('  excepcao: '
        + String(r.exceptionDetails.exception && r.exceptionDetails.exception.description).slice(0, 250));
    }
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  o tema .... ' + v.tema + '\n');
  console.log('  ' + 'botao'.padEnd(22) + 'pressed'.padStart(8)
    + '  ' + 'DESLIGADO (cor / fundo / contraste)'.padEnd(50) + 'LIGADO (contraste)');
  console.log('  ' + '-'.repeat(92));

  for (let i = 0; i < v.antes.length; i++) {
    const a = v.antes[i], d = v.depois[i];
    const linha = '  ' + a.id.padEnd(22) + (a.temPressed ? 'sim' : '-').padStart(8) + '  ';
    const desligado = (a.cor + ' / ' + a.fundo + ' / ' + a.contraste).padEnd(50);
    const ligado = a.temPressed
      ? (String(d.contraste) + (d.contraste !== null && d.contraste < 1.5 ? '  <= INVISIVEL' : ''))
      : '(nao tem aria-pressed)';
    console.log(linha + desligado + ligado);
  }

  console.log('\n  total: ' + v.antes.length + ' botoes na vitrine');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
