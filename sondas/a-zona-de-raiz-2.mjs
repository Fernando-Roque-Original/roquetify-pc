/**
 * language: JavaScript (ESM) — o vazio, a pasta e a raiz, com o setup certo
 * file: sondas/a-zona-de-raiz-2.mjs
 *
 * ===========================================================================
 * O QUE A SONDA ANTERIOR NAO CONSEGUIU
 * ===========================================================================
 * *Ela criou **duas pastas** e deixou **zero** playlists soltas — *e o teste do
 * «soltar no vazio» precisa de uma playlist que esteja **numa pasta**.*
 *
 * *O setup certo, e e' o único:*
 *
 *     uma playlist DENTRO de uma pasta   -> *a que vai ser arrastada*
 *     as outras SOLTAS                    -> *para a lista ter itens*
 *     uma segunda pasta                   -> *para provar que «em cima dela» entra*
 *
 * *Mede-se:*
 *   1. a moldura acende **abaixo da lista** *(no vazio)?*
 *   2. largar **no vazio** -> a playlist sai da pasta
 *   3. largar **em cima da pasta** -> continua a entrar/mover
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(38)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(38)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 190 ? t.slice(0, 190) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const ESTADO = `(() => { const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
  return { pastas: (d.pastas || []).map((p) => ({ id: p.id, nome: p.nome, dentro: p.playlists_internas.length })), naFila: (d.ordem || []).length }; })()`;

/** *O setup: uma pasta com UMA playlist, outra pasta, e playlists soltas.* */
const SETUP = `
(async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  // *1. juntar duas numa pasta (uma delas vai ser a que arrasto)*
  const els = [...document.querySelectorAll(".sidebar-favorites > *")].filter((e) => e.dataset?.tipo === "playlist");
  if (els.length < 2) return "preciso de 2 soltas (ha " + els.length + ")";
  const alvo = els[1];
  const r = alvo.getBoundingClientRect();
  const dt = new DataTransfer();
  dt.setData("text/plain", "playlist:" + els[0].dataset.id);
  const opts = { bubbles: true, cancelable: true, view: window,
    clientX: Math.round(r.left + r.width / 2), clientY: Math.round(r.top + r.height * 0.85), dataTransfer: dt };
  alvo.dispatchEvent(new DragEvent("dragover", opts));
  alvo.dispatchEvent(new DragEvent("drop", opts));
  await esperar(900);
  return "ok";
})()
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(92));
  console.log(' O VAZIO, A PASTA E A RAIZ');
  console.log('='.repeat(92) + '\n');

  // *estado limpo, com 4 playlists (para sobrar soltas)*
  await ev(cdp, 'repor com 4 playlists', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem: l.map((p) => ({ tipo: "playlist", id: p.id })) }));
    location.hash = "#/library"; location.reload();
    return { playlists: l.length };
  })()`);
  await espera(4200);

  const n = await ev(cdp, 'quantas soltas', `document.querySelectorAll(".sidebar-favorites > *[data-tipo=playlist]").length`);
  if (!n || n < 2) {
    console.log('\n  preciso de 2 playlists soltas — ha ' + n);
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  await ev(cdp, 'juntar duas (pasta 1)', SETUP);
  await espera(900);
  console.log('\n  depois de juntar: ' + JSON.stringify((await ev(cdp, '', ESTADO, false)) ? undefined : undefined));
  const e1 = await cdp.enviar('Runtime.evaluate', { expression: ESTADO, returnByValue: true }).then((r) => r.result.value);
  console.log('  as pastas ......... ' + JSON.stringify(e1));

  // ---- a MEDICAO: a moldura acende no vazio? ----
  const vazio = await ev(cdp, 'a moldura ABAIXO da lista', `(() => {
    const zona = document.querySelector(".sidebar-library");
    const lista = document.querySelector(".sidebar-favorites");
    const rz = zona.getBoundingClientRect();
    const rl = lista.getBoundingClientRect();
    // *o item a arrastar esta' DENTRO da pasta — *pego no id do armazem*
    const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
    const id = (d.pastas || [])[0]?.playlists_internas?.[0];
    if (!id) return { erro: "a pasta esta' vazia" };
    // *ponho a variavel do arrasto a mao, como o dragstart do balao faria*
    const dt = new DataTransfer();
    dt.setData("text/plain", "playlist:" + id);
    const x = Math.round(rz.left + rz.width / 2);
    const y = Math.round(rl.bottom + 40);
    const opts = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, dataTransfer: dt };
    zona.dispatchEvent(new DragEvent("dragenter", opts));
    zona.dispatchEvent(new DragEvent("dragover", opts));
    return {
      id,
      yDoTeste: y,
      aListaAcabaEm: Math.round(rl.bottom),
      aZonaAcabaEm: Math.round(rz.bottom),
      aMolduraAcendeu: zona.classList.contains("is-drop-raiz"),
    };
  })()`);
  void vazio;

  console.log('\n     print (com a moldura no vazio) ..... ' + await (async () => {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/PASTAS-APP-16-VAZIO.png`;
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  })());

  // ---- e LARGAR no vazio ----
  const largou = await ev(cdp, 'largar NO VAZIO', `(() => {
    const zona = document.querySelector(".sidebar-library");
    const lista = document.querySelector(".sidebar-favorites");
    const rz = zona.getBoundingClientRect();
    const rl = lista.getBoundingClientRect();
    const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
    const id = (d.pastas || [])[0]?.playlists_internas?.[0];
    if (!id) return { erro: "sem id" };
    const dt = new DataTransfer();
    dt.setData("text/plain", "playlist:" + id);
    const opts = { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(rz.left + rz.width / 2), clientY: Math.round(rl.bottom + 60), dataTransfer: dt };
    zona.dispatchEvent(new DragEvent("dragover", opts));
    zona.dispatchEvent(new DragEvent("drop", opts));
    return { id };
  })()`);
  void largou;
  await espera(1000);

  const e2 = await cdp.enviar('Runtime.evaluate', { expression: ESTADO, returnByValue: true }).then((r) => r.result.value);
  console.log('\n  *** depois de largar no vazio: ' + JSON.stringify(e2));
  await ev(cdp, 'a sidebar', `[...document.querySelectorAll(".sidebar-favorites > *")].map((e) => e.dataset?.tipo + ":" + ((e.querySelector("strong") || {}).textContent || ""))`);

  // limpar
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
