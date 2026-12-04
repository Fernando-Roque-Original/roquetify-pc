/**
 * language: JavaScript (ESM) — TODOS os botoes LIGADOS, no tema do operador
 * file: sondas/todos-os-botoes-ligados.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA, DEPOIS DAS OUTRAS DUAS
 * ===========================================================================
 * *`os-botoes-ligados-tem-cor.mjs` mediu `5` da vitrine e `10` do player — *mas
 * so' os que a sonda **ligou** (o `lyrics` e o `disco`).*
 *
 * *`os-botoes-nos-doze-temas.mjs` mediu os **oito temas** — *mas so' esses dois.*
 *
 * ***Falta a prova completa: TODOS os botoes que tem `aria-pressed`, LIGADOS,
 * no tema do operador.***
 *
 * ===========================================================================
 * E A REPOSICAO
 * ===========================================================================
 * *Uma sonda que liga botoes tem de os **devolver ao estado de partida**.*
 * *Foi o erro da sonda dos temas (deixou o app no `retroblur`).* *Aqui o estado
 * de cada `aria-pressed` e' guardado antes e reposto no fim.*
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
  const lum = (c) => {
    const m = c.match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    const p = m[1].split(',').map((x) => parseFloat(x));
    const f = p.slice(0, 3).map((x) => {
      const s = x / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
  };
  const contraste = (a, b) => {
    const la = lum(a), lb = lum(b);
    if (la === null || lb === null) return null;
    const alto = Math.max(la, lb), baixo = Math.min(la, lb);
    return +((alto + 0.05) / (baixo + 0.05)).toFixed(2);
  };

  // *os botoes que TEM o atributo*
  // *ABRIR primeiro a vitrine e o painel de ferramentas — *os botoes de dentro
  // deles tem offsetWidth zero enquanto estao fechados, e a sonda antiga
  // filtrava-os fora.*
  for (const tid of ['vitrine-toggle', 'tools-toggle']) {
    const t = document.querySelector('#' + tid);
    if (t && t.getAttribute('aria-pressed') !== 'true') {
      try { t.click(); } catch (e) { /* ignora */ }
      await esperar(500);
    }
  }
  await esperar(400);

  // *E ja' NAO se filtra por tamanho — *o filtro escondia botoes.*
  // *E o FILTRO por tamanho VOLTA — *mas depois de abrir os paineis.*
  // *Sem ele medem-se botoes escondidos, cujo color cai para o inicial
  // (
gb(0,0,0)) — *e deram um falso positivo no #offline-filter.*
  const alvos = [...document.querySelectorAll('button[aria-pressed]')]
    .filter((b) => b.offsetWidth > 0 && b.offsetHeight > 0);

  // *guardar o estado de partida*
  const partida = alvos.map((b) => b.getAttribute('aria-pressed'));

  // *ligar TODOS*
  for (const b of alvos) {
    if (b.getAttribute('aria-pressed') !== 'true') {
      try { b.click(); } catch (e) { /* ignora */ }
      await esperar(90);
    }
  }
  await esperar(500);

  const medir = (b) => {
    const cs = getComputedStyle(b);
    let fundo = cs.backgroundColor;
    let pai = b.parentElement, g = 0;
    while (g++ < 8 && pai) {
      const cp = getComputedStyle(pai).backgroundColor;
      if (cp && cp !== 'rgba(0, 0, 0, 0)' && cp !== 'transparent') { fundo = cp; break; }
      pai = pai.parentElement;
    }
    return { cor: cs.color, fundo, contraste: contraste(cs.color, fundo) };
  };

  const resultado = alvos.map((b) => ({
    id: b.id || '(' + (b.getAttribute('aria-label') || 'sem id').slice(0, 16) + ')',
    ligado: b.getAttribute('aria-pressed') === 'true',
    ...medir(b),
  }));

  // *DEVOLVER o estado de partida*
  let repostos = 0;
  for (let i = 0; i < alvos.length; i++) {
    const b = alvos[i];
    const atual = b.getAttribute('aria-pressed');
    if (atual !== partida[i]) {
      try { b.click(); repostos++; } catch (e) { /* ignora */ }
      await esperar(60);
    }
  }

  return {
    tema: document.documentElement.getAttribute('data-theme') || 'dark',
    resultado,
    repostos,
  };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 500));

  console.log('='.repeat(88));
  console.log(' TODOS OS BOTOES LIGADOS');
  console.log('='.repeat(88) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v || !v.resultado) {
    console.log('  cru: ' + String(JSON.stringify(v)).slice(0, 300));
    if (r.exceptionDetails) console.log('  excepcao: '
      + String(r.exceptionDetails.exception && r.exceptionDetails.exception.description).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  o tema .... ' + v.tema + '\n');
  console.log('  ' + 'botao'.padEnd(22) + 'ligado'.padStart(7) + '  ' + 'cor'.padEnd(22) + 'fundo'.padEnd(23) + 'contraste');
  console.log('  ' + '-'.repeat(84));

  let maus = 0;
  for (const b of v.resultado) {
    const ruim = b.ligado && b.contraste !== null && b.contraste < 1.5;
    if (ruim) maus++;
    console.log('  ' + b.id.padEnd(22) + (b.ligado ? 'sim' : '-').padStart(7)
      + '  ' + b.cor.padEnd(22) + b.fundo.padEnd(23)
      + (b.contraste === null ? '?' : b.contraste)
      + (ruim ? '   <== INVISIVEL' : ''));
  }

  console.log('\n' + '='.repeat(88));
  console.log('  os botoes medidos ........ ' + v.resultado.length);
  console.log('  com o icone invisivel .... ' + maus);
  console.log('  repostos ao estado inicial ' + v.repostos);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
