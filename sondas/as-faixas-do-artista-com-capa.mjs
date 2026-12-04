/**
 * language: JavaScript (ESM) — as faixas do Djonga com «Ouvir · Fila»
 * file: sondas/as-faixas-do-artista-com-capa.mjs
 *
 * ===========================================================================
 * O PRINT DO OPERADOR
 * ===========================================================================
 * *Quatro cartoes da **mesma forma**:* *capa, nome da faixa, artista, e os botoes
 * **«Ouvir»** e **«+ Fila»** — *todos do Djonga.*
 *
 * *«fu maça (feat. Iza Sab…)» e «Me Orienta (feat. MC…)» mostram o **inicio do
 * nome**; «SOLTO (feat. Hot & C…» e «Ó Quem Chega» têm capa.*
 *
 * ***Sao duas das 4 sem arte que a sonda do historico encontrou.***
 *
 * O que se mede, no sitio certo:
 *   1. achar os cartoes com **«+ Fila»** *(a assinatura do componente)*
 *   2. contar os `.art-fallback` entre eles
 *   3. ver o `src` das que tem `<img>` — *o `videoId` resolveu-as?*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(40)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(40)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(40)} ${t && t.length > 480 ? t.slice(0, 480) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * *Os cartoes com «+ Fila» — *a assinatura do componente do print.*
 *
 * *Devolve, por cartao: o nome, o tipo de capa, e o `src` quando ha' `<img>`.*
 */
const OS_CARTOES = `(() => {
  const botoes = [...document.querySelectorAll("button")].filter((b) => /fila/i.test((b.textContent || "").trim()) && !/limpar|fechar/i.test((b.getAttribute("aria-label") || "")));
  const cartoes = [];
  for (const b of botoes) {
    let c = b.parentElement;
    for (let i = 0; i < 5 && c; i++) {
      if (c.querySelector("img, .art-fallback")) { cartoes.push(c); break; }
      c = c.parentElement;
    }
  }
  const unicos = [...new Set(cartoes)];
  return unicos.slice(0, 10).map((c) => {
    const img = c.querySelector("img");
    const fb = c.querySelector(".art-fallback");
    const nome = (c.querySelector("strong, h3, h4, h5, .card-title, [class*=title]") || {}).textContent || "";
    return {
      nome: nome.trim().slice(0, 26),
      TIPO: img ? "IMG" : (fb ? "*** INICIAIS ***" : "?"),
      carregou: img ? img.naturalWidth > 0 : null,
      src: img ? (img.getAttribute("src") || "").slice(-52) : (fb ? (fb.textContent || "") : null),
    };
  });
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' AS FAIXAS COM «OUVIR · FILA» — as do print');
  console.log('='.repeat(98) + '\n');

  // ---- 1. quantos cartoes deste tipo existem na home ----
  await ev(cdp, 'ir para a Home', 'location.hash = "#/home"');
  await espera(3000);
  const n = await ev(cdp, '1. cartoes com «+ Fila»', `(() => {
    const b = [...document.querySelectorAll("button")].filter((x) => /^\\s*\\+?\\s*fila\\s*$/i.test((x.textContent || "").trim()));
    return { botoes: b.length };
  })()`);
  void n;

  const naHome = await ev(cdp, '2. esses cartoes, na Home', OS_CARTOES);
  void naHome;

  // ---- 3. abrir o Djonga («Seus artistas mais ouvidos») ----
  console.log('\n  3. ABRIR O DJONGA');
  await ev(cdp, 'clicar no cartao do Djonga', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const cartoes = [...document.querySelectorAll("article, li, div")].filter((c) => {
      const t = (c.innerText || "");
      return /^Djonga/i.test(t.trim()) && /Ouvir/i.test(t);
    });
    if (!cartoes.length) return "sem cartao do Djonga";
    const c = cartoes[0];
    const link = c.querySelector("a") || c;
    link.click();
    await esperar(3000);
    return { hash: location.hash };
  })()`);
  await espera(2500);

  const pagina = await ev(cdp, 'a pagina aberta', `({ hash: location.hash, titulo: document.querySelector("h1")?.textContent?.trim()?.slice(0, 40) })`);
  void pagina;

  await ev(cdp, 'rolar para achar os cartoes', `(() => {
    const b = [...document.querySelectorAll("button")].filter((x) => /fila/i.test((x.textContent || "").trim()));
    b[0]?.scrollIntoView({ block: "center" });
    return "ok";
  })()`);
  await espera(1500);

  const noDjonga = await ev(cdp, '4. os cartoes do Djonga', OS_CARTOES);
  void noDjonga;

  // ---- 5. o print ----
  const caixa = await ev(cdp, '5. a caixa para o print', `(() => {
    const b = [...document.querySelectorAll("button")].filter((x) => /fila/i.test((x.textContent || "").trim()));
    if (!b.length) return null;
    let c = b[0];
    for (let i = 0; i < 5 && c.parentElement; i++) c = c.parentElement;
    const r = c.getBoundingClientRect();
    return { x: Math.max(0, Math.round(r.left) - 20), y: Math.max(0, Math.round(r.top) - 20), width: Math.min(1500, Math.round(r.width) + 40), height: Math.min(560, Math.round(r.height) + 40) };
  })()`);

  if (caixa && typeof caixa === 'object') {
    console.log('\n     print ..... ' + await (async () => {
      const s = await cdp.enviar('Page.captureScreenshot', {
        format: 'png',
        clip: { x: caixa.x, y: caixa.y, width: caixa.width, height: caixa.height, scale: 1 },
      });
      const p = `${SAIDA}/CAPAS-DO-ARTISTA.png`;
      fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
      return p;
    })());
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
