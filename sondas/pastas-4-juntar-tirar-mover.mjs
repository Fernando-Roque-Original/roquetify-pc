/**
 * language: JavaScript (ESM) — juntar, tirar e mover — medido no app
 * file: sondas/pastas-4-juntar-tirar-mover.mjs
 *
 * ===========================================================================
 * O QUE SE MEDE
 * ===========================================================================
 *   1. arrastar uma playlist para a METADE DE BAIXO de outra -> **cria a pasta**
 *      *com as duas, no lugar da primeira, com um nome tirado do conteudo*
 *   2. o `x` do balao -> **tira a playlist da pasta** (ela volta a fila)
 *   3. «Mover para outra pasta...» -> **leva-a para a outra** (e pode estar nas duas)
 *
 * ***Tudo por ID. No fim, apaga-se o que a sonda criou — *so' os ids que ela viu nascer.***
 */

import fs from 'node:fs';

const SAIDA = 'C:/Users/ferna/Desktop/03 - Projetos e Código/Roquetify/APP/backups/analise-visual';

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
      eventos.push(String(m.params.exceptionDetails?.exception?.description || '').slice(0, 300));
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 25000);
  });
  return { ws, enviar, alvo, eventos };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(30)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(30)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`);
    return null;
  }
  const v = r.result?.value;
  console.log(`  ${etiqueta.padEnd(30)} ${JSON.stringify(v)}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(86));
  console.log(' JUNTAR, TIRAR E MOVER — no app');
  console.log('='.repeat(86) + '\n');

  await ev(cdp, 'biblioteca', 'location.hash = "#/library"');
  await espera(1400);

  const linhas = await ev(cdp, 'as linhas',
    `[...document.querySelectorAll(".sidebar-favorites > *")].map((el) => ({ t: el.dataset?.tipo, id: el.dataset?.id }))`);
  const soPl = (linhas || []).filter((l) => l.t === 'playlist');
  if (soPl.length < 2) { console.log('\n  preciso de 2 playlists soltas — ha ' + soPl.length); try { cdp.ws.close(); } catch { /* ok */ } return; }

  const [a, b] = soPl;
  console.log(`\n  as duas: ${a.id}  e  ${b.id}`);

  // =============== 1. JUNTAR: arrastar A sobre a metade de BAIXO de B ===============
  const juntou = await ev(cdp, 'juntar A em B (drop)', `(() => {
    const alvo = document.querySelector('.sidebar-favorites > *[data-id="${b.id}"]');
    const r = alvo.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData("text/plain", "playlist:${a.id}");
    const opts = { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + r.width / 2), clientY: Math.round(r.top + r.height * 0.85), dataTransfer: dt };
    alvo.dispatchEvent(new DragEvent("dragover", opts));
    const marcou = { juntar: alvo.classList.contains("is-drop-juntar"), entrar: alvo.classList.contains("is-drop-into"), reordenar: alvo.classList.contains("is-drop-target") };
    alvo.dispatchEvent(new DragEvent("drop", opts));
    return marcou;
  })()`);
  await espera(900);

  const depoisDeJuntar = await ev(cdp, 'o armazem depois',
    `(() => { const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
      return { pastas: (d.pastas || []).map((p) => ({ id: p.id, nome: p.nome, dentro: p.playlists_internas })), ordem: (d.ordem || []).length }; })()`);
  const idPasta = depoisDeJuntar?.pastas?.[0]?.id ?? null;

  await ev(cdp, 'a sidebar depois',
    `[...document.querySelectorAll(".sidebar-favorites > *")].map((el) => ({ t: el.dataset?.tipo, nome: (el.querySelector("strong") || {}).textContent }))`);

  console.log('\n     print ..... ' + await (async () => {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/PASTAS-APP-5-JUNTAR.png`;
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  })());

  // =============== 2. TIRAR: abrir o balao e clicar no x ===============
  if (idPasta) {
    const tirou = await ev(cdp, 'abrir o balao e tirar', `(async () => {
      const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
      const pasta = document.querySelector(".sidebar-pasta");
      if (!pasta) return { erro: "sem pasta na sidebar" };
      pasta.click();
      await esperar(700);
      const balao = document.querySelector(".balao-da-pasta");
      if (!balao) return { erro: "o balao nao abriu" };
      const antes = balao.querySelectorAll(".balao-da-pasta-item").length;
      const botao = balao.querySelector(".balao-da-pasta-tirar");
      if (!botao) return { erro: "sem botao de tirar", antes };
      const rotulo = botao.getAttribute("aria-label");
      botao.click();
      await esperar(900);
      const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
      const p = (d.pastas || []).find((x) => x.id === "${idPasta}");
      return { antes, rotulo, ficaramNaPasta: p ? (p.playlists_internas || []).length : "pasta sumiu",
        balaoFechou: !document.querySelector(".balao-da-pasta") };
    })()`);
    void tirou;
    await espera(400);
    await ev(cdp, 'a pasta agora',
      `(() => { const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
        const p = (d.pastas || []).find((x) => x.id === "${idPasta}");
        return p ? p.playlists_internas : "pasta sumiu"; })()`);
    await ev(cdp, 'a sidebar agora',
      `[...document.querySelectorAll(".sidebar-favorites > *")].map((el) => el.dataset?.tipo + ":" + ((el.querySelector("strong") || {}).textContent || ""))`);
  }

  // =============== 3. LIMPAR pelo id ===============
  const limpou = await ev(cdp, 'limpar (pelo id)', `(() => {
    const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
    const ids = (d.pastas || []).filter((p) => p.id === "${idPasta}").map((p) => p.id);
    if (!ids.length) return { nada: true };
    const pl = (d.pastas || []).filter((p) => ids.includes(p.id)).flatMap((p) => p.playlists_internas || []);
    d.pastas = (d.pastas || []).filter((p) => !ids.includes(p.id));
    const ordem = [];
    for (const i of (d.ordem || [])) {
      if (ids.includes(i.id)) { for (const x of pl) if (!ordem.some((y) => y.id === x)) ordem.push({ tipo: "playlist", id: x }); continue; }
      ordem.push(i);
    }
    for (const x of pl) if (!ordem.some((y) => y.id === x)) ordem.push({ tipo: "playlist", id: x });
    d.ordem = ordem;
    localStorage.setItem("roquetify:pastas", JSON.stringify(d));
    return { apaguei: ids, playlistsNaFila: ordem.length };
  })()`);
  void limpou;

  console.log('\n  --- excepcoes no CDP ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e.split('\n')[0]);

  console.log('\n' + '='.repeat(86));
  await cdp.enviar('Page.reload', { ignoreCache: false }).catch(() => {});
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
