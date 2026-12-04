/**
 * language: JavaScript (ESM) — QUEM desenha o cartao da «fumaca», e com que item
 * file: sondas/quem-desenha-o-cartao-da-fumaca.mjs
 *
 * ===========================================================================
 * TRES MEDICOES ERRADAS, e a licao
 * ===========================================================================
 * *Medi o `localStorage` (o dado estava certo), medi o DOM por classe (acertei
 * nos outros cartoes) e contei cartoes por seccao (subi ate ao body e contei 50
 * para uma seccao de 8).* ***Nenhuma delas mediu a FUNCAO.***
 *
 * *E o print continua a mostrar «F(» e «MO».*
 *
 * O QUE ESTA SONDA FAZ, e e' diferente
 * ====================================
 * *Nao olha para o resultado — **observa a funcao**:*
 *
 *   1. poe um espião em `HTMLImageElement.prototype.src` *(setter)* para registar
 *      CADA `src` escrito, com a pilha de quem o escreveu
 *   2. poe um espião no `Document.prototype.createElement` para contar quantos
 *      `img` e quantos `.art-fallback` sao criados
 *   3. abre a Home e filtra o que diz respeito a' «fumaca»/«orienta»
 *
 * ***O `src` do `<img>` e' o dado final.*** *Se ele nunca receber
 * `i.ytimg.com`, entao o `aplicarCapa` **nao correu** para aquele cartao — *e a
 * pilha diz quem correu em vez dele.*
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
    console.log(`  ${etiqueta.padEnd(40)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 300)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(40)} ${t && t.length > 700 ? t.slice(0, 700) + '…' : t}`);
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
  console.log(' QUEM DESENHA O CARTAO DA «FUMACA»');
  console.log('='.repeat(98) + '\n');

  // ---- 1. recarregar para apanhar o desenho desde o inicio ----
  await ev(cdp, 'recarregar (para desenhar do zero)', 'location.hash = "#/home"; location.reload(); "ok"');
  await espera(1000);

  // ---- 2. o espiao tem de ser posto ANTES do desenho terminar ----
  // *recarreguei — agora o CDP reconecta ao mesmo target e ponho o espiao ja'*
  await ev(cdp, 'instalar o espiao do src', `(() => {
    if (window.__espiaoSrc) return "ja'";
    window.__srcEscritos = [];
    window.__espiaoSrc = true;
    const desc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
    Object.defineProperty(HTMLImageElement.prototype, "src", {
      configurable: true,
      get() { return desc.get.call(this); },
      set(v) {
        try {
          const pilha = String(new Error().stack || "").split("\\n").slice(1, 4).map((s) => s.trim().slice(0, 40));
          window.__srcEscritos.push({ url: String(v || "").slice(-46), pilha: pilha });
        } catch (e) {}
        return desc.set.call(this, v);
      },
    });
    return "posto";
  })()`);

  await espera(2500);

  // ---- 3. o que foi escrito ----
  await ev(cdp, 'os src escritos (amostra)', `(() => {
    const l = window.__srcEscritos || [];
    return {
      total: l.length,
      comYtimg: l.filter((x) => x.url.includes("ytimg")).length,
      dasDuas: l.filter((x) => /6uoV84tbZPs|6I0GXY_zAJw/.test(x.url)).map((x) => ({ url: x.url, pilha: x.pilha })),
      amostra: l.slice(0, 5).map((x) => x.url),
    };
  })()`);

  // ---- 4. e agora: os cartoes visiveis da seccao, medidos pelo PAI CERTO ----
  await ev(cdp, 'rolar ate «Suas musicas mais ouvidas»', `(() => {
    const h = [...document.querySelectorAll("h1, h2, h3")].find((x) => /suas m[uú]sicas mais ouvidas/i.test(x.textContent || ""));
    h?.scrollIntoView({ block: "start" });
    return h ? "ok" : "nao achei";
  })()`);
  await espera(2000);

  const cartoes = await ev(cdp, 'os cartoes VISIVEIS (filtro por posicao)', `(() => {
    // *so' os que estao no ecra* — *o que o operador ve*
    const todos = [...document.querySelectorAll("[data-item-id]")];
    const visiveis = todos.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.top > -50 && r.top < window.innerHeight && r.width > 60;
    });
    return {
      noEcra: visiveis.length,
      cartoes: visiveis.slice(0, 12).map((el) => {
        const img = el.querySelector("img");
        const fb = el.querySelector(".art-fallback");
        const nome = (el.querySelector("strong") || {}).textContent || "";
        return {
          nome: nome.trim().slice(0, 20),
          CAPA: img ? (img.naturalWidth > 0 ? "capa" : "capa falhou") : (fb ? "*** INICIAIS(" + (fb.textContent || "") + ") ***" : "?"),
          src: img ? (img.getAttribute("src") || "").slice(-38) : null,
        };
      }),
    };
  })()`);
  void cartoes;

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
