/**
 * language: JavaScript (ESM) — rename e mover, com o CDP a OUVIR as excepcoes
 * file: sondas/o-rename-e-o-mover-2.mjs
 *
 * ===========================================================================
 * O RELATO: «o renomear ainda nao esta funcionando, e colocar em outra pasta
 * tambem nao»
 * ===========================================================================
 * *MEDIDO antes: o rename da playlist gravava e a sidebar acompanhava.*
 * ***Mas o operador diz que nao.*** *Logo o caminho dele e' outro — *e o meu
 * teste usava `form.requestSubmit()` em vez de **carregar no botao**.
 *
 * *E o «colocar em outra pasta» tem **tres** caminhos:*
 *   1. o `->` do balao
 *   2. arrastar para dentro de uma pasta
 *   3. arrastar para **fora** (para a raiz) — ***que nao existe.***
 *
 * *Esta sonda ouve `Runtime.exceptionThrown` **desde o inicio** e mede os tres.*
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
      const d = m.params.exceptionDetails;
      eventos.push({
        texto: String(d?.exception?.description || d?.text || '').split('\n').slice(0, 4).join(' | ').slice(0, 400),
      });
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
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(34)} ${t && t.length > 190 ? t.slice(0, 190) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const LER_PASTAS = `(() => { const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
  return (d.pastas || []).map((p) => ({ id: p.id, nome: p.nome, dentro: p.playlists_internas })); })()`;
const LER_PL = `(() => JSON.parse(localStorage.getItem("roquetify:playlists") || "[]").map((p) => ({ id: p.id, nome: p.nome })))()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Log.enable').catch(() => {});
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(90));
  console.log(' RENAME (pelo BOTAO) e MOVER — com o CDP a ouvir');
  console.log('='.repeat(90) + '\n');

  await ev(cdp, 'biblioteca', 'location.hash = "#/library"');
  await espera(1500);
  cdp.eventos.length = 0;

  // =================================================================== 1. RENAME
  const id0 = await ev(cdp, 'o id da 1.a playlist',
    'document.querySelector(".sidebar-favorites > *[data-tipo=playlist]")?.dataset?.id ?? null');
  if (id0) {
    await ev(cdp, 'abrir o menu', `(() => {
      const el = document.querySelector('.sidebar-favorites > *[data-id="${id0}"]');
      const r = el.getBoundingClientRect();
      el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
        clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
      return "ok";
    })()`);
    await espera(500);
    await ev(cdp, 'clicar Renomear', `(() => {
      const b = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
        .find((x) => /renomear playlist/i.test(x.textContent || ""));
      b?.click();
      return b ? "cliquei" : "sem item";
    })()`);
    await espera(1600);

    await ev(cdp, 'o dialogo', 'Boolean(document.querySelector("#playlist-rename-dialog")?.open)');
    await ev(cdp, 'escrever', `(() => {
      const c = document.querySelector("#playlist-rename-input");
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      setter.call(c, "Nome pelo BOTAO");
      c.dispatchEvent(new Event("input", { bubbles: true }));
      return c.value;
    })()`);
    await espera(150);
    // ***O CAMINHO DO OPERADOR: carregar no botao Salvar — *nao `requestSubmit`***
    const botaoSalvar = await ev(cdp, 'o botao Salvar',
      `(() => { const d = document.querySelector("#playlist-rename-dialog");
        const b = d?.querySelector('button[type="submit"], button[value="salvar"]');
        return b ? b.textContent : "(sem botao submit)"; })()`);
    void botaoSalvar;
    await ev(cdp, 'CLICAR no Salvar', `(() => {
      const d = document.querySelector("#playlist-rename-dialog");
      const b = d?.querySelector('button[type="submit"], button[value="salvar"]');
      if (!b) return "sem botao";
      b.click();
      return "cliquei em «" + b.textContent + "»";
    })()`);
    await espera(1200);

    await ev(cdp, 'o dialogo fechou?', '!document.querySelector("#playlist-rename-dialog")?.open');
    await ev(cdp, 'o ARMazem', `(JSON.parse(localStorage.getItem("roquetify:playlists") || "[]").find((p) => p.id === "${id0}") || {}).nome ?? null`);
    await ev(cdp, 'a SIDEBAR', `document.querySelector('.sidebar-favorites > *[data-id="${id0}"] strong')?.textContent ?? null`);
    await ev(cdp, 'o h1', 'document.querySelector(".collection-hero-copy h1")?.textContent ?? null');
  }

  // ==================================================================== 2. PASTAS
  await ev(cdp, 'juntar duas numa pasta', `(() => {
    const els = [...document.querySelectorAll(".sidebar-favorites > *")].filter((e) => e.dataset?.tipo === "playlist");
    if (els.length < 2) return "preciso de 2";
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
  await espera(900);
  const p1 = await ev(cdp, 'as pastas', LER_PASTAS);
  const pastaA = p1?.[0]?.id ?? null;

  // *uma 2.a pasta, criada pelo menu de uma playlist que ainda esteja solta*
  await ev(cdp, 'criar a 2.a pasta', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const solta = document.querySelector('.sidebar-favorites > *[data-tipo="playlist"]');
    if (!solta) return "sem solta";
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
    if (!d || !c) return "sem dialogo";
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(c, "Pasta dois");
    c.dispatchEvent(new Event("input", { bubbles: true }));
    await esperar(120);
    d.querySelector('button[type="submit"], button[value="salvar"]')?.click();
    await esperar(900);
    return "ok";
  })()`);
  await espera(800);
  const p2 = await ev(cdp, 'as duas pastas', LER_PASTAS);
  const pastaB = (p2 || []).find((p) => p.nome === 'Pasta dois')?.id ?? null;
  console.log(`\n  a pasta A: ${pastaA}   a pasta B: ${pastaB}`);

  // *agora a pasta A tem 2 playlists e a B tem 1: escolho uma da A para mover*
  const dentroA = (p2 || []).find((p) => p.id === pastaA)?.dentro ?? [];
  const aMover = dentroA[0] ?? null;

  // =============================================================== 3. O `->`
  if (pastaA && pastaB) {
    await ev(cdp, 'abrir o balao da pasta A', `(() => {
      const p = document.querySelector('.sidebar-pasta[data-id="${pastaA}"]');
      p?.click();
      return p ? "cliquei" : "sem linha";
    })()`);
    await espera(700);
    const temSeta = await ev(cdp, 'o -> esta lá?',
      `Boolean(document.querySelector(".balao-da-pasta-item .balao-da-pasta-mover"))`);
    if (temSeta) {
      await ev(cdp, 'clicar no ->', `(() => {
        const b = document.querySelector(".balao-da-pasta-item .balao-da-pasta-mover");
        b?.click();
        return b ? "cliquei" : "sem seta";
      })()`);
      await espera(600);
      await ev(cdp, 'o submenu',
        `[...document.querySelectorAll('#track-context-menu [role="menuitem"]')].map((b) => b.textContent)`);
      await ev(cdp, 'escolher Pasta dois', `(() => {
        const b = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
          .find((x) => /Pasta dois/.test(x.textContent || ""));
        b?.click();
        return b ? "cliquei" : "sem opcao";
      })()`);
      await espera(1000);
      const p3 = await ev(cdp, 'as pastas depois do ->', LER_PASTAS);
      const aB = (p3 || []).find((p) => p.id === pastaB)?.dentro ?? [];
      console.log('     -> a pasta B tem: ' + JSON.stringify(aB)
        + '   *** e a que movi: ' + (aMover ? aB.includes(aMover) : '?') + ' ***');
    }
  }

  // ======================================================= 4. ARRASTAR PARA FORA
  // *arrastar uma playlist da pasta para a RAIZ — *isto NAO existe hoje*
  await ev(cdp, 'arrastar para fora (existe?)', `(() => {
    // *nao ha alvo de «raiz» — so' a propria lista*
    const caixa = document.querySelector(".sidebar-favorites");
    return { temAlvoDeRaiz: caixa.getAttribute("data-drop-raiz") === "true" };
  })()`);

  await ev(cdp, 'print', '1');
  console.log('\n     print ..... ' + await (async () => {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/PASTAS-APP-7-RENAME-MOVER.png`;
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  })());

  // ============================================================== 5. LIMPAR
  await ev(cdp, 'limpar (pelos ids)', `(() => {
    const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
    const ids = (d.pastas || []).map((p) => p.id);
    const pl = (d.pastas || []).flatMap((p) => p.playlists_internas || []);
    d.pastas = [];
    const ordem = [];
    for (const i of (d.ordem || [])) {
      if (ids.includes(i.id)) { for (const x of pl) if (!ordem.some((y) => y.id === x)) ordem.push({ tipo: "playlist", id: x }); continue; }
      ordem.push(i);
    }
    for (const x of pl) if (!ordem.some((y) => y.id === x)) ordem.push({ tipo: "playlist", id: x });
    d.ordem = ordem;
    localStorage.setItem("roquetify:pastas", JSON.stringify(d));
    // *e o nome da playlist volta*
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    for (const p of l) if (p.nome === "Nome pelo BOTAO") p.nome = "Piratas Ninjas e Saiyadins Gangsters";
    localStorage.setItem("roquetify:playlists", JSON.stringify(l));
    return { pastasApagadas: ids, naFila: ordem.length };
  })()`);

  console.log('\n  --- O QUE O CDP OUVIU (excepcoes) ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e.texto);

  console.log('\n' + '='.repeat(90));
  await cdp.enviar('Page.reload', { ignoreCache: false }).catch(() => {});
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
