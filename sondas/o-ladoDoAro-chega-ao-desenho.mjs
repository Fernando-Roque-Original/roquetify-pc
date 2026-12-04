#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda do VALOR que chega ao desenho
 * file: sondas/o-ladoDoAro-chega-ao-desenho.mjs
 *
 * ===========================================================================
 * O QUE JA' SE SABE
 * ===========================================================================
 *     o `desenhar` JA' aceita `ladoDoAro` ......... `o_desenho_...py` (ronda 33)
 *     o `app.js` JA' o mede no `medidasDoDisco` ... `o_aro_entra_...py` (ronda 34)
 *     o `runtime` JA' o passa ao `desenhar` ....... `o_aro_viaja_...py` (ronda 34)
 *
 * ***E o print foi de 2 riscas para 4.*** *Melhorou, e continua errado.*
 *
 *     tinta DENTRO do disco .. `32.869 px`  *(era `45.792`)*
 *     tinta FORA do disco .... `     0 px`
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * ***O `ladoDoAro` chega ao `desenhar` com o valor certo (`389`)?***
 *
 * *Tres sitios onde ele pode partir-se:*
 *
 *   (a) o `.vitrine-capa-aro` mede `0` na hora em que o `medidasDoDisco` corre
 *   (b) o `tela()` nao devolve o campo — *o `medidasDoDisco` devolve-o, mas
 *       alguem pelo caminho reconstroi o objecto*
 *   (c) o runtime le `alvo.ladoDoAro` mas o alvo nao tem o campo
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * *Espia o `desenhar` **interceptando o modulo** — e le' o valor que recebe.*
 *
 * *E mede, em paralelo, o `.vitrine-capa-aro` directo do DOM.* **Se os dois
 * nao coincidirem, sabe-se em que elo se perdeu.**
 */
const FUNCAO = `
async (parametros) => {
  const r = { passos: [] };
  const dizer = (m) => r.passos.push(m);

  // =====================================================================
  // (1) o DOM — o que o .vitrine-capa-aro mede AGORA
  // =====================================================================
  const disco = document.querySelector('.vitrine-disco');
  const aro = document.querySelector('.vitrine-capa-aro');
  const canvas = document.querySelector('#vitrine-visualizador');
  dizer('canvas ......... ' + (canvas ? Math.round(canvas.getBoundingClientRect().width) + ' px' : 'AUSENTE'));
  dizer('.vitrine-disco  ' + (disco ? Math.round(disco.getBoundingClientRect().width) + ' px' : 'AUSENTE'));
  dizer('.vitrine-capa-aro ' + (aro ? Math.round(aro.getBoundingClientRect().width) + ' px' : '** AUSENTE **'));
  if (aro) {
    const cs = getComputedStyle(aro);
    dizer('   (o aro: display=' + cs.display + ' width=' + cs.width + ')');
  }

  // =====================================================================
  // (2) o modulo — interceptar o desenhar
  // =====================================================================
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const original = mod.desenhar;
  let capturado = null;
  // *Nao se pode reescrever um export — mas pode-se espiar o canvas.*
  // *Em vez disso: chamar o desenhar a' mao com o mesmo alvo que o app usa.*
  const g = mod.geometriaDoAnel(475, 475, 48);
  dizer('');
  dizer('geometriaDoAnel(475, 475, 48):');
  dizer('   r0 ...... ' + g.r0.toFixed(1) + '   curso ... ' + g.curso.toFixed(1));
  dizer('   o tecto  ' + (g.r0 + g.curso).toFixed(1) + ' px');

  // =====================================================================
  // (3) o clip — que raio tem, de facto
  // =====================================================================
  // *Desenhar num canvas novo com o clip do desenhar, e ver onde a
  // tinta aparece — com e sem ladoDoAro.*
  const provar = (ladoDoAro) => {
    const c = document.createElement('canvas');
    c.width = 475; c.height = 475;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const alturas = Array.from({ length: 48 }, () => 0.5);
    const opcoes = {
      alturas, largura: 475, altura: 475,
      forma: 'barras', estilo: 'circular', fase: 0, cor: '#ff00ff',
      tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
    };
    if (ladoDoAro !== null) opcoes.ladoDoAro = ladoDoAro;
    try { original(ctx, opcoes); } catch (e) { return { erro: String(e && e.message) }; }

    const img = ctx.getImageData(0, 0, 475, 475);
    const px = img.data;
    const cx = 237.5, cy = 237.5;
    let dentro = 0, fora = 0;
    for (let y = 0; y < 475; y++) {
      for (let x = 0; x < 475; x++) {
        if (px[(y * 475 + x) * 4 + 3] <= 32) continue;
        if (Math.hypot(x - cx, y - cy) < 234) dentro++; else fora++;
      }
    }
    c.remove();
    return { dentro, fora };
  };

  dizer('');
  dizer('sem ladoDoAro ....... ' + JSON.stringify(provar(null)));
  dizer('com ladoDoAro = 389 . ' + JSON.stringify(provar(389)));
  dizer('com ladoDoAro = 300 . ' + JSON.stringify(provar(300)));

  return r;
}
`;

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then(r => r.json());
  const pag = lista.filter(t => t.type === 'page');
  const alvo = pag.find(p => (p.url || '').includes('41730')) || pag[0];
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });
  let seq = 0; const pend = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      const { ok, erro } = pend.get(m.id); pend.delete(m.id);
      if (m.error) erro(new Error(JSON.stringify(m.error))); else ok(m.result);
    }
  };
  const enviar = (method, params) => new Promise((ok, erro) => {
    const id = ++seq; pend.set(id, { ok, erro });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
  return { ws, enviar };
}

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(80));
  console.log(' O `ladoDoAro` CHEGA AO DESENHO? — o DOM, e o que o clip faz');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})({})`, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v) { console.log('  sem resultado'); return; }
  if (v.erro) { console.log('  [erro] ' + v.erro); return; }

  console.log();
  for (const p of v.passos) console.log('  ' + p);

  console.log('\n' + '='.repeat(80));
  console.log(' LEITURA');
  console.log('='.repeat(80));
  console.log('\n  O que o `ladoDoAro` faz ao desenho (tinta dentro / fora do disco de `234`):');
  console.log('    *o mesmo sinal nos tres, so\' o `ladoDoAro` muda.*');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
