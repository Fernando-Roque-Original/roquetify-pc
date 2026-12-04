/**
 * language: JavaScript (ESM) — as duas faixas do print, onde estiverem
 * file: sondas/as-duas-faixas-do-print.mjs
 *
 * ===========================================================================
 * A PROVA QUE FALTA
 * ===========================================================================
 * *O operador viu «fu maça» e «Me Orienta» **com as iniciais** em vez da capa.*
 * *Sao duas das 4 sem `artworkUrl` — *mas com `videoId`.*
 *
 * *A cura (`https://i.ytimg.com/vi/<videoId>/mqdefault.jpg`) esta' no
 * `aplicarCapa()`.*
 *
 * ***Esta sonda encontra as duas faixas onde estiverem desenhadas e diz o que
 * ve^:*** *`<img>` carregado, ou `.art-fallback`.*
 *
 * *Percorre as rotas que desenham faixas: Home, Biblioteca, Recentes.*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 45000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(34)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(34)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(34)} ${t && t.length > 460 ? t.slice(0, 460) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * *Procura os cartoes cujo texto contem os nomes procurados.*
 * *Devolve, para cada um: tem `<img>` carregado, ou `.art-fallback`?*
 */
const PROCURAR = (nome) => `(() => {
  const alvo = ${JSON.stringify(nome)}.toLowerCase();
  const todos = [...document.querySelectorAll("article, li, .card, [class*=card], div")];
  const achados = [];
  for (const c of todos) {
    const t = (c.innerText || "").toLowerCase();
    if (!t.includes(alvo)) continue;
    // *o mais pequeno que ainda tenha capa*
    const temCapa = c.querySelector("img, .art-fallback");
    if (!temCapa) continue;
    const filhosComCapa = [...c.querySelectorAll("img, .art-fallback")];
    if (filhosComCapa.length > 2) continue;   // *contentores grandes*
    const img = c.querySelector("img");
    const fb = c.querySelector(".art-fallback");
    achados.push({
      texto: (c.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 40),
      TIPO: img ? "IMG" : (fb ? "*** INICIAIS ***" : "?"),
      carregou: img ? img.naturalWidth > 0 : null,
      src: img ? (img.getAttribute("src") || "").slice(-46) : (fb ? (fb.textContent || "") : null),
    });
    if (achados.length >= 3) break;
  }
  return achados.length ? achados : "nao encontrada nesta rota";
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' AS DUAS FAIXAS DO PRINT — onde estiverem');
  console.log('='.repeat(98) + '\n');

  const rotas = [['#/home', 'Home'], ['#/library', 'Biblioteca'], ['#/history', 'Recentes']];

  for (const [hash, nome] of rotas) {
    console.log(`  ── ${nome} (${hash}) ──`);
    await ev(cdp, '  abrir', `location.hash = ${JSON.stringify(hash)}; "ok"`);
    await espera(3000);
    // *rola para forçar o desenho das seccoes mais abaixo*
    await ev(cdp, '  rolar', `(() => { const w = document.querySelector(".workspace"); if (w) w.scrollTop = w.scrollHeight; window.scrollTo(0, document.body.scrollHeight); return "ok"; })()`);
    await espera(1800);

    console.log('  «fumaça»');
    await ev(cdp, '    o cartao', PROCURAR('fuma'));
    console.log('  «Me Orienta»');
    await ev(cdp, '    o cartao', PROCURAR('orienta'));
    console.log('');
  }

  // ---- e o print da rota onde estiverem ----
  await ev(cdp, 'voltar a Home e procurar', 'location.hash = "#/home"; "ok"');
  await espera(3000);
  await ev(cdp, 'rolar ate a seccao', `(() => {
    const alvo = [...document.querySelectorAll("article, li, .card, [class*=card]")].find((c) => /orienta|fuma/i.test(c.innerText || ""));
    alvo?.scrollIntoView({ block: "center" });
    return alvo ? "achei" : "nao";
  })()`);
  await espera(1200);

  const caixa = await ev(cdp, 'a caixa para o print', `(() => {
    const c = [...document.querySelectorAll("article, li, .card, [class*=card]")].find((x) => /orienta|fuma/i.test(x.innerText || ""));
    if (!c) return null;
    let box = c;
    for (let i = 0; i < 2 && box.parentElement; i++) box = box.parentElement;
    const r = box.getBoundingClientRect();
    return { x: Math.max(0, Math.round(r.left) - 10), y: Math.max(0, Math.round(r.top) - 10), width: Math.min(1500, Math.round(r.width) + 20), height: Math.min(520, Math.round(r.height) + 20) };
  })()`);

  if (caixa && typeof caixa === 'object') {
    console.log('\n     print ..... ' + await (async () => {
      const s = await cdp.enviar('Page.captureScreenshot', {
        format: 'png',
        clip: { x: caixa.x, y: caixa.y, width: caixa.width, height: caixa.height, scale: 1 },
      });
      const p = `${SAIDA}/CAPAS-AS-DUAS-FAIXAS.png`;
      fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
      return p;
    })());
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
