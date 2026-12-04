/**
 * language: JavaScript (ESM) — a CAPA QUADRADA desliga o laco?
 * file: sondas/a-capa-desliga-o-laco.mjs
 *
 * ===========================================================================
 * O QUE A VERIFICACAO DISSE, e porque nao chega
 * ===========================================================================
 *     `data-disco ....... capa`
 *     `a tinta .......... 22.228 px`     <- *a sonda diz «os efeitos continuam»*
 *
 * ***Mas `22.228 px` nao e' um quadro novo: e' a tinta do ULTIMO quadro, que
 * fica no canvas quando o laco para.***
 *
 * > ### ***«A tinta que fica quando o laco para nao e' "os efeitos continuam":
 * > ### e' a imagem do ultimo quadro.»***
 *
 * ===========================================================================
 * A PROVA CERTA — a MARCA
 * ===========================================================================
 *   1. com o disco `redondo`, espera o laco desenhar
 *   2. poe uma marca VERDE no canto do canvas
 *   3. muda para `capa`
 *   4. espera `1,5 s` e conta os pixeis verdes
 *
 *     **a marca SOBREVIVEU** ... *o laco parou*   ✅ a regra funciona
 *     **a marca DESAPARECEU** ... *o laco redesenhou*  ❌ os efeitos continuam
 *
 * *E depois, de volta ao `redondo`, a marca tem de desaparecer — *o laco volta.*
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

const EXPR = `(async () => {
  const r = { passos: [] };
  const dizer = (m) => r.passos.push(m);
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

  const c = document.querySelector('#vitrine-visualizador');
  if (!c) { r.erro = 'sem canvas'; return r; }
  const ctx = c.getContext('2d', { willReadFrequently: true });

  const contarVerde = () => {
    const img = ctx.getImageData(0, 0, 40, 40);
    let n = 0;
    for (let k = 0; k < img.data.length; k += 4) {
      if (img.data[k + 1] > 200 && img.data[k] < 80 && img.data[k + 2] < 80) n++;
    }
    return n;
  };
  const marcar = () => {
    ctx.fillStyle = '#00ff00';
    ctx.fillRect(6, 6, 24, 24);
    return contarVerde();
  };

  // ---- 1. com o disco redondo, a marca DESAPARECE (o laco corre) ----
  if (typeof globalThis.definirODisco === 'function') globalThis.definirODisco('redondo');
  await esperar(900);
  let m1 = marcar();
  await esperar(1200);
  const depoisRedondo = contarVerde();
  dizer('1. REDONDO: a marca ' + m1 + ' -> ' + depoisRedondo + ' px'
    + (depoisRedondo < m1 * 0.3 ? '   DESAPARECEU  (o laco corre)' : '   SOBREVIVEU  *** o laco NAO corre ***'));
  r.redondoApaga = depoisRedondo < m1 * 0.3;

  // ---- 2. muda para capa, a marca SOBREVIVE (o laco para) ----
  if (typeof globalThis.definirODisco === 'function') globalThis.definirODisco('capa');
  await esperar(1200);
  let m2 = marcar();
  await esperar(1500);
  const depoisCapa = contarVerde();
  dizer('2. CAPA:    a marca ' + m2 + ' -> ' + depoisCapa + ' px'
    + (depoisCapa > m2 * 0.7 ? '   SOBREVIVEU  (o laco parou)' : '   DESAPARECEU  *** os efeitos continuam ***'));
  r.capaPreserva = depoisCapa > m2 * 0.7;

  // ---- 3. volta ao redondo, a marca DESAPARECE (o laco volta) ----
  if (typeof globalThis.definirODisco === 'function') globalThis.definirODisco('redondo');
  await esperar(1200);
  let m3 = marcar();
  await esperar(1200);
  const depoisVolta = contarVerde();
  dizer('3. VOLTA:   a marca ' + m3 + ' -> ' + depoisVolta + ' px'
    + (depoisVolta < m3 * 0.3 ? '   DESAPARECEU  (o laco VOLTOU)' : '   SOBREVIVEU  *** o laco nao voltou ***'));
  r.voltaApaga = depoisVolta < m3 * 0.3;

  // *o estado final*
  r.disco = document.body.dataset.disco;
  r.visibilidade = document.visibilityState;
  return r;
})()`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(78));
  console.log(' A CAPA QUADRADA DESLIGA O LACO? — a prova pela MARCA');
  console.log('='.repeat(78));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log();
  for (const p of v.passos) console.log('  ' + p);
  console.log('\n  a visibilidade .. ' + v.visibilidade);

  console.log('\n' + '='.repeat(78));
  console.log(' O VEREDITO DO (4)');
  console.log('='.repeat(78));

  if (!v.redondoApaga) {
    console.log('\n  ⚠️  O laco nao corre nem no `redondo` — *a sonda nao esta a ver o laco.*');
    console.log('      *(Verificar a visibilidade e o audio.)*');
  } else if (v.capaPreserva && v.voltaApaga) {
    console.log('\n  ✅ **A CAPA QUADRADA DESLIGA OS EFEITOS.**');
    console.log('      *A marca sobreviveu com a `capa` e desapareceu com o `redondo` —');
    console.log('      **o laco parou e voltou**.*');
    console.log('');
    console.log('      ***E os `22.228 px` da sonda anterior eram a imagem do ultimo');
    console.log('      quadro, e nao os efeitos a continuar.***');
  } else if (v.capaPreserva) {
    console.log('\n  ⚠️  O laco para com a `capa`, mas NAO volta ao `redondo`.');
  } else {
    console.log('\n  ❌ **A CAPA NAO DESLIGA OS EFEITOS** — a marca desapareceu.');
    console.log('      *O laco continuou a redesenhar.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
