/**
 * language: JavaScript (ESM) — porque e' que a capa da faixa actual esta vazia
 * file: sondas/porque-a-capa-esta-vazia.mjs
 *
 * ===========================================================================
 * O PRINT DO OPERADOR
 * ===========================================================================
 * *O disco mostra o **placeholder** (as barrinhas brancas do Spotify) — *nao a
 * arte da faixa «Eu», do Djonga.*
 *
 * ***E ele diz: «isso pode acontecer com algumas outras, e nao queremos isso».***
 *
 * ===========================================================================
 * O QUE ESTA SONDA LE
 * ===========================================================================
 *   1. o `<img>` da capa: o `src`, o `currentSrc`, o `naturalWidth` e o `complete`
 *   2. o estado: a faixa actual, a fonte, e se ha' URL de capa no modelo
 *   3. os erros de rede: se o `src` respondeu `404`/`403`
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const pag = lista.filter((t) => t.type === 'page');
  const alvo = pag.find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173')) || pag[0];
  if (!alvo) throw new Error('sem pagina');
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });
  let seq = 0;
  const pend = new Map();
  const eventos = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      const p = pend.get(m.id);
      pend.delete(m.id);
      if (m.error) p.erro(new Error(JSON.stringify(m.error))); else p.ok(m.result);
    } else if (m.method === 'Network.responseReceived') {
      const u = m.params.response.url || '';
      if (/cover|art|image|i\.scdn|mzstatic|ytimg/i.test(u) && eventos.length < 40) {
        eventos.push(m.params.response.status + '  ' + u.slice(0, 110));
      }
    } else if (m.method === 'Network.loadingFailed') {
      if (eventos.length < 40) eventos.push('FALHOU  ' + (m.params.errorText || '') + '  ' + (m.params.requestId || ''));
    }
  };
  const enviar = (method, params) => new Promise((ok, erro) => {
    const id = ++seq;
    pend.set(id, { ok, erro });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
  return { ws, enviar, alvo, eventos };
}

const FUNCAO = `
() => {
  const saida = {};
  // *todos os <img> da vitrine*
  saida.imagens = [...document.querySelectorAll('#vitrine img, .vitrine-capa img, .vitrine img')].map((i) => ({
    classe: (i.className || '').toString().slice(0, 30),
    src: (i.getAttribute('src') || '').slice(0, 100),
    current: (i.currentSrc || '').slice(0, 100),
    natural: i.naturalWidth + 'x' + i.naturalHeight,
    complete: i.complete,
    visivel: i.offsetWidth + 'x' + i.offsetHeight,
  }));

  // *o que o app diz da faixa*
  const no = globalThis.Roquetify && globalThis.Roquetify.__noDoVisualizador;
  const estados = globalThis.Roquetify || {};
  saida.chavesDoRoquetify = Object.keys(estados).slice(0, 20);

  // *a capa no modelo, se houver*
  const ler = (n) => (typeof globalThis[n] === 'function' ? null : null);
  saida.titulo = (document.querySelector('.vitrine-titulo') || {}).textContent || '';
  saida.artista = (document.querySelector('.vitrine-artista') || {}).textContent || '';

  return saida;
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Network.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(78));
  console.log(' PORQUE E QUE A CAPA ESTA VAZIA');
  console.log('='.repeat(78) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 30000,
  });
  const v = r.result.value;

  if (!v) {
    console.log('  [erro] ' + String(JSON.stringify(r)).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  a faixa ....... «' + (v.titulo || '?').trim() + '» — ' + (v.artista || '?').trim());
  console.log('');
  console.log('  os <img> da vitrine:');
  if (!v.imagens || !v.imagens.length) console.log('    (nenhum)');
  else {
    for (const i of v.imagens) {
      console.log('    .' + (i.classe || '(sem classe)'));
      console.log('      src ........ ' + (i.src || '(vazio)'));
      console.log('      current .... ' + (i.current || '(vazio)'));
      console.log('      natural .... ' + i.natural + '   complete=' + i.complete + '   visivel=' + i.visivel);
    }
  }
  console.log('');
  console.log('  as chaves de `globalThis.Roquetify` .... ' + JSON.stringify(v.chavesDoRoquetify));

  // *e as respostas de rede da capa que passarem em 2 s*
  await new Promise((ok) => setTimeout(ok, 2000));
  console.log('\n  as respostas de rede (capa/imagem):');
  if (!cdp.eventos.length) console.log('    (nenhuma)');
  else for (const e of cdp.eventos) console.log('    ' + e);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
