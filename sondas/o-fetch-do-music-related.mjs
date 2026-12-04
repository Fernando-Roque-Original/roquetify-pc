/**
 * language: JavaScript (ESM) — o fetch de dentro da pagina responde?
 * file: sondas/o-fetch-do-music-related.mjs
 *
 * ===========================================================================
 * O SINTOMA
 * ===========================================================================
 * *O caminho novo correu (`«Procurando musicas parecidas com Djonga…»`) e ficou
 * **preso para sempre**.* *Sem excepcao no CDP.*
 *
 * ***Medido de FORA (PowerShell): `HTTP 200` com 12 itens.***
 * ***Medido de DENTRO da pagina: nao se sabe.***
 *
 * *Esta sonda faz a mesma chamada do `app.js`, do contexto da pagina, com um
 * relogio — *e diz se volta, quando, e o que traz.*
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')
    .find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173'));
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 60000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 55000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(40)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(40)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(40)} ${t && t.length > 250 ? t.slice(0, 250) + '…' : t}`);
  return v;
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 900));

  console.log('='.repeat(98));
  console.log(' O FETCH DE DENTRO DA PAGINA — com relogio');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'a origem da pagina', `({ href: location.href, origin: location.origin })`);

  // ---- 1. o fetch relativo, com timeout de 12 s ----
  await ev(cdp, '1. fetch RELATIVO (12s de limite)', `(async () => {
    const t0 = Date.now();
    const ctl = new AbortController();
    const alarme = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch('/api/music-related?artist=Djonga&limit=12', { headers: { accept: 'application/json' }, signal: ctl.signal });
      clearTimeout(alarme);
      const d = await r.json();
      return { ms: Date.now() - t0, status: r.status, itens: (d.items || []).length };
    } catch (e) {
      clearTimeout(alarme);
      return { ms: Date.now() - t0, erro: e.name + ': ' + e.message };
    }
  })()`);

  // ---- 2. o mesmo, com URL ABSOLUTA ----
  await ev(cdp, '2. fetch ABSOLUTO (12s)', `(async () => {
    const t0 = Date.now();
    const ctl = new AbortController();
    const alarme = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(location.origin + '/api/music-related?artist=Djonga&limit=12', { headers: { accept: 'application/json' }, signal: ctl.signal });
      clearTimeout(alarme);
      const d = await r.json();
      return { ms: Date.now() - t0, status: r.status, itens: (d.items || []).length };
    } catch (e) {
      clearTimeout(alarme);
      return { ms: Date.now() - t0, erro: e.name + ': ' + e.message };
    }
  })()`);

  // ---- 3. e o mesmo sem o cabecalho `accept` ----
  await ev(cdp, '3. fetch relativo SEM cabecalho (12s)', `(async () => {
    const t0 = Date.now();
    const ctl = new AbortController();
    const alarme = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch('/api/music-related?artist=Djonga&limit=12', { signal: ctl.signal });
      clearTimeout(alarme);
      const d = await r.json();
      return { ms: Date.now() - t0, status: r.status, itens: (d.items || []).length };
    } catch (e) {
      clearTimeout(alarme);
      return { ms: Date.now() - t0, erro: e.name + ': ' + e.message };
    }
  })()`);

  // ---- 4. o estado do servico que deveria servir ----
  await ev(cdp, '4. o service worker esta' + " a intercetar?", `(async () => {
    if (!navigator.serviceWorker) return "sem service worker";
    const regs = await navigator.serviceWorker.getRegistrations();
    return { registos: regs.length, controlado: Boolean(navigator.serviceWorker.controller), escopo: regs[0]?.scope ?? null };
  })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
