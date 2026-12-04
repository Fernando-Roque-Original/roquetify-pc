/**
 * language: JavaScript (ESM) — o DISCO da uma batida?
 * file: sondas/o-disco-da-uma-batida.mjs
 *
 * ===========================================================================
 * O PEDIDO DO OPERADOR
 * ===========================================================================
 * > ### ***"ta ficando bom so falta o efeito do bass ne no disco quando tem
 * > ### batida na musica o disco da uma batida"***
 *
 * ===========================================================================
 * O QUE ESTA SONDA LÊ — a variavel CSS `--pulso`, ao longo do tempo
 * ===========================================================================
 * *O disco e' uma `<img>` por cima do canvas, e o pulso e' um `transform` no
 * CSS (`transform: scale(var(--pulso, 1))`).*
 *
 *     *o `--pulso` vai de `1` a `1,10` — *`10 %`*
 *     *o disco real tem `263 px` — *logo `0` a `26 px` de crescimento*
 *
 * ***E o valor e' lido DEZ VEZES POR SEGUNDO durante `2,4 s`.***
 *
 *     *se oscilar entre `1,0` e `1,1`, o disco bate*
 *     *se ficar em `1,01`, o efeito e' invisivel (o que era: `0,87 %`)*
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
  const r = { passos: [] };
  const dizer = (m) => r.passos.push(m);
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  if (audio && audio.paused) {
    audio.loop = true; audio.muted = false; audio.volume = 0.1;
    try { await audio.play(); } catch (e) { /* ignora */ }
  }
  await esperar(800);

  // *o disco: o --pulso vive no elemento do aro*
  const aro = document.querySelector('.vitrine-capa-aro')
    || document.querySelector('[class*="vitrine-capa"]')
    || document.querySelector('#vitrine-visualizador');
  if (!aro) { r.erro = 'sem disco'; return r; }

  dizer('o elemento ..... ' + (aro.className || aro.id));
  const before = getComputedStyle(aro);
  dizer('o transform ..... ' + (before.transform || 'nenhum'));
  dizer('o --pulso .... ' + (getComputedStyle(aro).getPropertyValue('--pulso') || '(vazio)'));
  dizer('o audio ......... ' + (audio ? (audio.paused ? 'PARADO' : 'a tocar') : 'ausente'));

  const valores = [];
  for (let k = 0; k < 24; k++) {
    const v = aro.style.getPropertyValue('--pulso')
      || getComputedStyle(aro).getPropertyValue('--pulso') || '1';
    valores.push(+num(v));
    await esperar(100);
  }

  dizer('');
  dizer('os --pulso em 2,4 s ... ' + valores.map((x) => x.toFixed(3)).join('  '));
  dizer('  o minimo ....... ' + Math.min(...valores).toFixed(3));
  dizer('  o maximo ....... ' + Math.max(...valores).toFixed(3));
  dizer('  a variacao ..... ' + ((Math.max(...valores) - Math.min(...valores)) * 100).toFixed(1) + ' %');

  r.min = Math.min(...valores);
  r.max = Math.max(...valores);
  return r;
}
`;

// *o `num` existe no app; se nao, usa-se o `parseFloat`*
async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(72));
  console.log(' O DISCO DA UMA BATIDA? — o `--pulso` ao longo de 2,4 s');
  console.log('='.repeat(72));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 500));

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO.replace('(num(v))', '(parseFloat(v) || 1)')})()`,
    awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log();
  for (const p of v.passos) console.log('  ' + p);

  console.log('\n' + '='.repeat(72));
  console.log(' A LEITURA');
  console.log('='.repeat(72));
  const mm = (v.max - v.min) * 100;
  const px = (v.max - v.min) * 263;
  console.log('\n  a variacao do pulso .... ' + mm.toFixed(1) + ' %');
  console.log('  em pixeis do disco ..... ' + px.toFixed(0) + ' px  (o disco tem 263)');

  if (mm > 3) {
    console.log('\n  >>> O DISCO DA UMA BATIDA: *o pulso variou ' + mm.toFixed(1)
      + ' % — ' + px.toFixed(0) + ' px.*');
  } else {
    console.log('\n  >>> O PULSO E QUASE NULO (' + mm.toFixed(1) + ' %): *o efeito nao se ve.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
