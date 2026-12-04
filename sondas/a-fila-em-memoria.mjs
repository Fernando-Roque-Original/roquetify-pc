/**
 * language: JavaScript (ESM) — o que a fila em memoria tem, e como a olhar
 * file: sondas/a-fila-em-memoria.mjs
 *
 * ===========================================================================
 * O QUE SE APRENDEU NA RONDA ANTERIOR
 * ===========================================================================
 * *MEDIDO: `roquetify:playlist-queue` **nao existe** no armazenamento.*
 * ***A fila vive so' em memoria (`queueTracks`) — e o painel e' a unica janela
 * para ela.***
 *
 * *Logo: nao se guarda nem se repoe por `localStorage`. A sonda tem de ler o
 * painel e agir pelo interface.*
 *
 * *Esta sonda so' LE^: quantos itens a fila tem, qual esta a tocar, e que
 * aspectos o painel oferece.*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(34)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(34)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(34)} ${t && t.length > 300 ? t.slice(0, 300) + '…' : t}`);
  return v;
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 900));

  console.log('='.repeat(88));
  console.log(' A FILA EM MEMORIA — o que o painel mostra');
  console.log('='.repeat(88) + '\n');

  await ev(cdp, 'abrir o painel da fila', `(() => {
    const p = document.querySelector("#queue-panel");
    if (!p) return "sem painel";
    // *o botao que abre a fila — procuro pelo aria/rotulo*
    const btn = [...document.querySelectorAll("button")].find((b) =>
      /fila|queue/i.test((b.getAttribute("aria-label") || "") + " " + (b.title || "") + " " + (b.textContent || "")));
    if (btn) { btn.click(); return "cliquei em «" + (btn.textContent || "").trim().slice(0, 30) + "»"; }
    return { painelHidden: p.hidden, cls: p.className };
  })()`);
  await new Promise((ok) => setTimeout(ok, 1200));

  await ev(cdp, 'a estrutura do painel', `(() => {
    const p = document.querySelector("#queue-panel");
    if (!p) return "sem painel";
    return {
      hidden: p.hidden,
      filhos: [...p.children].map((c) => c.tagName + "." + (c.className || "").toString().slice(0, 24)),
      itens: [...p.querySelectorAll("li, [data-queue-index], [role=option]")].length,
      texto: p.innerText.replace(/\\s+/g, " ").slice(0, 300),
    };
  })()`);

  await ev(cdp, 'os botoes do painel', `(() => {
    const p = document.querySelector("#queue-panel");
    if (!p) return "sem painel";
    return [...p.querySelectorAll("button")].slice(0, 12).map((b) => ({
      id: b.id || null,
      cls: (b.className || "").toString().slice(0, 22),
      txt: (b.textContent || "").trim().slice(0, 24),
      aria: (b.getAttribute("aria-label") || "").slice(0, 30),
    }));
  })()`);

  await ev(cdp, 'o que toca agora', `(() => {
    const t = document.querySelector("#player-title, .player-title, #player-track-title");
    const a = document.querySelector("audio");
    return { titulo: t ? t.textContent.trim() : null, t: a ? Number((a.currentTime || 0).toFixed(1)) : null, d: a ? Number((a.duration || 0).toFixed(1)) : null };
  })()`);

  console.log('\n' + '='.repeat(88));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
