/**
 * language: JavaScript (ESM) — ***O INVENTÁRIO: todas as funcionalidades do PC existem no celular?***
 * file: sondas/o-inventario-do-celular.mjs
 *
 * ===========================================================================
 * A REGRA DO OPERADOR, nas palavras dele
 * ===========================================================================
 * > ***«LEMBRE QUE TEM QUE TER TODAS AS FUNCIONALIDADES DO APP DO PC SÓ QUE
 * > NO CELULAR TÁ, FAÇA OQ DER PARA FAZER»***
 *
 * *Logo o critério não é «cabe no ecrã».* ***É «está tudo lá».***
 *
 * ---------------------------------------------------------------------------
 * COMO SE PROVA «ESTÁ TUDO», sem opinião
 * ---------------------------------------------------------------------------
 * *Para cada funcionalidade, esta sonda responde a **duas** perguntas:*
 *
 *   1. **o elemento existe?**  (o botão, o campo, o painel)
 *   2. **e é alcançável?**      (*visível, com tamanho, e **dentro do ecrã**)
 *
 * *E há uma terceira, que é a que apanha o defeito real de um app «adaptado»:*
 *
 *   3. **está escondido por CSS?**  (`display: none` numa regra de telemóvel)
 *      *— *é assim que uma feature «desaparece» no celular sem ninguém dar por ela.*
 *
 * ---------------------------------------------------------------------------
 * E O QUE CONTA COMO «FUNCIONALIDADE»
 * ---------------------------------------------------------------------------
 * *A lista saiu do **próprio app**, não da minha memória:* *cada `id=` do
 * `index.html` que tem um handler no `app.js`.* *As linhas marcadas `★` são as
 * que o operador citou explicitamente em pedidos anteriores.*
 */

async function conectar() {
  const lista = await fetch('http://127.0.0.1:9222/json/list').then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')[0];
  if (!alvo) throw new Error('sem pagina no CDP');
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 45000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, expr) {
  const r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 45000 });
  if (r.exceptionDetails) throw new Error(String(r.exceptionDetails.exception?.description || 'EXC').slice(0, 200));
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * *As funcionalidades, por área. `sel` é o seletor de **algo que tem de estar
 * presente**; `rota` é a rota onde faz sentido procurá-la.*
 */
const FUNCIONALIDADES = [
  // ── busca ──────────────────────────────────────────────────────────────
  ['★ campo de busca', '#search-input', '#/search/lofi'],
  ['★ busca expandida', '#busca-expandida', '#/search/lofi'],
  ['  formulário de busca', '#search-form', '#/search/lofi'],
  ['  lupa do formulário', '#search-form svg', '#/search/lofi'],

  // ── reprodução ─────────────────────────────────────────────────────────
  ['★ botão Ouvir (nos cartões)', 'article button[aria-label*="Ouvir" i], .result-card button', '#/search/lofi'],
  ['★ o <audio>', 'audio', '#/search/lofi'],
  ['  botão de play/pausa', '#player-toggle, .player-toggle', '#/search/lofi'],
  ['  faixa seguinte', '#player-next, [aria-label*="Seguinte" i], [aria-label*="próxima" i]', '#/search/lofi'],
  ['  faixa anterior', '#player-prev, [aria-label*="Anterior" i]', '#/search/lofi'],
  ['  barra de progresso', '#player-progress', '#/search/lofi'],
  ['  volume', '#player-volume, [aria-label*="volume" i]', '#/search/lofi'],
  ['  favorito do player', '#player-favorite', '#/search/lofi'],
  ['  fonte do player', '#player-source', '#/search/lofi'],
  ['  a fila', '#queue-toggle, [aria-label*="fila" i], [aria-label*="Fila" i]', '#/search/lofi'],
  ['  letras', '#lyrics-toggle, [aria-label*="letra" i], [aria-label*="Letra" i]', '#/search/lofi'],

  // ── navegação ──────────────────────────────────────────────────────────
  ['★ Início', '.primary-nav a[href="#/home"], [href="#/home"]', '#/home'],
  ['★ Buscar', '.primary-nav a[href^="#/search"], [href^="#/search"]', '#/home'],
  ['★ Biblioteca', '.primary-nav a[href="#/library"], [href="#/library"]', '#/home'],
  ['★ Recentes', '.primary-nav a[href="#/history"], [href="#/history"]', '#/home'],

  // ── biblioteca ─────────────────────────────────────────────────────────
  ['  filtro da biblioteca', '#library-filter', '#/library'],
  ['  ordenar', '#library-sort', '#/library'],
  ['  lista/grade', '#library-list-view', '#/library'],
  ['  lista/grade (2)', '#library-grid-view', '#/library'],
  ['  criar playlist', '#playlist-create', '#/library'],
  ['★ importar playlist', '#playlist-import-open', '#/library'],

  // ── preferências e configurações ───────────────────────────────────────
  ['★ engrenagem (Configurações)', '#source-configuracoes', '#/home'],
  ['★ Preferências', '#source-settings', '#/home'],

  // ── as 13 fontes / o diálogo ───────────────────────────────────────────
  ['  o diálogo de fontes', '#source-dialog', '#/home'],
];

