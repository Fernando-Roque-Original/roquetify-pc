/**
 * language: JavaScript (ESM) — os botoes ligados NOS DOZE TEMAS
 * file: sondas/os-botoes-nos-doze-temas.mjs
 *
 * ===========================================================================
 * PORQUE
 * ===========================================================================
 * *A correccao do `color: white` foi feita no tema em uso (`paper`/`mint`,
 * claros).* ***Mas ha' DOZE temas*** — *e os escuros invertem o `--text` e o
 * `--highlight`.*
 *
 * > ### ***"Uma correccao provada num tema nao esta' provada nos outros onze."***
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE — o contraste de CADA tema
 * ===========================================================================
 * *Para cada um dos `12` temas: aplica-o, liga o `#lyrics-toggle` e o
 * `#vtr-disco`, e mede o contraste entre a cor do icone e o fundo do botao.*
 *
 *     *abaixo de `1.5` ... o icone desaparece*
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
  const { TEMAS_DO_APP, TEMAS_DO_SPICETIFY } = await import('./src/galeria-de-temas.mjs?bust=' + Date.now());
  const todos = [...(TEMAS_DO_APP || []), ...(TEMAS_DO_SPICETIFY || [])];
  const ids = todos.map((t) => t.id);

  // *o tema aplica-se pelo atributo data-theme no <html> — e' o que o
  // *styles.css le' (html[data-theme=...]), e o dark e' o :root.*
  const aplicar = (id) => {
    if (id === 'dark') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', id);
  };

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
  const contraste = (a, b) => {
    const la = lum(a), lb = lum(b);
    if (la === null || lb === null) return null;
    const alto = Math.max(la, lb), baixo = Math.min(la, lb);
    return +((alto + 0.05) / (baixo + 0.05)).toFixed(2);
  };

  // *abrir a vitrine uma vez*
  const v = document.querySelector('#vitrine');
  if (v) {
    const aberta = v.open === true || (!v.hasAttribute('hidden') && v.offsetWidth > 0);
    if (!aberta) {
      const t = document.querySelector('#vitrine-toggle');
      if (t) { t.click(); await esperar(600); }
    }
  }

  // *guardar o tema de partida, para o devolver no fim — *uma sonda que muda o
  // estado do app tem de o repor.*
  const partida = document.documentElement.getAttribute('data-theme');
  const saida = [];
  for (const id of ids) {
    try { aplicar(id); } catch (e) { /* segue */ }
    await esperar(160);
    // *ligar o lyrics e o disco*
    for (const bid of ['lyrics-toggle', 'vtr-disco']) {
      const b = document.querySelector('#' + bid);
      if (b && b.getAttribute('aria-pressed') !== 'true') { b.click(); await esperar(120); }
    }
    await esperar(160);

    const ler = (bid) => {
      const b = document.querySelector('#' + bid);
      if (!b) return null;
      const cs = getComputedStyle(b);
      let fundo = cs.backgroundColor;
      let pai = b.parentElement;
      let g = 0;
      while (g++ < 8 && pai) {
        const cp = getComputedStyle(pai).backgroundColor;
        if (cp && cp !== 'rgba(0, 0, 0, 0)' && cp !== 'transparent') { fundo = cp; break; }
        pai = pai.parentElement;
      }
      return { cor: cs.color, fundo, contraste: contraste(cs.color, fundo) };
    };
    saida.push({ tema: id, lyrics: ler('lyrics-toggle'), disco: ler('vtr-disco') });
  }
  // *REPOE o tema*
  if (partida) document.documentElement.setAttribute('data-theme', partida);
  else document.documentElement.removeAttribute('data-theme');
  return { temas: saida, partida };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 500));

  console.log('='.repeat(84));
  console.log(' OS BOTOES LIGADOS NOS DOZE TEMAS');
  console.log('='.repeat(84) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 90000,
  });
  const v = r.result.value;

  if (!v || v.erro || !v.temas) {
    console.log('  cru: ' + String(JSON.stringify(v)).slice(0, 300));
    if (r.exceptionDetails) {
      console.log('  excepcao: ' + String(r.exceptionDetails.exception && r.exceptionDetails.exception.description).slice(0, 300));
    }
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  ' + 'tema'.padEnd(12) + 'lyrics (cor / fundo / contraste)'.padEnd(44) + 'disco (contraste)');
  console.log('  ' + '-'.repeat(76));
  let maus = 0;
  for (const t of v.temas) {
    const l = t.lyrics || {};
    const d = t.disco || {};
    const ruim = (l.contraste !== null && l.contraste < 1.5) || (d.contraste !== null && d.contraste < 1.5);
    if (ruim) maus++;
    console.log('  ' + t.tema.padEnd(12)
      + (String(l.cor) + ' / ' + String(l.fundo) + ' / ' + (l.contraste === null ? '?' : l.contraste))
        .padEnd(44)
      + (d.contraste === null ? '?' : d.contraste)
      + (ruim ? '   <== INVISIVEL' : ''));
  }

  console.log('\n' + '='.repeat(84));
  console.log('  os temas com o icone invisivel: ' + maus + ' de ' + v.temas.length);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
