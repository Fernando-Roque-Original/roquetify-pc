/**
 * language: JavaScript (ESM) — recarregar o WebView do Android e CONFIRMAR o CSS novo
 * file: sondas/recarregar-o-android.mjs
 *
 * ===========================================================================
 * O ERRO QUE ISTO CORRIGE
 * ===========================================================================
 * *Depois de mudar o `styles.css` eu **reiniciei o `server.mjs`** e corri a
 * varredura — *e os números vinham **iguais aos de antes**, como se a correcção
 * não existisse.*
 *
 * ***Porque o WebView do Android tem o CSS em memória, e eu não o recarreguei.***
 * *Medi o CSS antigo e concluí sobre o novo.*
 *
 * ---------------------------------------------------------------------------
 * O QUE ESTA SONDA FAZ, e a ordem importa
 * ---------------------------------------------------------------------------
 *   1. recarrega com `Page.reload { ignoreCache: true }`
 *   2. espera o documento novo
 *   3. ***confirma no CSSOM que as regras novas lá estão*** — *procurando o
 *      texto delas em `document.styleSheets`*
 *   4. e só se (3) passar é que diz «pronto»
 *
 * *Sem o passo (3), a sonda mente: *carregar não é o mesmo que ter carregado
 * o que se quer.*
 */

const MARCA = process.env.MARCA || '.track-row > *';
const CSS = 'http://127.0.0.1:4173/styles.css';

async function conectar() {
  const lista = await fetch('http://127.0.0.1:9222/json/list').then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')[0];
  if (!alvo) throw new Error('sem pagina no CDP do Android (porta 9222)');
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 60000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, expr) {
  const r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 60000 });
  if (r.exceptionDetails) throw new Error(String(r.exceptionDetails.exception?.description || 'EXC').slice(0, 200));
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar();
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');

  console.log('  recarregar (ignoreCache) ...');
  await cdp.enviar('Page.reload', { ignoreCache: true });
  await espera(15000);

  // *o passo que faz a diferenca: confirmar no CSSOM que a marca la esta*
  const achou = await ev(cdp, `(() => {
    const marca = ${JSON.stringify(MARCA)};
    let encontrou = false, regras = 0, erro = null;
    try {
      for (const folha of document.styleSheets) {
        let lista;
        try { lista = folha.cssRules; } catch (e) { continuar; }
        if (!lista) continue;
        for (const r of lista) {
          if (r.cssRules) { if ([...r.cssRules].some((x) => (x.selectorText || "").includes(marca))) encontrou = true; regras += r.cssRules.length; }
          else { regras++; if ((r.selectorText || "").includes(marca)) encontrou = true; }
        }
      }
    } catch (e) { erro = String(e).slice(0, 120); }
    return { marca, encontrou, regras, erro, rota: location.hash, css: ${JSON.stringify(CSS)} };
  })()`);
  console.log('  ' + JSON.stringify(achou));

  if (!achou?.encontrou) {
    console.log('\n  *** a marca NAO esta no CSSOM — o CSS servido nao e o novo ***');
    console.log('  *** (o servidor esta a servir ficheiro em cache? ve o `styles.css` servido) ***');
  } else {
    console.log(`\n  *** a marca «${MARCA}» esta no CSSOM — o CSS novo chegou ***`);
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