async function main() {
  const cdp = await conectar();
  await cdp.enviar('Runtime.enable');
  await espera(600);

  console.log('='.repeat(100));
  console.log(' O INVENTÁRIO DO CELULAR — todas as funcionalidades do PC estão aqui?');
  console.log('='.repeat(100));
  console.log('   ★ = o operador pediu explicitamente       · = o resto do app\n');

  const faltam = [];
  const escondidas = [];
  let rotaActual = null;
  const cache = new Map();

  for (const [nome, seletor, rota] of FUNCIONALIDADES) {
    if (rota !== rotaActual) {
      await ev(cdp, `(location.hash = ${JSON.stringify(rota)}, "ok")`);
      await espera(3200);
      rotaActual = rota;
    }
    if (cache.has(seletor)) { /* reaproveita */ }

    const r = await ev(cdp, `(() => {
      const els = [...document.querySelectorAll(${JSON.stringify(seletor)})];
      if (!els.length) return { estado: "AUSENTE" };
      // *ha' algum alcancavel?*
      for (const e of els) {
        const b = e.getBoundingClientRect();
        const c = getComputedStyle(e);
        const visivel = b.width > 2 && b.height > 2 && c.visibility !== "hidden" && c.display !== "none" && Number(c.opacity) > 0;
        const noEcra = b.right > 0 && b.left < innerWidth && b.bottom > 0 && b.top < innerHeight;
        if (visivel && noEcra) return { estado: "OK", w: Math.round(b.width), h: Math.round(b.height) };
      }
      // *existe mas nao se alcanca — porque?*
      const e = els[0];
      const c = getComputedStyle(e);
      const b = e.getBoundingClientRect();
      return {
        estado: "ESCONDIDO",
        w: Math.round(b.width), h: Math.round(b.height),
        display: c.display, visibility: c.visibility, opacity: c.opacity,
        foraDoEcra: b.right <= 0 || b.left >= innerWidth,
        em: ${JSON.stringify(rota)},
      };
    })()`);

    const marca = r?.estado === 'OK' ? '✅' : r?.estado === 'ESCONDIDO' ? '⚠️ ' : '❌';
    const extra = r?.estado === 'OK' ? `${r.w}×${r.h}`
      : r?.estado === 'ESCONDIDO' ? `display:${r.display} op:${r.opacity} fora:${r.foraDoEcra}`
      : '';
    console.log(`  ${marca} ${nome.padEnd(30)} ${String(r?.estado).padEnd(11)} ${extra}`);

    if (r?.estado === 'AUSENTE') faltam.push(nome.trim());
    if (r?.estado === 'ESCONDIDO') escondidas.push(`${nome.trim()} (${extra})`);
  }

  console.log('\n' + '='.repeat(100));
  console.log(`  *** AUSENTES: ${faltam.length} ***   ${faltam.join(' · ') || '—'}`);
  console.log(`  *** ESCONDIDAS: ${escondidas.length} ***`);
  for (const e of escondidas) console.log(`       ${e}`);
  console.log('='.repeat(100));

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
