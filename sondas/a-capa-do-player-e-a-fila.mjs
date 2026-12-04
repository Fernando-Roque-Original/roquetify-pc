/**
 * language: JavaScript (ESM) — a capa do PLAYER e as miniaturas da fila
 * file: sondas/a-capa-do-player-e-a-fila.mjs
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
  // *ABRIR a vitrine primeiro - fechada, a fila nem existe no DOM.*
  const v0 = document.querySelector('#vitrine');
  const aberta = () => (v0 ? (v0.open === true
    || (!v0.hasAttribute('hidden') && v0.offsetWidth > 0)) : false);
  if (v0 && !aberta()) {
    const t = document.querySelector('#vitrine-toggle');
    if (t) { t.click(); await new Promise((ok) => setTimeout(ok, 900)); }
  }
  const saida = {};
  // *a capa do player: o <img> do dock*
  const cand = ['#player-art', '.player-art', '.player-dock img', '.player-artwork img', '#playerArt'];
  saida.player = cand.map((sel) => {
    const e = document.querySelector(sel);
    if (!e) return sel + ' -> ausente';
    const img = e.tagName === 'IMG' ? e : e.querySelector('img');
    if (!img) return sel + ' -> sem img';
    return sel + ' -> ' + (img.getAttribute('src') || '(vazio)').slice(0, 75);
  });

  // *a miniatura da fila, por nome*
  saida.fila = [...document.querySelectorAll('.vitrine-faixa')].map((b) => {
    const img = b.querySelector('img');
    const nome = (b.querySelector('strong') || {}).textContent || '?';
    const src = img ? (img.getAttribute('src') || '') : '';
    return { nome: nome.trim(), temArte: !!src && !src.includes('roquetify.svg'), src: src.slice(0, 60) };
  });
  saida.semArte = saida.fila.filter((f) => !f.temArte).map((f) => f.nome);
  return saida;
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(74));
  console.log(' A CAPA DO PLAYER E AS MINIATURAS DA FILA');
  console.log('='.repeat(74) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 30000,
  });
  const v = r.result.value;

  if (!v) {
    console.log('  [erro] ' + String(JSON.stringify(r)).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  a capa do player:');
  for (const c of v.player) console.log('    ' + c);

  console.log('\n  a fila: ' + v.fila.length + ' faixas, ' + v.semArte.length + ' sem arte');
  if (v.semArte.length) console.log('    as SEM arte ...... ' + JSON.stringify(v.semArte));

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
