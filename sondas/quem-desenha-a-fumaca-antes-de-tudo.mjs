/**
 * language: JavaScript (ESM) — o espiao ANTES do primeiro modulo (Page.addScriptToEvaluateOnNewDocument)
 * file: sondas/quem-desenha-a-fumaca-antes-de-tudo.mjs
 *
 * ===========================================================================
 * O ERRO DAS TRES SONDAS ANTERIORES
 * ===========================================================================
 * *Todas instalaram o espiao **depois** do desenho — *por isso `src escritos: 0`.*
 * *E todas mediram o **resultado** (o `localStorage`, o DOM por classe), *nunca a
 * **funcao** que o produziu.*
 *
 * A FERRAMENTA CERTA
 * ==================
 * *`Page.addScriptToEvaluateOnNewDocument` injecta o codigo **antes de qualquer
 * modulo do app correr** — *o unico sitio de onde se pode observar o desenho
 * inteiro.*
 *
 * O QUE O ESPIAO REGISTA
 * ======================
 *   1. cada `img.src` escrito — *com a **pilha** de quem o escreveu*
 *   2. cada `createElement("img")` e cada `.art-fallback` criado
 *   3. e, quando um `src` com `ytimg` é escrito, **em que funcao** foi
 *
 * ***Se a «fumaca» nunca receber `ytimg` no `src`, entao o `aplicarCapa` nao
 * correu para ela — *e a pilha diz quem correu em vez dele.***
 */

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
      eventos.push(String(m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 200));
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 45000);
  });
  return { ws, enviar, alvo, eventos };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(40)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(40)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 300)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(40)} ${t && t.length > 900 ? t.slice(0, 900) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * *O espiao, que corre **antes de tudo**.*
 *
 * *Regista cada `src` com a pilha — *e o `art-fallback` criado, com o texto
 * dele (as iniciais).* *O `__relatorio` no fim diz quem fez o que.*
 */
const ESPIAO = `
(() => {
  window.__srcLog = [];
  window.__fallbacks = [];
  // 1. cada src escrito
  const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
  Object.defineProperty(HTMLImageElement.prototype, "src", {
    configurable: true,
    get() { return d.get.call(this); },
    set(v) {
      try {
        if (window.__srcLog.length < 400) {
          const pilha = String(new Error().stack || "").split("\\n").slice(1, 5)
            .map((s) => s.replace(/^\\s*at\\s*/, "").slice(0, 52));
          window.__srcLog.push({ url: String(v || ""), pilha: pilha, quando: Date.now() });
        }
      } catch (e) {}
      return d.set.call(this, v);
    },
  });
  // 2. cada art-fallback criado (as iniciais)
  const criarEl = Document.prototype.createElement;
  Document.prototype.createElement = function (tag, opts) {
    const el = criarEl.call(this, tag, opts);
    if (String(tag).toLowerCase() === "span") {
      // *marcamos depois, quando a classe for posta*
      try {
        const obs = new MutationObserver(() => {
          if (el.className === "art-fallback" && !el.__registado) {
            el.__registado = true;
            window.__fallbacks.push({
              iniciais: String(el.textContent || "").slice(0, 6),
              pilha: String(new Error().stack || "").split("\\n").slice(1, 4).map((s) => s.replace(/^\\s*at\\s*/, "").slice(0, 52)),
            });
            obs.disconnect();
          }
        });
        obs.observe(el, { attributes: true });
      } catch (e) {}
    }
    return el;
  };
  window.__espiãoArmado = true;
})();
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' QUEM DESENHA A «FUMACA» — o espiao ANTES de tudo');
  console.log('='.repeat(98) + '\n');

  // ---- 1. injectar ANTES de qualquer modulo ----
  const inj = await ev(cdp, '1. injectar o espiao antes de tudo', `(() => { ${ESPIAO}; return "armado"; })()`);
  void inj;

  const id = await cdp.enviar('Page.addScriptToEvaluateOnNewDocument', { source: ESPIAO }).then((r) => r.identifier).catch(() => null);
  console.log(`  o script registado para os proximos documentos: ${id ? 'sim' : 'NAO'}`);

  // ---- 2. recarregar ----
  await ev(cdp, '2. recarregar', 'location.reload(); "ok"');
  await espera(6000);

  // ---- 3. o que o espiao viu ----
  await ev(cdp, '3. os src com ytimg', `(() => {
    const l = window.__srcLog || [];
    const yt = l.filter((x) => x.url.includes("ytimg"));
    return {
      totalEscritos: l.length,
      comYtimg: yt.length,
      osDaFumaca: yt.filter((x) => /6uoV84tbZPs|6I0GXY_zAJw/.test(x.url)).map((x) => ({ url: x.url.slice(-42), pilha: x.pilha })),
      primeiros: l.slice(0, 4).map((x) => ({ url: x.url.slice(-34), quem: x.pilha[1] || x.pilha[0] })),
    };
  })()`);

  await ev(cdp, '4. os art-fallback criados', `(() => {
    const f = window.__fallbacks || [];
    return {
      total: f.length,
      osDaFumaca: f.filter((x) => /^(F\\(|MO)$/.test(x.iniciais)).map((x) => ({ iniciais: x.iniciais, pilha: x.pilha })),
      todos: f.slice(0, 8).map((x) => x.iniciais),
    };
  })()`);

  // ---- 5. e o estado final do cartao ----
  await ev(cdp, '5. o cartao da fumaca, agora', `(() => {
    const el = [...document.querySelectorAll("[data-item-id]")].find((x) => /fuma/i.test(x.innerText || ""));
    if (!el) return "nao esta no DOM";
    const img = el.querySelector("img");
    const fb = el.querySelector(".art-fallback");
    return {
      nome: (el.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 20),
      id: el.dataset.itemId,
      temImg: Boolean(img),
      src: img ? (img.getAttribute("src") || "").slice(-40) : null,
      naturalW: img ? img.naturalWidth : null,
      temFb: Boolean(fb),
      textoFb: fb ? (fb.textContent || "") : null,
    };
  })()`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
