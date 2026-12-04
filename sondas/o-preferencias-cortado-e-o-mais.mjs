/**
 * language: JavaScript (ESM) — o `Preferencias` cortado e o `+` sem contraste
 * file: sondas/o-preferencias-cortado-e-o-mais.mjs
 *
 * ===========================================================================
 * O PRINT DO OPERADOR
 * ===========================================================================
 *   1. o botao «Preferencias» esta' CORTADO pela borda direita da janela
 *   2. o `+` de «Sua biblioteca» foi circulado — *parece apagado*
 *
 * ***Meço os dois antes de mexer:*** *meio corrigido e' pior do que nao.*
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

const MEDIR = `
async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  await esperar(300);

  const out = { janela: { w: window.innerWidth, h: window.innerHeight } };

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
  const caixa = (sel) => {
    const e = document.querySelector(sel);
    if (!e) return { sel, erro: 'nao existe' };
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    return {
      sel,
      x: Math.round(r.left), y: Math.round(r.top),
      w: Math.round(r.width), h: Math.round(r.height),
      direita: Math.round(r.right),
      foraPor: Math.max(0, Math.round(r.right - window.innerWidth)),
      cor: cs.color,
      fundo: cs.backgroundColor,
      tamanho: cs.fontSize,
      texto: (e.textContent || '').trim().slice(0, 22),
    };
  };

  // *1. o Preferencias e a barra que o contem*
  out.preferencias = caixa('#source-settings');
  out.extensionActions = caixa('#extension-actions');
  out.topbarActions = caixa('.topbar-actions');
  out.topbar = caixa('.topbar') || caixa('header');
  // *o ultimo elemento da barra, seja qual for*
  const acoes = document.querySelector('.topbar-actions');
  if (acoes) {
    const filhos = [...acoes.children].filter((c) => c.getBoundingClientRect().width > 0);
    out.ultimoDaBarra = filhos.length
      ? { id: filhos[filhos.length - 1].id || filhos[filhos.length - 1].className,
          direita: Math.round(filhos[filhos.length - 1].getBoundingClientRect().right) }
      : 'sem filhos visiveis';
  }

  // *2. o + de «Sua biblioteca»*
  const mais = [...document.querySelectorAll('button, [role="button"]')]
    .find((b) => (b.textContent || '').trim() === '+' || b.getAttribute('aria-label') === 'Criar playlist');
  if (mais) {
    const r = mais.getBoundingClientRect();
    const cs = getComputedStyle(mais);
    let fundo = cs.backgroundColor;
    let pai = mais.parentElement, g = 0;
    while (g++ < 8 && pai) {
      const cp = getComputedStyle(pai).backgroundColor;
      if (cp && cp !== 'rgba(0, 0, 0, 0)' && cp !== 'transparent') { fundo = cp; break; }
      pai = pai.parentElement;
    }
    out.mais = {
      id: mais.id || mais.className,
      w: Math.round(r.width), h: Math.round(r.height),
      cor: cs.color, fundo,
      contraste: razao(cs.color, fundo),
      tamanho: cs.fontSize,
      opacidade: cs.opacity,
    };
  } else {
    out.mais = 'nao encontrei o +';
  }

  // *3. ha' scroll horizontal? — *sintoma de a barra nao caber*
  out.scrollHorizontal = document.documentElement.scrollWidth > window.innerWidth + 1;
  out.scrollWidth = document.documentElement.scrollWidth;

  return out;
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(88));
  console.log(' O «PREFERENCIAS» CORTADO E O `+` DA BIBLIOTECA');
  console.log('='.repeat(88) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${MEDIR})()`, returnByValue: true, awaitPromise: true, timeout: 30000,
  });
  const v = r.result.value;

  if (!v) {
    console.log('  cru: ' + String(JSON.stringify(r)).slice(0, 300));
    if (r.exceptionDetails) console.log('  excepcao: '
      + String(r.exceptionDetails.exception && r.exceptionDetails.exception.description).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  a janela ................. ' + JSON.stringify(v.janela));
  console.log('  scroll horizontal? ....... ' + v.scrollHorizontal + '  (scrollWidth ' + v.scrollWidth + ')');
  console.log('');
  for (const k of ['topbar', 'topbarActions', 'extensionActions', 'preferencias']) {
    const c = v[k];
    if (!c) continue;
    console.log('  ' + k.padEnd(18) + JSON.stringify(c));
  }
  console.log('  o ultimo da barra ....... ' + JSON.stringify(v.ultimoDaBarra));
  console.log('');
  console.log('  o `+` ................... ' + JSON.stringify(v.mais));

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
