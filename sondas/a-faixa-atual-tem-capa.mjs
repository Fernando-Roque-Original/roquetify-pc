/**
 * language: JavaScript (ESM) — a faixa actual tem `artworkUrl`?
 * file: sondas/a-faixa-atual-tem-capa.mjs
 *
 * ===========================================================================
 * A HIPOTESE, e como se confirma
 * ===========================================================================
 * *A `vitrine.mjs` L265 faz:* `capa.src = item?.artworkUrl || "./icons/roquetify.svg"`
 *
 * ***E o `<img>` da vitrine esta' com `roquetify.svg`.*** *Logo
 * `currentTrack.artworkUrl` esta' vazio.*
 *
 * *Mas a FILA mostrou `23` imagens do Deezer carregadas — *e uma delas e' a
 * «Eu».*
 *
 *     **se a fila tiver uma «Eu» COM arte** ... *a cura e' procurar la'
 *     **se nenhuma tiver** ................. *a capa nao existe no catalogo*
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
  // *ABRIR a vitrine primeiro — *fechada, a capa e a fila nem existem no DOM*
  const v = document.querySelector('#vitrine');
  const aberta = () => (v ? (v.open === true || (!v.hasAttribute('hidden') && v.offsetWidth > 0)) : false);
  if (v && !aberta()) {
    const t = document.querySelector('#vitrine-toggle');
    if (t) { t.click(); await new Promise((ok) => setTimeout(ok, 900)); }
  }
  const R = globalThis.Roquetify || {};
  const saida = { chaves: Object.keys(R), vitrineAberta: aberta() };

  // *o modulo da vitrine expoe o atualizar, nao a faixa. A fonte e o app.*
  // *O caminho mais directo: o <img class="vitrine-capa"> e o alt*
  const capa = document.querySelector('.vitrine-capa');
  saida.capaSrc = capa ? capa.getAttribute('src') : 'sem capa';
  saida.capaAlt = capa ? capa.alt : '-';

  // *as miniaturas da fila, com o nome e a arte*
  const faixas = [...document.querySelectorAll('.vitrine-faixa')].map((b) => {
    const img = b.querySelector('img');
    const forte = b.querySelector('strong');
    return {
      nome: forte ? forte.textContent.trim() : '?',
      arte: img ? (img.getAttribute('src') || '').slice(0, 80) : '(sem img)',
      temArte: !!(img && img.getAttribute('src') && !img.getAttribute('src').includes('roquetify.svg')),
    };
  });
  saida.fila = faixas;
  saida.total = faixas.length;
  saida.semArte = faixas.filter((f) => !f.temArte).map((f) => f.nome);
  saida.comArte = faixas.filter((f) => f.temArte).length;

  return saida;
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(76));
  console.log(' A FAIXA ACTUAL TEM CAPA? E A FILA?');
  console.log('='.repeat(76) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 30000,
  });
  const v = r.result.value;

  if (!v) {
    console.log('  [erro] ' + String(JSON.stringify(r)).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  a capa da vitrine .. ' + String(v.capaSrc).slice(0, 70));
  console.log('  o alt .............. ' + v.capaAlt);
  console.log('');
  console.log('  a fila: ' + v.total + ' faixas · ' + v.comArte + ' com arte · '
    + (v.total - v.comArte) + ' sem arte');
  if (v.semArte.length) console.log('  as SEM arte ........ ' + JSON.stringify(v.semArte));
  console.log('');
  console.log('  as faixas:');
  for (const f of v.fila) {
    console.log('    ' + (f.temArte ? '[arte]' : '[SEM ]') + '  ' + f.nome.padEnd(30)
      + f.arte.slice(0, 60));
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
