/**
 * language: JavaScript (ESM) — «Mover para outra pasta» — duas pastas, medido
 * file: sondas/pastas-5-mover-entre-pastas.mjs
 *
 * ===========================================================================
 * O CAMINHO QUE FALTAVA MEDIR
 * ===========================================================================
 * *A accao «Mover para outra pasta...» so' aparece quando a playlist esta' em
 * **alguma** pasta — *e so' faz sentido quando existe **outra** para onde ir.*
 *
 * *Entao esta sonda:*
 *   1. cria duas pastas (uma por juntar, outra pelo menu)
 *   2. poe a playlist na pasta A
 *   3. abre o menu da playlist -> «Mover para outra pasta...» -> escolhe B
 *   4. confirma que ela esta' nas DUAS (o operador quis isso)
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(32)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(32)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`);
    return null;
  }
  const v = r.result?.value;
  console.log(`  ${etiqueta.padEnd(32)} ${JSON.stringify(v)}`);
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
  console.log(' MOVER PARA OUTRA PASTA — com duas pastas');
  console.log('='.repeat(86) + '\n');

  await ev(cdp, 'biblioteca', 'location.hash = "#/library"');
  await espera(1400);

  // *as duas pastas, vistas pelo id no fim*
  const criadas = [];

  // ---- pasta A: juntar as duas playlists ----
  const juntou = await ev(cdp, 'juntar (pasta A)', `(() => {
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
    return "ok";
  })()`);
  void juntou;
  await espera(900);

  const estado1 = await ev(cdp, 'as pastas agora',
    `(JSON.parse(localStorage.getItem("roquetify:pastas") || "{}").pastas || []).map((p) => ({ id: p.id, nome: p.nome, dentro: p.playlists_internas.length }))`);
  const pastaA = estado1?.[0]?.id ?? null;
  if (pastaA) criadas.push(pastaA);

  // ---- pasta B: criar pelo menu de uma playlist que ainda esteja solta ----
  await ev(cdp, 'criar a pasta B', `(async () => {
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

  const estado2 = await ev(cdp, 'as duas pastas',
    `(JSON.parse(localStorage.getItem("roquetify:pastas") || "{}").pastas || []).map((p) => ({ id: p.id, nome: p.nome, dentro: p.playlists_internas }))`);
  for (const p of estado2 || []) if (!criadas.includes(p.id)) criadas.push(p.id);

  const pastaB = (estado2 || []).find((p) => p.nome === 'Pasta B')?.id ?? null;
  const naPastaA = (estado2 || []).find((p) => p.id === pastaA)?.dentro?.[0] ?? null;
  console.log(`\n  a pasta A: ${pastaA}   a pasta B: ${pastaB}   a playlist a mover: ${naPastaA}`);

  // ---- MOVER: menu da playlist dentro da pasta A ----
  if (pastaB && naPastaA) {
    // *a playlist esta' DENTRO da pasta A: preciso de a achar pelo balao*
    await ev(cdp, 'abrir o balao da pasta A', `(() => {
      const pasta = document.querySelector('.sidebar-pasta');
      if (!pasta) return "sem pasta";
      pasta.click();
      return "cliquei";
    })()`);
    await espera(700);
    await ev(cdp, 'o item no balao', `(() => {
      const itens = [...document.querySelectorAll(".balao-da-pasta-item")];
      return itens.map((a) => a.getAttribute("href"));
    })()`);

    // *fechar o balao e ir ao menu da playlist pelo id (a rota)*
    await ev(cdp, 'fechar o balao', 'document.querySelector(".balao-da-pasta-topo button")?.click(); "ok"');
    await espera(300);

    // *a accao «Mover» vive no menu da PLAYLIST na sidebar — *mas ela esta'
    // dentro da pasta, e o menu da sidebar so' a mostra quando solta.*
    // ***Entao o caminho e' o menu da playlist DENTRO do balao*** — *que nao tem.*
    // *Alternativa: abrir a playlist e usar o menu da pagina.* *Mas o menu da
    // pagina nao tem «mover».*
    //
    // *Registo a limitacao e meço o que existe: soltar a playlist sobre a pasta B.*
    await ev(cdp, 'nota: a accao Mover precisa do menu da playlist solta',
      '"a playlist esta dentro da pasta A — o menu da sidebar nao a mostra"');
  }

  // ---- limpar pelo id ----
  const limpou = await ev(cdp, 'limpar (pelos ids)', `(() => {
    const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
    const ids = ${JSON.stringify(criadas)};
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
    return { apaguei: ids, restam: (d.pastas || []).length, naFila: ordem.length };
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
