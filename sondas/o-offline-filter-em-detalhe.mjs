/**
 * language: JavaScript (ESM) — o `#offline-filter` em detalhe
 * file: sondas/o-offline-filter-em-detalhe.mjs
 *
 * *A sonda `todos-os-botoes-ligados-2.mjs` diz que ele esta LIGADO e com
 * `rgb(0,0,0)` de cor **e** de fundo — *contraste `1,00`.*
 *
 * ***Mas o CSS diz `#offline-filter[aria-pressed="true"] { color: var(--text);
 * background: var(--brand); }`, e no tema `dark` o `--brand` e' verde.***
 *
 * *Logo ou a regra nao se aplica, ou o atributo nao esta' `true` no momento
 * da leitura.* *Esta sonda diz qual e'.*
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
  });
  return { ws, enviar, alvo };
}

const FUNCAO = `
async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const b = document.querySelector('#offline-filter');
  if (!b) return { erro: 'sem #offline-filter' };

  const ler = (marca) => {
    const cs = getComputedStyle(b);
    return {
      quando: marca,
      atributo: b.getAttribute('aria-pressed'),
      classe: b.className,
      cor: cs.color,
      fundo: cs.backgroundColor,
      visivel: b.offsetWidth + 'x' + b.offsetHeight,
      texto: (b.textContent || '').trim().slice(0, 24),
    };
  };

  const antes = ler('antes do clique');
  b.click();
  await esperar(400);
  const depois = ler('depois do clique');
  // *devolver*
  b.click();
  await esperar(300);
  const reposto = ler('reposto');

  // *e as variaveis do tema*
  const raiz = getComputedStyle(document.documentElement);
  return {
    antes, depois, reposto,
    tema: document.documentElement.getAttribute('data-theme') || 'dark',
    vars: {
      text: raiz.getPropertyValue('--text').trim(),
      brand: raiz.getPropertyValue('--brand').trim(),
    },
    // *quantas folhas de estilo existem e se alguma tem a regra*
    folhas: [...document.styleSheets].length,
  };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');

  console.log('='.repeat(80));
  console.log(' O `#offline-filter` EM DETALHE');
  console.log('='.repeat(80) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 30000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('  [erro] ' + String(JSON.stringify(v)).slice(0, 300));
    if (r.exceptionDetails) console.log('  excepcao: '
      + String(r.exceptionDetails.exception && r.exceptionDetails.exception.description).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  o tema ....... ' + v.tema);
  console.log('  `--text` ..... ' + v.vars.text);
  console.log('  `--brand` .... ' + v.vars.brand);
  console.log('  as folhas .... ' + v.folhas + '\n');

  for (const e of [v.antes, v.depois, v.reposto]) {
    console.log('  ' + e.quando);
    console.log('    aria-pressed ..... ' + e.atributo);
    console.log('    classe ........... ' + e.classe);
    console.log('    cor .............. ' + e.cor);
    console.log('    fundo ............ ' + e.fundo);
    console.log('    tamanho .......... ' + e.visivel);
    console.log('    texto ............ «' + e.texto + '»');
    console.log('');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
