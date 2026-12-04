/**
 * language: JavaScript (ESM) — o print NOVO das capas de «Suas musicas mais ouvidas»
 * file: sondas/o-print-das-capas-novas.mjs
 *
 * ===========================================================================
 * PORQUE UM PRINT NOVO
 * ===========================================================================
 * *O print anterior (`CAPAS-AS-DUAS-FAIXAS.png`) mostra «F(» e «MO» — *mas foi
 * gravado **antes** da cura do `arteParaItem`.*
 *
 * ***Um print e' uma prova datada.*** *Este grava a seccao «Suas musicas mais
 * ouvidas» **agora**, com a medicao de cada cartao a acompanhar — *para o print e
 * o numero nao poderem discordar.*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(36)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(36)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 240)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(36)} ${t && t.length > 500 ? t.slice(0, 500) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(96));
  console.log(' AS CAPAS, AGORA — o print e o numero juntos');
  console.log('='.repeat(96) + '\n');

  await ev(cdp, 'ir para a Home', 'location.hash = "#/home"; "ok"');
  await espera(3200);

  // *rolar ate' a seccao*
  const achou = await ev(cdp, 'achar «Suas musicas mais ouvidas»', `(() => {
    const h = [...document.querySelectorAll("h1, h2, h3")].find((x) => /suas m[uú]sicas mais ouvidas/i.test(x.textContent || ""));
    if (!h) return "nao achei";
    h.scrollIntoView({ block: "start" });
    return { titulo: h.textContent.trim().slice(0, 40) };
  })()`);
  void achou;
  await espera(2000);

  // *a medicao de cada cartao dessa seccao*
  const medicao = await ev(cdp, 'cada cartao: capa ou iniciais?', `(() => {
    const h = [...document.querySelectorAll("h1, h2, h3")].find((x) => /suas m[uú]sicas mais ouvidas/i.test(x.textContent || ""));
    if (!h) return "sem seccao";
    // *a seccao e' o pai que contem os cartoes*
    let sec = h.parentElement;
    for (let i = 0; i < 4 && sec && sec.querySelectorAll("[data-item-id]").length < 3; i++) sec = sec.parentElement;
    if (!sec) return "sem cartoes";
    const cartoes = [...sec.querySelectorAll("[data-item-id]")];
    const out = cartoes.map((c) => {
      const img = c.querySelector("img");
      const fb = c.querySelector(".art-fallback");
      const nome = (c.querySelector("strong") || {}).textContent || "";
      return {
        nome: nome.trim().slice(0, 22),
        CAPA: img ? (img.naturalWidth > 0 ? "IMG ok" : "IMG falhou") : (fb ? "*** INICIAIS ***" : "?"),
        src: img ? (img.getAttribute("src") || "").slice(-34) : null,
      };
    });
    return { cartoes: out.length, comIniciais: out.filter((o) => o.CAPA.includes("INICIAIS")).length, out };
  })()`);
  void medicao;

  // *a caixa para o print*
  const caixa = await ev(cdp, 'a caixa da seccao', `(() => {
    const h = [...document.querySelectorAll("h1, h2, h3")].find((x) => /suas m[uú]sicas mais ouvidas/i.test(x.textContent || ""));
    if (!h) return null;
    let sec = h.parentElement;
    for (let i = 0; i < 4 && sec && sec.querySelectorAll("[data-item-id]").length < 3; i++) sec = sec.parentElement;
    if (!sec) return null;
    const r = sec.getBoundingClientRect();
    return { x: Math.max(0, Math.round(r.left)), y: Math.max(0, Math.round(r.top)), width: Math.min(1900, Math.round(r.width)), height: Math.min(560, Math.round(r.height)) };
  })()`);

  if (caixa && typeof caixa === 'object') {
    console.log('\n     print ..... ' + await (async () => {
      const s = await cdp.enviar('Page.captureScreenshot', {
        format: 'png',
        clip: { x: caixa.x, y: caixa.y, width: caixa.width, height: caixa.height, scale: 1 },
      });
      const p = `${SAIDA}/CAPAS-CONSERTADAS-AGORA.png`;
      fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
      return p;
    })());
  } else {
    console.log('  *** nao consegui a caixa para o print ***');
  }

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
