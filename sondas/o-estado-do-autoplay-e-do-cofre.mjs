/**
 * language: JavaScript (ESM) — o que o armazenamento guarda hoje, ao vivo
 * file: sondas/o-estado-do-autoplay-e-do-cofre.mjs
 *
 * ===========================================================================
 * SO' LE^, NAO ESCREVE NADA
 * ===========================================================================
 * *O operador pediu confirmacao antes de eu mexer.* *Esta sonda **nao muda um
 * byte** — *le^ o `localStorage` e conta.*
 *
 * O que se quer saber:
 *   1. o `roquetify:autoplay` ...... *ligado ou desligado, de verdade?*
 *   2. o historico ................. *quantas reproducoes, e com que campos?*
 *   3. as playlists ................ *quantas, e que artistas tem dentro?*
 *   4. o "mais ouvidos" ............ *que artistas, com que contagem?*
 *   5. o cofre ..................... *que chaves o app escreve no total*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 25000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(40)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(40)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(40)} ${t && t.length > 230 ? t.slice(0, 230) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(900);

  console.log('='.repeat(94));
  console.log(' O ESTADO AO VIVO — so leitura, nada e escrito');
  console.log('='.repeat(94) + '\n');

  // ---- 1. O AUTOPLAY ----
  console.log('  1. O AUTOPLAY');
  await ev(cdp, 'no armazenamento', `localStorage.getItem("roquetify:autoplay")`);
  await ev(cdp, 'o interruptor no HTML', `document.querySelector("#queue-autoplay")?.checked`);
  await ev(cdp, 'o texto ao lado', `document.querySelector(".queue-autoplay")?.textContent?.trim()`);

  // ---- 2. TODAS as chaves do app ----
  console.log('\n  2. TODAS AS CHAVES DO ARMAZENAMENTO');
  await ev(cdp, 'as chaves', `(() => {
    const out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const v = localStorage.getItem(k) || "";
      out.push({ chave: k, bytes: v.length });
    }
    return out.sort((a, b) => b.bytes - a.bytes);
  })()`);

  // ---- 3. O HISTORICO ----
  console.log('\n  3. O HISTORICO DE REPRODUCAO');
  const chaves = await cdp.enviar('Runtime.evaluate', {
    expression: `(() => { const o = []; for (let i = 0; i < localStorage.length; i++) o.push(localStorage.key(i)); return o; })()`,
    returnByValue: true,
  }).then((r) => r.result.value);
  const comHistorico = (chaves || []).filter((k) => /histor|history|recente|recent|plays|reproduc/i.test(k));
  console.log('  chaves candidatas: ' + JSON.stringify(comHistorico));
  for (const k of comHistorico) {
    await ev(cdp, '  ' + k, `(() => {
      const bruto = localStorage.getItem(${JSON.stringify(k)}) || "";
      let d = null;
      try { d = JSON.parse(bruto); } catch (e) { return { bytes: bruto.length, formato: "nao e' JSON" }; }
      const e_array = Array.isArray(d);
      const itens = e_array ? d : (d && typeof d === "object" ? Object.values(d) : []);
      const primeiro = itens[0];
      return { bytes: bruto.length, e_array, quantos: itens.length, campos: primeiro ? Object.keys(primeiro) : [] };
    })()`);
  }

  // ---- 4. AS PLAYLISTS E OS ARTISTAS ----
  console.log('\n  4. AS PLAYLISTS E OS ARTISTAS QUE TEM DENTRO');
  await ev(cdp, 'as playlists', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    return l.map((p) => ({ nome: p.nome, faixas: (p.faixas || []).length }));
  })()`);
  await ev(cdp, 'os artistas (unicos)', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    const s = new Set();
    for (const p of l) for (const f of (p.faixas || [])) if (f.creator) s.add(f.creator);
    return { artistasDistintos: s.size, primeiros: [...s].slice(0, 12) };
  })()`);

  // ---- 5. O MAIS OUVIDOS ----
  console.log('\n  5. O «MAIS OUVIDOS» (o que o painel mostra)');
  await ev(cdp, 'abrir Recentes e o painel', `(() => {
    location.hash = "#/history";
    document.querySelector("#mais-ouvidos-open")?.click();
    return "ok";
  })()`);
  await espera(1400);
  await ev(cdp, 'o que o painel diz', `(() => {
    const p = document.querySelector("#mais-ouvidos");
    if (!p || p.hidden) return "o painel nao abriu";
    return { texto: p.innerText.replace(/\\s+/g, " ").slice(0, 400) };
  })()`);

  // *fechar o painel (nao muda dados)*
  await ev(cdp, 'fechar o painel', `document.querySelector("#mais-ouvidos-close")?.click(); "ok"`);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
