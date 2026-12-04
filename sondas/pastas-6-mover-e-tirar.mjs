/**
 * language: JavaScript (ESM) — mover e tirar, com DUAS pastas — medido
 * file: sondas/pastas-6-mover-e-tirar.mjs
 *
 * ===========================================================================
 * O QUE SE MEDE, e desta vez com o gesto no sitio certo
 * ===========================================================================
 * *A accao «mover» passou para o **balao** — *e' la que a playlist dentro de uma
 * pasta aparece.*
 *
 *   1. junta duas playlists numa pasta A (pelo arrastar)
 *   2. cria uma pasta B vazia (pelo menu de uma playlist solta)
 *   3. no balao da pasta A clica no `->` e escolhe a pasta B
 *      -> ***a playlist fica nas DUAS*** (o que o operador quis)
 *   4. no balao clica no `x` da outra -> *ela volta a raiz*
 *   5. limpa tudo **pelo id**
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(34)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(34)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`);
    return null;
  }
  const v = r.result?.value;
  const txt = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(34)} ${txt && txt.length > 200 ? txt.slice(0, 200) + '…' : txt}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const LER = `(() => { const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
  return (d.pastas || []).map((p) => ({ id: p.id, nome: p.nome, dentro: p.playlists_internas })); })()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(88));
  console.log(' MOVER E TIRAR — com duas pastas');
  console.log('='.repeat(88) + '\n');

  await ev(cdp, 'biblioteca', 'location.hash = "#/library"');
  await espera(1400);

  // ---- 1. pasta A: juntar as duas playlists ----
  await ev(cdp, 'juntar (pasta A)', `(() => {
    const els = [...document.querySelectorAll(".sidebar-favorites > *")].filter((e) => e.dataset?.tipo === "playlist");
    if (els.length < 2) return "preciso de 2 playlists";
    const alvo = els[1];
    const r = alvo.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData("text/plain", "playlist:" + els[0].dataset.id);
    const opts = { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + r.width / 2), clientY: Math.round(r.top + r.height * 0.85), dataTransfer: dt };
    alvo.dispatchEvent(new DragEvent("dragover", opts));
    alvo.dispatchEvent(new DragEvent("drop", opts));
    return { playlistA: els[0].dataset.id, playlistB: els[1].dataset.id };
  })()`);
  await espera(900);
  const e1 = await ev(cdp, 'as pastas depois de juntar', LER);
  const pastaA = e1?.[0]?.id ?? null;

  // ---- 2. pasta B: criar pelo menu (agora so' ha pastas na sidebar, nao soltas)
  // *crio-a mexendo no armazem? NAO. Crio pelo caminho do app: tiro uma playlist
  // da pasta A (o `x`) e crio a pasta B com ela pelo menu.*
  const tirouParaCriar = await ev(cdp, 'tirar uma da pasta A (para criar B)', `(() => {
    const pasta = document.querySelector(".sidebar-pasta");
    if (!pasta) return "sem pasta";
    pasta.click();
    return "abri o balao";
  })()`);
  void tirouParaCriar;
  await espera(700);
  await ev(cdp, 'o x do 1.o item', `(() => {
    const b = document.querySelector(".balao-da-pasta-item .balao-da-pasta-tirar:not(.balao-da-pasta-mover)");
    if (!b) return "sem x";
    const r = b.getAttribute("aria-label");
    b.click();
    return r;
  })()`);
  await espera(900);
  const e2 = await ev(cdp, 'depois de tirar', LER);

  // ---- 3. criar a pasta B com a que saiu (pelo menu) ----
  await ev(cdp, 'criar pasta B', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const solta = document.querySelector('.sidebar-favorites > *[data-tipo="playlist"]');
    if (!solta) return "sem playlist solta";
    const r = solta.getBoundingClientRect();
    solta.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    await esperar(450);
    const b = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
      .find((x) => /criar pasta/i.test(x.textContent || ""));
    if (!b) return "sem criar pasta";
    b.click();
    await esperar(700);
    const d = document.querySelector("#playlist-rename-dialog");
    const c = document.querySelector("#playlist-rename-input");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(c, "Pasta B");
    c.dispatchEvent(new Event("input", { bubbles: true }));
    await esperar(120);
    d.querySelector("form")?.requestSubmit();
    await esperar(900);
    return "ok";
  })()`);
  await espera(800);
  const e3 = await ev(cdp, 'as duas pastas', LER);
  const pastaB = (e3 || []).find((p) => p.nome === 'Pasta B')?.id ?? null;
  const dentroDeA = (e3 || []).find((p) => p.id === pastaA)?.dentro ?? [];
  console.log(`\n  a pasta A: ${pastaA}   com ${dentroDeA.length}   ·   a pasta B: ${pastaB}`);

  // ---- 4. MOVER: balao da pasta A -> -> -> Pasta B ----
  if (pastaA && pastaB && dentroDeA.length) {
    await ev(cdp, 'abrir o balao da pasta A', `(() => {
      const p = document.querySelector('.sidebar-pasta[data-id="${pastaA}"]');
      if (!p) return "sem a linha da pasta A";
      p.click();
      return "cliquei";
    })()`);
    await espera(700);
    const temSeta = await ev(cdp, 'o -> esta lá?',
      `Boolean(document.querySelector(".balao-da-pasta-item .balao-da-pasta-mover"))`);

    if (temSeta) {
      await ev(cdp, 'clicar no ->', `(() => {
        const b = document.querySelector(".balao-da-pasta-item .balao-da-pasta-mover");
        if (!b) return "sem seta";
        b.click();
        return b.getAttribute("aria-label");
      })()`);
      await espera(600);
      const opcoes = await ev(cdp, 'o submenu',
        `[...document.querySelectorAll('#track-context-menu [role="menuitem"]')].map((b) => b.textContent)`);
      void opcoes;
      await ev(cdp, 'escolher a Pasta B', `(() => {
        const b = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
          .find((x) => /Pasta B/.test(x.textContent || ""));
        if (!b) return "sem Pasta B no submenu";
        b.click();
        return "cliquei";
      })()`);
      await espera(1000);

      const depois = await ev(cdp, 'as pastas depois de mover', LER);
      const aAgora = (depois || []).find((p) => p.id === pastaA)?.dentro ?? [];
      const aB = (depois || []).find((p) => p.id === pastaB)?.dentro ?? [];
      console.log('\n  *** A pasta A ......... ' + JSON.stringify(aAgora));
      console.log('  *** A pasta B ......... ' + JSON.stringify(aB));
      console.log('  *** esta nas DUAS ..... ' + (aAgora.length > 0 && aB.length > 0));
    }

    console.log('\n     print ..... ' + await (async () => {
      const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
      const p = `${SAIDA}/PASTAS-APP-6-MOVER.png`;
      fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
      return p;
    })());
  }

  // ---- 5. limpar pelo id ----
  await ev(cdp, 'limpar (pelos ids)', `(() => {
    const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
    const ids = (d.pastas || []).map((p) => p.id);
    if (!ids.length) return { nada: true };
    const pl = (d.pastas || []).filter((p) => ids.includes(p.id)).flatMap((p) => p.playlists_internas || []);
    d.pastas = [];
    const ordem = [];
    for (const i of (d.ordem || [])) {
      if (ids.includes(i.id)) { for (const x of pl) if (!ordem.some((y) => y.id === x)) ordem.push({ tipo: "playlist", id: x }); continue; }
      ordem.push(i);
    }
    for (const x of pl) if (!ordem.some((y) => y.id === x)) ordem.push({ tipo: "playlist", id: x });
    d.ordem = ordem;
    localStorage.setItem("roquetify:pastas", JSON.stringify(d));
    return { apaguei: ids, naFila: ordem.length };
  })()`);

  console.log('\n  --- excepcoes no CDP ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e.split('\n')[0]);

  console.log('\n' + '='.repeat(88));
  await cdp.enviar('Page.reload', { ignoreCache: false }).catch(() => {});
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
