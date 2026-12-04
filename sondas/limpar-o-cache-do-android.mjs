/**
 * language: JavaScript (ESM) — limpar o cache do Android e CONFIRMAR o CSS novo
 * file: sondas/limpar-o-cache-do-android.mjs
 *
 * ===========================================================================
 * O QUE ACONTECEU, e porque este ficheiro existe
 * ===========================================================================
 * *Durante **seis rondas** as minhas correcções de CSS «não pegaram»:*
 * *os números do layout vinham **iguais aos de antes**, e eu concluí que a
 * regra estava errada.*
 *
 * ***O que estava errado era a medição.***
 *
 *     GET /styles.css (do PC) ......... ***tinha*** a marca `.track-row > *`
 *     o CSSOM do WebView .............. ***1121 regras · marca AUSENTE***
 *     o service worker ................ registado (e com `CacheStorage`)
 *
 * > ### ***«O `index.html` pede `styles.css?v=274`, e o `CacheStorage` guardou
 * > ### essa resposta. *O `Page.reload { ignoreCache: true }` limpa o cache
 * > ### HTTP, mas **não** limpa o cache do service worker.»***
 *
 * ---------------------------------------------------------------------------
 * A ORDEM, e cada passo tem de esperar o anterior
 * ---------------------------------------------------------------------------
 *   1. `caches.keys()` -> `caches.delete()` em todas
 *   2. `navigator.serviceWorker.getRegistrations()` -> `unregister()` em todas
 *   3. `Page.reload { ignoreCache: true }`
 *   4. esperar o documento novo
 *   5. ***confirmar no CSSOM que a marca lá está*** — *sem (5) a sonda mente*
 */

const MARCA = process.env.MARCA || '.track-row > *';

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

async function ev(cdp, etiqueta, expr) {
  const r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 60000 });
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 140)}`); return null; }
  const v = r.result?.value;
  console.log(`  ${etiqueta.padEnd(22)} ${typeof v === 'object' ? JSON.stringify(v) : v}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const VERIFICAR = `(() => {
  const marca = ${JSON.stringify(MARCA)};
  let regras = 0, achou = false;
  for (const f of document.styleSheets) {
    let lista; try { lista = f.cssRules; } catch { continue; }
    if (!lista) continue;
    for (const x of lista) {
      regras++;
      if (x.cssRules) {
        for (const y of x.cssRules) { regras++; if ((y.selectorText || "").includes(marca)) achou = true; }
      } else if ((x.selectorText || "").includes(marca)) achou = true;
    }
  }
  return { marca, regras, achou };
})()`;

async function main() {
  const cdp = await conectar();
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');

  console.log('='.repeat(90));
  console.log(' LIMPAR O CACHE DO ANDROID');
  console.log('='.repeat(90) + '\n');

  console.log('  ── antes ──');
  await ev(cdp, 'a marca', VERIFICAR);

  console.log('\n  ── 1. apagar o CacheStorage ──');
  await ev(cdp, 'caches', `(async () => {
    const nomes = await caches.keys();
    for (const n of nomes) await caches.delete(n);
    return { apagados: nomes };
  })()`);

  console.log('\n  ── 2. desregistar o service worker ──');
  await ev(cdp, 'registos', `(async () => {
    const rs = await navigator.serviceWorker.getRegistrations();
    for (const r of rs) await r.unregister();
    return { desregistados: rs.length, ficam: (await navigator.serviceWorker.getRegistrations()).length };
  })()`);

  console.log('\n  ── 3. recarregar ──');
  await cdp.enviar('Page.reload', { ignoreCache: true });
  await espera(16000);

  console.log('  ── 4. e CONFIRMAR ──');
  const fim = await ev(cdp, 'a marca', VERIFICAR);

  console.log('');
  if (fim?.achou) {
    console.log(`  *** «${MARCA}» ESTA' no CSSOM — o CSS novo chegou ***`);
  } else {
    console.log(`  *** a marca continua FORA — o ficheiro servido e' outro ***`);
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
