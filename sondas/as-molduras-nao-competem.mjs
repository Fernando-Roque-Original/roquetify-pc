/**
 * language: JavaScript (ESM) — as duas molduras nunca competem
 * file: sondas/as-molduras-nao-competem.mjs
 *
 * ===========================================================================
 * O ULTIMO PEDIDO
 * ===========================================================================
 * ***«pode acabar caindo dentro de outra pasta».***
 *
 * *A moldura da RAIZ esta' na seccao — *que CONTEM as pastas.* *Com as duas
 * acesas ao mesmo tempo, uma moldura a' volta de uma pasta que faz outra coisa
 * e' uma pergunta: «afinal onde vou cair?»*
 *
 * ***A regra nova: quem esta' debaixo do rato manda.***
 *
 *   1. rato sobre o VAZIO ......... so' `.is-drop-raiz`
 *   2. rato sobre uma PASTA ....... so' `.is-drop-into`  *(a raiz apaga-se)*
 *   3. rato no CABECALHO .......... so' `.is-drop-raiz`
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(40)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(40)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(40)} ${t && t.length > 190 ? t.slice(0, 190) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(92));
  console.log(' AS DUAS MOLDURAS NAO COMPETEM');
  console.log('='.repeat(92) + '\n');

  // *estado limpo + uma pasta com uma playlist*
  await ev(cdp, 'repor', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem: l.map((p) => ({ tipo: "playlist", id: p.id })) }));
    location.hash = "#/library"; location.reload();
    return "ok";
  })()`);
  await espera(4200);

  const ok = await ev(cdp, 'juntar duas', `(() => {
    const els = [...document.querySelectorAll(".sidebar-favorites > *")].filter((e) => e.dataset?.tipo === "playlist");
    if (els.length < 2) return "preciso de 2 (ha " + els.length + ")";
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
  if (ok !== 'ok') { console.log('  ' + ok); try { cdp.ws.close(); } catch { /* ok */ } return; }
  await espera(900);

  // *as tres posições*
  const teste = await ev(cdp, 'nos tres sitios', `(() => {
    const zona = document.querySelector(".sidebar-library");
    const lista = document.querySelector(".sidebar-favorites");
    const pasta = document.querySelector(".sidebar-pasta");
    const head = document.querySelector(".sidebar-library-heading");
    const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
    const id = (d.pastas || [])[0]?.playlists_internas?.[0];
    if (!id || !zona || !pasta) return { erro: "faltam peças" };
    const rz = zona.getBoundingClientRect();
    const rl = lista.getBoundingClientRect();
    const rp = pasta.getBoundingClientRect();
    const rh = head.getBoundingClientRect();

    const medir = (x, y, onde) => {
      // *limpo as classes antes de cada teste*
      zona.classList.remove("is-drop-raiz");
      document.querySelectorAll(".sidebar-pasta").forEach((p) => p.classList.remove("is-drop-into", "is-drop-target"));
      const dt = new DataTransfer();
      dt.setData("text/plain", "playlist:" + id);
      const opts = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, dataTransfer: dt };
      // *o alvo certo: o que esta' naquele ponto*
      const alvoReal = document.elementFromPoint(x, y);
      const alvoPasta = alvoReal?.closest?.(".sidebar-pasta") ?? pasta;
      alvoPasta.dispatchEvent(new DragEvent("dragover", opts));
      zona.dispatchEvent(new DragEvent("dragover", opts));
      zona.dispatchEvent(new DragEvent('dragenter', opts));
      zona.dispatchEvent(new DragEvent('dragover', opts));
      return {
        onde,
        raiz: zona.classList.contains("is-drop-raiz"),
        pasta: pasta.classList.contains("is-drop-into"),
        osDoisAcenderam: zona.classList.contains("is-drop-raiz") && pasta.classList.contains("is-drop-into"),
      };
    };

    return {
      sobreAVazio: medir(Math.round(rz.left + rz.width / 2), Math.round(rl.bottom + 60), "vazio"),
      sobreOCabecalho: medir(Math.round(rh.left + rh.width / 2), Math.round(rh.top + rh.height / 2), "cabecalho"),
      sobreAPasta: medir(Math.round(rp.left + rp.width / 2), Math.round(rp.top + rp.height * 0.85), "pasta"),
    };
  })()`);

  if (teste && !teste.erro) {
    for (const k of ['sobreAVazio', 'sobreOCabecalho', 'sobreAPasta']) {
      const t = teste[k];
      console.log(`  ${String(t.onde).padEnd(12)} raiz=${String(t.raiz).padEnd(5)} pasta=${String(t.pasta).padEnd(5)}  *** os dois juntos: ${t.osDoisAcenderam} ***`);
    }
  } else if (teste) {
    console.log('  ' + teste.erro);
  }

  // *limpar e tirar um print no vazio*
  await ev(cdp, 'moldura no vazio, para o print', `(() => {
    const zona = document.querySelector(".sidebar-library");
    const lista = document.querySelector(".sidebar-favorites");
    const rz = zona.getBoundingClientRect();
    const rl = lista.getBoundingClientRect();
    const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
    const id = (d.pastas || [])[0]?.playlists_internas?.[0];
    const dt = new DataTransfer();
    dt.setData("text/plain", "playlist:" + id);
    const opts = { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(rz.left + rz.width / 2), clientY: Math.round(rl.bottom + 80), dataTransfer: dt };
    zona.dispatchEvent(new DragEvent("dragover", opts));
    zona.classList.add("is-drop-raiz");
    return "ok";
  })()`);

  console.log('\n     print ..... ' + await (async () => {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/PASTAS-APP-17-SO-A-RAIZ.png`;
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  })());

  await ev(cdp, 'limpar', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem: l.map((p) => ({ tipo: "playlist", id: p.id })) }));
    location.reload();
    return "ok";
  })()`);

  console.log('\n' + '='.repeat(92));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
