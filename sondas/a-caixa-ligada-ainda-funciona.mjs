/**
 * language: JavaScript (ESM) — a caixa LIGADA ainda faz o top do mesmo artista?
 * file: sondas/a-caixa-ligada-ainda-funciona.mjs
 *
 * ===========================================================================
 * A UNICA COISA QUE FICOU POR PROVAR
 * ===========================================================================
 * *Com a caixa **desligada**, a fila enche-se com o artista **e os parecidos**
 * (medido: 2 -> 41, com 7 artistas).*
 *
 * ***A caixa LIGADA foi medida antes das mudancas de hoje — *depois, nao.***
 *
 * O que esta sonda faz, e sem tocar em nada persistido:
 *   1. LIGA a caixa
 *   2. limpa a fila e deixa UMA faixa
 *   3. deixa acabar
 *   4. le^ a fila: ***todos os artistas tem de ser o MESMO***
 *      — *se aparecer outro, a caixa ligada deixou de fazer o que promete*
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
      eventos.push(String(m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 200));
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 45000);
  });
  return { ws, enviar, alvo, eventos };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(38)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(38)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 240)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 250 ? t.slice(0, 250) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const A_FILA = `(() => {
  const p = document.querySelector("#queue-panel");
  const linhas = p ? [...p.querySelectorAll(".queue-list > *")] : [];
  const itens = linhas.map((l) => {
    const btn = l.querySelector("button");
    const aria = btn ? (btn.getAttribute("aria-label") || "") : "";
    const nome = aria.replace(/^Remover\\s+/, "").replace(/\\s+da fila$/, "");
    const txt = (l.innerText || "").replace(/\\s+/g, " ").trim();
    const resto = nome && txt.startsWith(nome) ? txt.slice(nome.length).trim() : txt;
    return { nome: nome || txt.slice(0, 30), artista: resto.split(" ").slice(0, 4).join(" ") };
  });
  const a = document.querySelector("audio");
  const t = document.querySelector("#player-title, .player-title, #player-track-title");
  return {
    quantos: itens.length,
    itens: itens,
    aTocar: t ? t.textContent.trim().slice(0, 32) : null,
    t: a ? Number((a.currentTime || 0).toFixed(1)) : null,
    d: a ? Number((a.duration || 0).toFixed(1)) : null,
    status: (document.querySelector("#source-status")?.textContent || "").trim().slice(0, 60),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' A CAIXA LIGADA — top do MESMO artista?');
  console.log('='.repeat(98) + '\n');

  // ---- 1. ligar ----
  await ev(cdp, 'abrir o painel da fila', `(() => {
    const b = [...document.querySelectorAll("button")].find((x) => /fila|queue/i.test((x.getAttribute("aria-label") || "") + " " + (x.textContent || "")));
    b?.click();
    return "ok";
  })()`);
  await espera(800);
  await ev(cdp, 'LIGAR a caixa', `(() => {
    const c = document.querySelector("#queue-autoplay");
    if (!c) return "sem caixa";
    if (!c.checked) c.click();
    return { marcada: c.checked, guardado: localStorage.getItem("roquetify:autoplay") };
  })()`);
  await espera(600);

  // ---- 2. limpar e deixar uma ----
  await ev(cdp, 'limpar a fila', `document.querySelector("#queue-clear")?.click(); "ok"`);
  await espera(700);
  await ev(cdp, 'ouvir uma faixa', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    location.hash = "#/library";
    await esperar(1400);
    const b = [...document.querySelectorAll("button")].find((x) => /^ouvir$/i.test((x.textContent || "").trim()));
    b?.click();
    await esperar(3200);
    return "ok";
  })()`);
  await espera(1200);

  for (let i = 1; i <= 5; i++) {
    const n = await ev(cdp, `  a fila (volta ${i})`, `document.querySelectorAll("#queue-panel .queue-list > *").length`);
    if (!n || n <= 1) break;
    await ev(cdp, '    remover a ultima', `(() => {
      const linhas = [...document.querySelectorAll("#queue-panel .queue-list > *")];
      if (linhas.length <= 1) return "ja'";
      linhas[linhas.length - 1].querySelector("button")?.click();
      return "removi";
    })()`);
    await espera(800);
  }

  const antes = await ev(cdp, 'a faixa de partida', A_FILA);

  // ---- 3. saltar ao fim e observar ----
  await ev(cdp, 'saltar para 14 s do fim', `(() => {
    const a = document.querySelector("audio");
    if (!a || !Number.isFinite(a.duration) || a.duration < 20) return { erro: "sem duracao", d: a?.duration };
    a.currentTime = Math.max(0, a.duration - 14);
    return { saltouPara: Number(a.currentTime.toFixed(1)), d: Number(a.duration.toFixed(1)) };
  })()`);

  console.log('\n  a esperar o fim (com a caixa LIGADA):');
  let ultima = null;
  for (let i = 1; i <= 12; i++) {
    await espera(5000);
    ultima = await ev(cdp, `  +${i * 5}s`, A_FILA);
    if (ultima && ultima.aTocar && antes?.aTocar && ultima.aTocar !== antes.aTocar) {
      console.log(`\n  *** mudou: «${antes.aTocar}» -> «${ultima.aTocar}» ***`);
      break;
    }
  }

  // ---- 4. o veredicto ----
  const artistas = [...new Set((ultima?.itens ?? []).map((x) => x.artista).filter(Boolean))];
  console.log('\n' + '='.repeat(98));
  console.log(' O VEREDICTO — a caixa LIGADA');
  console.log('='.repeat(98));
  console.log(`  a faixa de partida ... «${antes?.aTocar}» (${antes?.itens?.[0]?.artista ?? "?"})`);
  console.log(`  a tocar agora ........ «${ultima?.aTocar}»`);
  console.log(`  a fila ............... ${ultima?.quantos} item(ns)`);
  console.log(`  *** os artistas: ${JSON.stringify(artistas)} ***`);
  console.log(`  *** so' o mesmo artista? ${artistas.length <= 1 ? 'SIM — a caixa ligada faz o que promete' : 'NAO — apareceram outros'} ***`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  // ---- 5. deixar LIGADA (era o estado original) ----
  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
