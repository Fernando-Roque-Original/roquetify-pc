/**
 * language: JavaScript (ESM) — quantas faixas mostram o ICONE em vez de capa
 * file: sondas/quantas-faixas-sem-capa.mjs
 *
 * ===========================================================================
 * A SEGUNDA PARTE DO PEDIDO
 * ===========================================================================
 * > ### ***"isso pode acontecer com algumas outras e nao queremos isso"***
 *
 * *A correccao da «Eu» herdou a arte de uma faixa igual.* ***Falta saber
 * quantas OUTRAS estao na mesma situacao*** — *e se a heranca as alcanca.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — percorre o ecra
 * ===========================================================================
 * *Conta, em todas as imagens que deviam ter capa:*
 *
 *     as que tem uma URL de verdade (nao o icone do app)
 *     as que estao no `roquetify.svg`
 *
 * *E separa por sitio: a fila da vitrine, os cartoes da home, a biblioteca.*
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
  // *abrir a vitrine, que e o sitio onde a fila vive*
  const v0 = document.querySelector('#vitrine');
  const aberta = () => (v0 ? (v0.open === true
    || (!v0.hasAttribute('hidden') && v0.offsetWidth > 0)) : false);
  if (v0 && !aberta()) {
    const t = document.querySelector('#vitrine-toggle');
    if (t) { t.click(); await esperar(900); }
  }

  const semCapa = [];
  const porSitio = {};
  let total = 0, comCapa = 0;

  const classificar = (img) => {
    const src = img.getAttribute('src') || '';
    return src && !src.includes('roquetify.svg') && !src.includes('placeholder');
  };

  const onde = (img) => {
    let p = img.parentElement, g = 0;
    while (g++ < 6 && p) {
      const c = (p.className || '').toString();
      if (/vitrine-faixa/.test(c)) return 'fila da vitrine';
      if (/card|cartao|album|track-row|result/.test(c)) return 'cartoes';
      if (/library|biblioteca/.test(c)) return 'biblioteca';
      p = p.parentElement;
    }
    return 'outros';
  };

  for (const img of document.querySelectorAll('img')) {
    const r = img.getBoundingClientRect();
    if (r.width < 20 || r.height < 20) continue;
    total++;
    if (classificar(img)) { comCapa++; continue; }
    const s = onde(img);
    porSitio[s] = (porSitio[s] || 0) + 1;
    const b = img.closest('button, .card, .track-row, li, a');
    const t = b ? (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 40) : '';
    semCapa.push({ sitio: s, texto: t });
  }

  return { total, comCapa, semCapa, porSitio };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(74));
  console.log(' QUANTAS IMAGENS ESTAO SEM CAPA (o icone do app)');
  console.log('='.repeat(74) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v) {
    console.log('  [erro] ' + String(JSON.stringify(r)).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  as imagens com mais de 20x20 ... ' + v.total);
  console.log('  com capa ...................... ' + v.comCapa);
  console.log('  SEM capa (o icone) ............ ' + v.semCapa.length);
  console.log('');
  console.log('  por sitio: ' + JSON.stringify(v.porSitio));
  if (v.semCapa.length) {
    console.log('');
    console.log('  as que estao sem capa:');
    for (const s of v.semCapa.slice(0, 20)) {
      console.log('    [' + s.sitio + '] ' + s.texto);
    }
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
