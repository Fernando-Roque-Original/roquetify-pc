/**
 * language: JavaScript (ESM) — o campo `Forma` fica inactivo no `curva`?
 * file: sondas/a-forma-no-curva.mjs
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
  const saida = { casos: [] };
  const def = globalThis.definirOEqualizador;
  const ler = globalThis.lerOEqualizador;
  const forma = document.querySelector('#pref-eq-forma');
  const estilo = document.querySelector('#pref-eq-estilo');
  if (!forma || !estilo) return { erro: 'sem os selects' };

  // *abrir o painel de ajustes, se fizer falta*
  const painel = document.querySelector('#prefs') || document.querySelector('[id*="ajust"]');
  if (painel && painel.hidden) {
    const abrir = document.querySelector('#ajustar') || document.querySelector('[data-abre="prefs"]');
    if (abrir) { abrir.click(); await esperar(500); }
  }

  for (const e of ['normal', 'circular', 'curva']) {
    // *mudanca como o utilizador a faz: pelo select, com o change.*
    // *chamar o definidor directo salta o refletir, e a sonda media*
    // *um caminho que o app nao percorre.*
    estilo.value = e;
    estilo.dispatchEvent(new Event('change', { bubbles: true }));
    await esperar(320);
    const atual = ler ? ler().estilo : '?';
    saida.casos.push({
      estilo: e,
      aplicado: atual,
      formaInactiva: forma.disabled,
      estiloLido: forma.dataset.estiloLido || "-",
      inactivoLido: forma.dataset.inactivoLido || "-",
      formaMostrada: forma.value,
      formaNaPreferencia: ler ? ler().forma : '?',
      paiInactivo: !!(forma.closest('label') && forma.closest('label').classList.contains('pref-campo-inativo')),
      opacidade: forma.closest('label') ? getComputedStyle(forma.closest('label')).opacity : '-',
    });
  }
  return saida;
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 500));

  console.log('='.repeat(86));
  console.log(' O CAMPO `Forma` NOS TRES ESTILOS');
  console.log('='.repeat(86) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 30000,
  });
  const v = r.result.value;

  if (!v || v.erro || !v.casos) {
    console.log('  cru: ' + String(JSON.stringify(v)).slice(0, 300));
    if (r.exceptionDetails) {
      const d = r.exceptionDetails;
      console.log('  excepcao: ' + (d.exception && d.exception.description || d.text || '?').slice(0, 400));
    }
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  ' + 'estilo'.padEnd(11) + 'aplicado'.padEnd(11) + 'forma inactiva'.padStart(15)
    + 'mostra'.padStart(9) + 'na pref'.padStart(9) + 'opacidade'.padStart(11));
  console.log('  ' + '-'.repeat(68));
  for (const c of v.casos) {
    console.log('  ' + c.estilo.padEnd(11) + c.aplicado.padEnd(11)
      + (c.formaInactiva ? 'SIM' : 'nao').padStart(15)
      + '  lido=' + c.estiloLido + ' inflig=' + c.inactivoLido + '  ' + c.formaMostrada.padStart(9)
      + c.formaNaPreferencia.padStart(9)
      + String(c.opacidade).padStart(11));
  }

  const curva = v.casos.find((c) => c.estilo === 'curva');
  const normal = v.casos.find((c) => c.estilo === 'normal');
  console.log('\n' + '='.repeat(86));
  if (curva && curva.formaInactiva && curva.formaMostrada === 'onda') {
    console.log('  >>> NO `curva` A FORMA ESTA INACTIVA E MOSTRA `onda`.');
  } else {
    console.log('  >>> FALHOU: o `curva` ainda deixa escolher a forma.');
  }
  if (normal && !normal.formaInactiva) {
    console.log('  >>> NO `normal` A FORMA CONTINUA ACTIVA (tem `barras`).');
  } else {
    console.log('  >>> ATENCAO: o `normal` ficou sem a forma.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
