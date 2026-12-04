/**
 * language: JavaScript (ESM) — o print DEPOIS da Home assentar
 * file: sondas/o-print-depois-de-assentar.mjs
 *
 * ===========================================================================
 * O QUE AS SONDAS ANTERIORES ERRARAM, e como esta evita
 * ===========================================================================
 * *A Home desenha em **duas passagens**: a primeira (no arranque) e a segunda
 * (quando o historico chega).* *As sondas liam sempre a **primeira** — *e o
 * `src escritos: 45` contra `94` mostra isso: o espiao parou a meio.*
 *
 * O QUE ESTA FAZ
 * ==============
 *   1. espera que a contagem de `[data-item-id]` **pare de mudar** *(o desenho
 *      assentou)*
 *   2. so' entao mede: quantos `.art-fallback` existem **no ecra** e quantos
 *      `<img>` carregaram
 *   3. tira o print da seccao «Suas musicas mais ouvidas»
 *
 * ***Nada de prazos fixos:*** *o criterio e' «a contagem parou».*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(38)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(38)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 480 ? t.slice(0, 480) + '…' : t}`);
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
  console.log(' O PRINT DEPOIS DE A HOME ASSENTAR');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'ir para a Home', 'location.hash = "#/home"; "ok"');
  await espera(2000);

  // ---- 1. esperar que a contagem PARE ----
  console.log('  1. a esperar que o desenho assente (a contagem de cartoes parar)');
  let anterior = -1;
  let estavel = 0;
  for (let i = 1; i <= 20; i++) {
    const n = await ev(cdp, `  +${i}s`, `document.querySelectorAll("[data-item-id]").length`);
    if (n === anterior) {
      estavel += 1;
      if (estavel >= 3) {
        console.log(`  *** assentou com ${n} cartoes ***`);
        break;
      }
    } else {
      estavel = 0;
      anterior = n;
    }
    await espera(1000);
  }

  // ---- 2. a medicao, agora que assentou ----
  console.log('\n  2. A MEDICAO');
  await ev(cdp, 'os cartoes e as capas', `(() => {
    const todos = [...document.querySelectorAll("[data-item-id]")];
    const fallbacks = [...document.querySelectorAll(".art-fallback")];
    const imgs = [...document.querySelectorAll("img")];
    return {
      cartoes: todos.length,
      artFallbacksNoDom: fallbacks.length,
      iniciais: fallbacks.map((f) => (f.textContent || "").slice(0, 6)),
      imgs: imgs.length,
      imgsCarregadas: imgs.filter((i) => i.naturalWidth > 0).length,
      imgsComYtimg: imgs.filter((i) => (i.getAttribute("src") || "").includes("ytimg")).length,
    };
  })()`);

  // ---- 3. as duas faixas, seja onde for ----
  await ev(cdp, 'as duas faixas do print', `(() => {
    const alvos = [...document.querySelectorAll("[data-item-id]")].filter((el) => /fuma|orienta/i.test(el.innerText || ""));
    if (!alvos.length) return "nao estao no DOM";
    return alvos.map((el) => {
      const img = el.querySelector("img");
      const fb = el.querySelector(".art-fallback");
      return {
        nome: (el.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 22),
        CAPA: img ? (img.naturalWidth > 0 ? "capa ok" : "capa a falhar") : (fb ? "*** INICIAIS(" + (fb.textContent || "") + ") ***" : "?"),
        src: img ? (img.getAttribute("src") || "").slice(-40) : null,
      };
    });
  })()`);

  // ---- 4. o print ----
  const caixa = await ev(cdp, 'a caixa para o print', `(() => {
    const alvo = [...document.querySelectorAll("[data-item-id]")].find((el) => /fuma|orienta/i.test(el.innerText || ""));
    if (!alvo) return null;
    alvo.scrollIntoView({ block: "center" });
    // *a seccao e' o avo' com varios cartoes*
    let sec = alvo.parentElement;
    for (let i = 0; i < 4 && sec && sec.querySelectorAll("[data-item-id]").length < 3; i++) sec = sec.parentElement;
    const r = (sec || alvo).getBoundingClientRect();
    return { x: Math.max(0, Math.round(r.left)), y: Math.max(0, Math.round(r.top)), width: Math.min(1900, Math.round(r.width)), height: Math.min(520, Math.round(r.height)) };
  })()`);

  if (caixa && typeof caixa === 'object') {
    console.log('\n     print ..... ' + await (async () => {
      const s = await cdp.enviar('Page.captureScreenshot', {
        format: 'png',
        clip: { x: caixa.x, y: caixa.y, width: caixa.width, height: caixa.height, scale: 1 },
      });
      const p = `${SAIDA}/CAPAS-FINAL.png`;
      fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
      return p;
    })());
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
