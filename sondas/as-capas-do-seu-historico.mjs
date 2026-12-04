/**
 * language: JavaScript (ESM) — as capas de «Do seu historico», no sitio certo
 * file: sondas/as-capas-do-seu-historico.mjs
 *
 * ===========================================================================
 * O PRINT DO OPERADOR
 * ===========================================================================
 * *Quatro cartoes horizontais («fu maça», «SOLTO», «Ó Quem Chega», «Me Orienta»),
 * todos do Djonga, e o canto diz **«Do seu historico»**.*
 * *Dois deles mostram o **inicio do nome** em letras grandes — *o `.art-fallback`.*
 *
 * *A sonda anterior mediu a **biblioteca**, que nao e' este sitio.*
 *
 * O QUE SE MEDE AQUI
 * ==================
 *   1. achar a seccao «Do seu historico»
 *   2. contar os `.art-fallback` **dentro dela**
 *   3. ver o `src` de cada `<img>` — *as que tem arte por `videoId` mostram-no?*
 *   4. print so' desse bloco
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
  console.log(`  ${etiqueta.padEnd(40)} ${t && t.length > 400 ? t.slice(0, 400) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' AS CAPAS DE «DO SEU HISTORICO»');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'ir para a Home', 'location.hash = "#/home"');
  await espera(3000);
  await ev(cdp, 'e rolar ao topo', `window.scrollTo(0,0); document.querySelector(".workspace")?.scrollTo?.(0,0); "ok"`);
  await espera(800);

  // ---- 1. achar a seccao ----
  const secao = await ev(cdp, '1. a seccao «Do seu historico»', `(() => {
    const alvos = [...document.querySelectorAll("section, div")].filter((el) => /do seu hist[oó]rico/i.test(el.textContent || "") && el.querySelectorAll("img, .art-fallback").length > 0 && el.querySelectorAll("img, .art-fallback").length < 40);
    if (!alvos.length) return { achou: false, textos: [...document.querySelectorAll("h1,h2,h3")].map((h) => h.textContent.trim()).slice(0, 14) };
    // *a mais pequena que ainda contenha a seccao*
    const el = alvos.sort((a, b) => a.querySelectorAll("*").length - b.querySelectorAll("*").length)[0];
    const r = el.getBoundingClientRect();
    return { achou: true, y: Math.round(r.top), h: Math.round(r.height), imgs: el.querySelectorAll("img").length, fallbacks: el.querySelectorAll(".art-fallback").length };
  })()`);
  void secao;

  // ---- 2. cada cartao, com o src ----
  await ev(cdp, '2. cada cartao e o seu src', `(() => {
    const alvos = [...document.querySelectorAll("section, div")].filter((el) => /do seu hist[oó]rico/i.test(el.textContent || "") && el.querySelectorAll("img, .art-fallback").length > 0 && el.querySelectorAll("img, .art-fallback").length < 40);
    if (!alvos.length) return "sem seccao";
    const el = alvos.sort((a, b) => a.querySelectorAll("*").length - b.querySelectorAll("*").length)[0];
    const cartoes = [...el.querySelectorAll("article, li, .card, [class*=card]")];
    const usar = cartoes.length ? cartoes : [...el.children];
    return usar.slice(0, 8).map((c) => {
      const img = c.querySelector("img");
      const fb = c.querySelector(".art-fallback");
      const nome = (c.querySelector("strong, h3, h4, .card-title") || {}).textContent || "";
      return {
        nome: nome.trim().slice(0, 22),
        tipo: img ? "IMG" : (fb ? "INICIAIS" : "?"),
        carregou: img ? img.naturalWidth > 0 : null,
        src: img ? (img.getAttribute("src") || "").slice(-48) : (fb ? (fb.textContent || "").slice(0, 6) : null),
      };
    });
  })()`);

  // ---- 3. o print so' da seccao ----
  const caixa = await ev(cdp, '3. a caixa da seccao, para o print', `(() => {
    const alvos = [...document.querySelectorAll("section, div")].filter((el) => /do seu hist[oó]rico/i.test(el.textContent || "") && el.querySelectorAll("img, .art-fallback").length > 0 && el.querySelectorAll("img, .art-fallback").length < 40);
    if (!alvos.length) return null;
    const el = alvos.sort((a, b) => a.querySelectorAll("*").length - b.querySelectorAll("*").length)[0];
    el.scrollIntoView({ block: "center" });
    const r = el.getBoundingClientRect();
    return { x: Math.max(0, Math.round(r.left)), y: Math.max(0, Math.round(r.top)), width: Math.round(r.width), height: Math.min(Math.round(r.height), 520) };
  })()`);

  if (caixa && typeof caixa === 'object') {
    console.log('\n     print ..... ' + await (async () => {
      const s = await cdp.enviar('Page.captureScreenshot', {
        format: 'png',
        clip: { x: caixa.x, y: caixa.y, width: caixa.width, height: caixa.height, scale: 1 },
      });
      const p = `${SAIDA}/CAPAS-HISTORICO.png`;
      fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
      return p;
    })());
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
