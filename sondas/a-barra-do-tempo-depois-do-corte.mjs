/**
 * language: JavaScript (ESM) — a barra do tempo ainda anda depois do corte?
 * file: sondas/a-barra-do-tempo-depois-do-corte.mjs
 *
 * ===========================================================================
 * O QUE SE PROVA
 * ===========================================================================
 * *O `timeupdate` perdeu o segundo bloco que escrevia os quatro nos do dock
 * (`playerCurrent`, `playerDuration`, `definirProgresso`, o `aria-valuetext`).*
 *
 * ***Se o bloco de cima nao fizer o mesmo, a barra para.***
 *
 * O que se mede, com o app aberto:
 *   1. o `playerCurrent` tem um texto (`0:00` ou o tempo)
 *   2. o `--progresso` existe no `playerProgress`
 *   3. **e a barra ANDA** — *duas leituras, separadas no tempo, com o audio a
 *      correr* (ou, se nao houver faixa, uma leitura sintetica)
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
    console.log(`  ${etiqueta.padEnd(36)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 240)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(36)} ${t && t.length > 300 ? t.slice(0, 300) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const O_DOCK = `(() => {
  const cur = document.querySelector("#player-current");
  const dur = document.querySelector("#player-duration");
  const prog = document.querySelector("#player-progress");
  return {
    decorrido: cur ? (cur.textContent || "").trim() : null,
    duracao: dur ? (dur.textContent || "").trim() : null,
    valorDaBarra: prog ? prog.value : null,
    progressoCSS: prog ? getComputedStyle(prog).getPropertyValue("--progresso").trim() : null,
    ariaValueText: prog ? prog.getAttribute("aria-valuetext") : null,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' A BARRA DO TEMPO DEPOIS DO CORTE');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, '1. o dock (em repouso)', O_DOCK);

  // ---- tocar algo ----
  console.log('\n  2. A TOCAR');
  await ev(cdp, 'ir para a biblioteca', 'location.hash = "#/library"; "ok"');
  await espera(2200);
  await ev(cdp, 'carregar em «Ouvir»', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const b = [...document.querySelectorAll("button")].find((x) => (x.textContent || "").trim() === "Ouvir");
    if (!b) return "sem botao Ouvir";
    b.click();
    await esperar(3000);
    const a = document.querySelector("#audio-player");
    return { paused: a ? a.paused : null, readyState: a ? a.readyState : null, src: a ? String(a.currentSrc || "").slice(0, 40) : null };
  })()`);

  console.log('  a esperar 6 s com som…');
  await espera(6000);
  const t1 = await ev(cdp, '3. leitura A', O_DOCK);

  console.log('  a esperar mais 6 s…');
  await espera(6000);
  const t2 = await ev(cdp, '4. leitura B', O_DOCK);

  // ---- o veredicto ----
  console.log('\n' + '='.repeat(94));
  console.log(' O VEREDICTO');
  console.log('='.repeat(94));
  const andou = t1 && t2 && t1.decorrido !== t2.decorrido;
  const barraAndou = t1 && t2 && t1.valorDaBarra !== t2.valorDaBarra;
  console.log(`  o decorrido ANDOU? ....... ${andou ? 'SIM (' + t1.decorrido + ' -> ' + t2.decorrido + ')' : 'NAO (' + (t1 && t1.decorrido) + ')'}`);
  console.log(`  a barra ANDOU? ........... ${barraAndou ? 'SIM' : 'NAO'}`);
  console.log(`  o --progresso existe? .... ${t2 && t2.progressoCSS ? 'SIM (' + t2.progressoCSS + ')' : 'NAO'}`);
  console.log(`  o aria-valuetext ......... ${t2 && t2.ariaValueText}`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
