/**
 * language: JavaScript (ESM) — o app EMPACOTADO toca musica?
 * file: sondas/o-empacotado-toca.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA EXISTE
 * ===========================================================================
 * *MEDIDO:* *o `win-unpacked\Roquetify.exe` abre, a janela aparece, e a porta
 * **41730** serve a pagina (HTTP 200, 166.782 bytes) — *do processo empacotado,
 * confirmado pelo pid na `Get-NetTCPConnection`.*
 *
 * ***Mas isso prova que a PAGINA carrega — nao que o app TOCA.***
 *
 * *E o empacotado e' outro mundo:* *o `server.mjs` corre de dentro do
 * `app.asar`,* *o `.env` nao existe,* *e a biblioteca em `%APPDATA%\Roquetify`
 * e' a mesma dos testes de desenvolvimento (por isso a biblioteca aparece).*
 *
 * O que se mede, no empacotado:
 *   1. a pagina desenhou (o `main` tem texto)
 *   2. os `/api/*` respondem (o servidor esta' vivo)
 *   3. **e uma faixa toca** — *`paused: false`, `readyState`, e o tempo a andar*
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
  const eventos = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      eventos.push(String(m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 220));
    }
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
  return { ws, enviar, alvo, eventos };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 55000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(36)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(36)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 250)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(36)} ${t && t.length > 330 ? t.slice(0, 330) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1500);

  console.log('='.repeat(92));
  console.log(' O APP EMPACOTADO TOCA MUSICA?');
  console.log('='.repeat(92) + '\n');

  // ---- 1. a pagina ----
  await ev(cdp, '1. a pagina desenhou', `(() => ({
    url: location.href.slice(0, 40),
    hash: location.hash,
    textoNoMain: ((document.querySelector("main") || {}).innerText || "").length,
    temPlayer: Boolean(document.querySelector("#audio-player")),
  }))()`);

  // ---- 2. o servidor: um /api/ que nao depende de chave ----
  await ev(cdp, '2. os /api/* respondem', `(async () => {
    const t0 = Date.now();
    try {
      const r = await fetch("/api/music-related?artist=Djonga&limit=3");
      return { status: r.status, ms: Date.now() - t0, bytes: (await r.text()).length };
    } catch (e) { return "*** falhou: " + e.message; }
  })()`);

  // ---- 3. a biblioteca ----
  await ev(cdp, '3. ir para a biblioteca', 'location.hash = "#/library"; "ok"');
  await espera(2600);
  const linhas = await ev(cdp, '4. as faixas na biblioteca', `(() => {
    const l = [...document.querySelectorAll(".library-row, .track-row")];
    return { quantas: l.length, primeira: l[0] ? ((l[0].querySelector("strong") || {}).textContent || "").trim().slice(0, 26) : null };
  })()`);
  void linhas;

  // ---- 4. tocar ----
  console.log('\n  5. A TOCAR');
  await ev(cdp, 'carregar em «Ouvir»', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const b = [...document.querySelectorAll("button")].find((x) => (x.textContent || "").trim() === "Ouvir");
    if (!b) return "sem botao Ouvir";
    b.click();
    await esperar(4000);
    const a = document.querySelector("#audio-player");
    return { paused: a ? a.paused : null, readyState: a ? a.readyState : null, currentTime: a ? Math.round(a.currentTime * 10) / 10 : null, erro: a && a.error ? a.error.code : null };
  })()`);

  console.log('  a esperar 6 s…');
  await espera(6000);
  const a = await ev(cdp, '6. leitura A', `(() => {
    const el = document.querySelector("#audio-player");
    return { paused: el?.paused, readyState: el?.readyState, t: el ? Math.round(el.currentTime * 10) / 10 : null,
      decorrido: (document.querySelector("#player-current") || {}).textContent };
  })()`);
  await espera(5000);
  const b = await ev(cdp, '7. leitura B', `(() => {
    const el = document.querySelector("#audio-player");
    return { paused: el?.paused, readyState: el?.readyState, t: el ? Math.round(el.currentTime * 10) / 10 : null,
      decorrido: (document.querySelector("#player-current") || {}).textContent };
  })()`);

  console.log('\n' + '='.repeat(92));
  console.log(' O VEREDICTO');
  console.log('='.repeat(92));
  console.log(`  o audio esta' a tocar? .... ${a && a.paused === false ? 'SIM' : 'NAO'}  (readyState ${a && a.readyState})`);
  console.log(`  o tempo ANDOU? ............ ${a && b && b.t > a.t ? 'SIM (' + a.t + ' -> ' + b.t + ')' : 'NAO (' + (a && a.t) + ')'}`);
  console.log(`  o dock mostra ............ ${b && b.decorrido}`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(92));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
