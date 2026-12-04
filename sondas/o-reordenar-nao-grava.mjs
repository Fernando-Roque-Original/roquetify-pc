/**
 * language: JavaScript (ESM) — o reordenar: o que o `drop` recebe, e o que faz
 * file: sondas/o-reordenar-nao-grava.mjs
 *
 * ===========================================================================
 * MEDIDO: «reordenar» deu `mostra sem gravou` — *o ecra mexeu, o armazem nao.*
 *
 * *A minha primeira explicaçao (aritmetica de indices) **nao se sustenta**:*
 * *arrastar a 2.a para cima da 1.a da `de=1`, `para=0`, e com `de > para` o
 * `para` **nao** e' ajustado.* *Logo devia gravar.*
 *
 * ***Nao vou adivinhar outra vez.*** *Esta sonda poe um espião no `drop` e le^:*
 *   - que ids chegam (`itemArrastado(evento)`)
 *   - que indices o `app.js` calcula
 *   - e o que o armazem fica
 *
 * *O espiao e' um listener **capture** na lista, que corre **antes** do handler
 * do app — *e so' observa.*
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
    console.log(`  ${etiqueta.padEnd(34)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 250)}`);
    return null;
  }
  const v = r.result?.value;
  console.log(`  ${etiqueta.padEnd(34)} ${JSON.stringify(v)}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(88));
  console.log(' O REORDENAR — o que o drop recebe, e o que fica');
  console.log('='.repeat(88) + '\n');

  // *estado limpo*
  await ev(cdp, 'repor', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    const nomes = ["A", "B", "C"];
    l.forEach((p, i) => { p.nome = nomes[i] || ("P" + i); });
    localStorage.setItem("roquetify:playlists", JSON.stringify(l));
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem: l.map((p) => ({ tipo: "playlist", id: p.id })) }));
    location.hash = "#/library"; location.reload();
    return "ok";
  })()`);
  await espera(4200);

  const antes = await ev(cdp, 'a ordem ANTES',
    `[...document.querySelectorAll(".sidebar-favorites > *")].map((e) => ((e.querySelector("strong") || {}).textContent || ""))`);
  const ids = await ev(cdp, 'os ids',
    `[...document.querySelectorAll(".sidebar-favorites > *")].map((e) => e.dataset?.id)`);
  if (!ids || ids.length < 2) { console.log('  preciso de 2'); try { cdp.ws.close(); } catch { /* ok */ } return; }

  // *o espiao, em CAPTURE, so' observa*
  await ev(cdp, 'instalar o espiao', `(() => {
    const caixa = document.querySelector(".sidebar-favorites");
    window.__drops = [];
    caixa.addEventListener("drop", (e) => {
      const texto = (() => { try { return e.dataTransfer.getData("text/plain"); } catch (err) { return "(sem dt)"; } })();
      const alvoLinha = e.target.closest?.(".sidebar-favorites > *");
      window.__drops.push({ texto, alvo: alvoLinha?.dataset?.id ?? "(a lista)", x: Math.round(e.clientX), y: Math.round(e.clientY) });
    }, true);
    return "instalado";
  })()`);

  // *arrastar a 2.a para cima da 1.a*
  await ev(cdp, 'arrastar a 2.a para cima da 1.a', `(() => {
    const els = [...document.querySelectorAll(".sidebar-favorites > *")];
    const alvo = els[0];
    const r = alvo.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData("text/plain", "playlist:" + els[1].dataset.id);
    const opts = { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + r.width / 2), clientY: Math.round(r.top + 4), dataTransfer: dt };
    alvo.dispatchEvent(new DragEvent("dragover", opts));
    const marcou = { target: alvo.classList.contains("is-drop-target"), juntar: alvo.classList.contains("is-drop-juntar"), into: alvo.classList.contains("is-drop-into") };
    alvo.dispatchEvent(new DragEvent("drop", opts));
    return marcou;
  })()`);
  await espera(1100);

  await ev(cdp, 'O ESPIAO viu', 'window.__drops');
  const depois = await ev(cdp, 'a ordem DEPOIS',
    `[...document.querySelectorAll(".sidebar-favorites > *")].map((e) => ((e.querySelector("strong") || {}).textContent || ""))`);
  const ordem = await ev(cdp, 'a ordem no ARMAZEM',
    `(JSON.parse(localStorage.getItem("roquetify:pastas") || "{}").ordem || []).map((i) => i.id)`);
  void depois;

  console.log('\n     ANTES  .... ' + JSON.stringify(antes));
  console.log('     DEPOIS .... ' + JSON.stringify(ordem ? ordem.map((id) => ids.indexOf(id)) : null) + '  (por indice)');

  // *e o inverso: a 1.a para cima da 2.a*
  await ev(cdp, 'instalar de novo', 'window.__drops = []; "ok"');
  await ev(cdp, 'arrastar a 1.a para cima da 2.a', `(() => {
    const els = [...document.querySelectorAll(".sidebar-favorites > *")];
    if (els.length < 2) return "preciso de 2";
    const alvo = els[1];
    const r = alvo.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData("text/plain", "playlist:" + els[0].dataset.id);
    const opts = { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + r.width / 2), clientY: Math.round(r.top + 4), dataTransfer: dt };
    alvo.dispatchEvent(new DragEvent("dragover", opts));
    const marcou = { target: alvo.classList.contains("is-drop-target"), juntar: alvo.classList.contains("is-drop-juntar") };
    alvo.dispatchEvent(new DragEvent("drop", opts));
    return marcou;
  })()`);
  await espera(1100);
  await ev(cdp, 'o espiao (2.o)', 'window.__drops');
  await ev(cdp, 'a ordem no ARMAZEM (2.o)',
    `(JSON.parse(localStorage.getItem("roquetify:pastas") || "{}").ordem || []).map((i) => i.id)`);

  console.log('\n' + '='.repeat(88));

  // limpar
  await ev(cdp, 'limpar', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    l.forEach((p, i) => { p.nome = ["Piratas Ninjas e Saiyadins Gangsters", "Minha playlist"][i] || p.nome; });
    localStorage.setItem("roquetify:playlists", JSON.stringify(l));
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem: l.map((p) => ({ tipo: "playlist", id: p.id })) }));
    location.reload();
    return "ok";
  })()`);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
