/**
 * language: JavaScript (ESM) — a engrenagem centrada, e a aba certa ao abrir
 * file: sondas/a-engrenagem-centrada.mjs
 *
 * ===========================================================================
 * O OPERADOR
 * ===========================================================================
 * ***«adicione uma engrenagem ao lado de preferencias»*** *e*
 * ***«lembre de alinhar o svg da engrenagem com o centro da div».***
 *
 * ***MEDIDO na primeira versao, e estava errado:***
 *     cliquei na engrenagem -> titulo «Fontes e aparência», aba `preferencias`
 *
 * *Dois listeners no mesmo `click`, e o segundo ganhava (`#2565`).*
 * *Agora ha' **uma** variavel de intencao, consumida dentro do handler que ja'
 * existia — *e ela e' `var`, porque a primeira versao a declarava **depois** do
 * uso e um `let` na temporal dead zone dava `ReferenceError` no clique.*
 *
 * O que esta sonda mede:
 *   1. o `<svg>` **centrado** no botão (centro do svg vs centro do botão)
 *   2. a engrenagem **visível** e **à direita** de «Preferências»
 *   3. abrir pela engrenagem -> aba `configuracoes`, título «Configurações»
 *   4. abrir por «Preferências» -> aba `preferencias`, título «Fontes e aparência»
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const paginas = lista.filter((t) => t.type === 'page');
  const alvo = paginas.find((p) => (p.url || '').includes('41730')) || paginas[0];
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 30000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 30000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(26)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(26)} ${t && t.length > 700 ? t.slice(0, 700) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const CENTRAGEM = `(() => {
  const b = document.querySelector("#source-configuracoes");
  if (!b) return "*** o botao nao existe ***";
  const s = b.querySelector("svg");
  const rb = b.getBoundingClientRect();
  const rs = s ? s.getBoundingClientRect() : null;
  const p = document.querySelector("#source-settings");
  const rp = p ? p.getBoundingClientRect() : null;
  const cb = { x: rb.left + rb.width / 2, y: rb.top + rb.height / 2 };
  const cs = rs ? { x: rs.left + rs.width / 2, y: rs.top + rs.height / 2 } : null;
  return {
    botao: { x: Math.round(rb.left), y: Math.round(rb.top), w: Math.round(rb.width), h: Math.round(rb.height) },
    svg: rs ? { w: Math.round(rs.width), h: Math.round(rs.height) } : null,
    desvioDoCentro: cs ? { x: Math.round(cs.x - cb.x), y: Math.round(cs.y - cb.y) } : null,
    centrado: cs ? (Math.abs(cs.x - cb.x) <= 1 && Math.abs(cs.y - cb.y) <= 1) : null,
    visivel: rb.width > 0 && rb.height > 0,
    aDireitaDePreferencias: rp ? rb.left > rp.left : null,
    alturaDoPreferencias: rp ? Math.round(rp.height) : null,
  };
})()`;

const ABA = `(() => {
  const d = document.querySelector("#source-dialog");
  if (!d) return "sem dialogo";
  return {
    aberto: d.open,
    titulo: (d.querySelector(".dialog-heading h2")?.textContent || "").trim(),
    sobretitulo: (d.querySelector(".dialog-heading small")?.textContent || "").trim(),
    aba: d.dataset.aba ?? null,
    visiveis: [...d.querySelectorAll(".pref-aba")].filter((el) => !el.hidden).map((el) => el.dataset.aba),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1500);

  console.log('='.repeat(98));
  console.log(' A ENGRENAGEM — centrada, e a abrir a aba certa');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'fechar tudo', `(() => { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); return "ok"; })()`);
  await espera(600);

  console.log('  ── 1. a centragem (sem abrir nada) ──');
  await ev(cdp, 'o botão e o svg', CENTRAGEM);

  console.log('\n  ── 2. abrir pela ENGRENAGEM ──');
  await ev(cdp, 'clicar', `(() => { document.querySelector("#source-configuracoes").click(); return "ok"; })()`);
  await espera(1600);
  await ev(cdp, 'a aba', ABA);

  console.log('\n  ── 3. fechar e abrir por «Preferências» ──');
  await ev(cdp, 'fechar', `(() => { document.querySelector("#source-dialog").close(); return "ok"; })()`);
  await espera(500);
  await ev(cdp, 'clicar', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(1600);
  await ev(cdp, 'a aba', ABA);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
