/**
 * language: JavaScript (ESM) — o app.js que corre e' o NOVO?
 * file: sondas/o-app-js-que-corre.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * *A cura do `artworkFor` foi escrita e o `node --check` passa — *mas a Home
 * continua a mostrar as iniciais.*
 *
 * *Antes de procurar defeito no desenho, tenho de saber **se o codigo que corre
 * e' o que eu escrevi**.* *Duas causas possiveis:*
 *
 *   1. o **service worker** serve o `app.js` do cache antigo
 *   2. o `artworkFor` **nao e'** a funcao que desenha estes cartoes
 *
 * *Esta sonda responde a' (1) sem duvida: le^ o **texto servido** e compara com
 * o ficheiro em disco — e diz se o `arteParaItem` la' esta'.*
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
    console.log(`  ${etiqueta.padEnd(40)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(40)} ${t && t.length > 300 ? t.slice(0, 300) + '…' : t}`);
  return v;
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 900));

  console.log('='.repeat(98));
  console.log(' O app.js QUE CORRE E O NOVO?');
  console.log('='.repeat(98) + '\n');

  // *1. o servico que a pagina carregou*
  await ev(cdp, '1. o service worker', `(async () => {
    if (!navigator.serviceWorker) return "sem service worker";
    const regs = await navigator.serviceWorker.getRegistrations();
    return { registos: regs.length, controlado: Boolean(navigator.serviceWorker.controller) };
  })()`);

  // *2. o texto SERVIDO — e o que o modulo exporta*
  await ev(cdp, '2. o texto servido de app.js', `(async () => {
    const t = await fetch("./src/app.js").then((r) => r.text());
    return {
      bytes: t.length,
      temArteParaItem: t.includes("function arteParaItem"),
      temVideoId: t.includes("i.ytimg.com/vi/"),
      temEncadeado: t.includes("arteParaItem(item)"),
    };
  })()`);

  // *3. e o que esta' no DOM agora: as duas faixas*
  await ev(cdp, '3. ir para a Home', 'location.hash = "#/home"; "ok"');
  await new Promise((ok) => setTimeout(ok, 3200));
  await ev(cdp, '4. os dois cartoes, agora', `(() => {
    const alvos = [...document.querySelectorAll("[data-item-id]")].filter((el) => /fuma|orienta/i.test(el.innerText || ""));
    return alvos.map((el) => {
      const img = el.querySelector("img");
      const fb = el.querySelector(".art-fallback");
      const capa = el.querySelector(".cover, [class*=cover], [class*=art]");
      return {
        nome: (el.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 24),
        id: el.dataset.itemId,
        temImg: Boolean(img),
        imgSrc: img ? (img.getAttribute("src") || "").slice(-42) : null,
        naturalW: img ? img.naturalWidth : null,
        temFallback: Boolean(fb),
        classeDaCapa: capa ? (capa.className || "").toString().slice(0, 30) : null,
      };
    });
  })()`);

  // *5. o `artworkFor` e' alcancavel? testa-lo a mao com a faixa real*
  await ev(cdp, '5. e o `artworkFor`? (o que desenha o cartao)', `(() => {
    // *os cartoes usam `.cover`? ou outra classe?*
    const cartao = [...document.querySelectorAll("[data-item-id]")].find((el) => /fuma|orienta/i.test(el.innerText || ""));
    if (!cartao) return "sem cartao";
    const filhos = [...cartao.querySelectorAll("*")].slice(0, 6).map((e) => e.tagName + "." + (e.className || "").toString().split(" ")[0]);
    return { estrutura: filhos };
  })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
