/**
 * language: JavaScript (ESM) — o laco desenha com o audio parado?
 * file: sondas/o-laco-desenha-com-o-audio-parado.mjs
 *
 * ===========================================================================
 * O QUE A VERIFICACAO DOS CINCO PONTOS MOSTROU
 * ===========================================================================
 *     os seis modos ..... ** todos `27.547 px` **    <- *o mesmo numero*
 *     a capa quadrada ... ** `27.547 px` **          <- *os efeitos "continuam"*
 *
 * ***Seis modos diferentes com a mesma tinta exacta nao sao seis desenhos:
 * e' UM desenho lido seis vezes.***
 *
 * ===========================================================================
 * AS DUAS HIPOTESES
 * ===========================================================================
 *   (a) **o laco nao redesenha** — *o `estaTocando()` e' falso com o audio
 *       parado, e o canvas fica no ultimo quadro*
 *   (b) **a sonda le entre o `clearRect` e o `desenhar`** — *o erro da ronda 21*
 *
 * ===========================================================================
 * COMO SE DISTINGUEM — um marcador que muda
 * ===========================================================================
 * *Escreve-se uma marca no canto do canvas, espera-se `1,5 s`, e le^-se outra
 * vez. **Se a marca desaparecer, o laco redesenhou** (o `clearRect` apagou-a).
 *
 * *E contam-se os quadros em `1,5 s`: se nenhum, o laco esta' parado.*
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

  const canvas = document.querySelector('#vitrine-visualizador');
  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  if (!canvas) { r.erro = 'sem canvas'; return r; }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  dizer('o audio ....... ' + (audio ? (audio.paused ? 'PARADO' : 'a tocar') : 'ausente'));
  dizer('o readyState .. ' + (audio ? audio.readyState : '-'));

  const contarTinta = () => {
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let t = 0;
    for (let k = 3; k < img.data.length; k += 4) if (img.data[k] > 32) t++;
    return t;
  };
  const assinatura = () => {
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let s = 0;
    for (let k = 0; k < img.data.length; k += 997) s = (s * 31 + img.data[k]) | 0;
    return s;
  };

  // ============ (a) o laco redesenha com o audio PARADO? ============
  if (audio && !audio.paused) {
    audio.pause();
    await esperar(500);
    dizer('audio PAUSADO de proposito');
  }

  // *a marca no canto*
  ctx.fillStyle = '#ff00ff';
  ctx.fillRect(2, 2, 20, 20);
  const tintaComMarca = contarTinta();
  await esperar(1500);
  const tintaDepois = contarTinta();
  const marcaSobreviveu = Math.abs(tintaDepois - tintaComMarca) < 100;

  dizer('');
  dizer('--- (a) com o audio PARADO ---');
  dizer('  a tinta com a marca .. ' + tintaComMarca + ' px');
  dizer('  a tinta 1,5 s depois . ' + tintaDepois + ' px');
  dizer('  a marca sobreviveu ... ' + (marcaSobreviveu ? 'SIM  <- o laco NAO redesenhou' : 'NAO  <- o laco redesenhou'));

  // *e as assinaturas em 1,5 s*
  const assinaturas = [];
  for (let k = 0; k < 5; k++) {
    assinaturas.push(assinatura());
    await esperar(300);
  }
  const distintas = new Set(assinaturas).size;
  dizer('  5 assinaturas ....... ' + distintas + ' distintas de 5');

  // ============ (b) a sonda le entre o clearRect e o desenhar? ============
  // *le^ em dois instantes com 30 ms de intervalo, 10 vezes*
  dizer('');
  dizer('--- (b) o quadro muda entre leituras de 30 ms? ---');
  let mudou = 0;
  let anterior = assinatura();
  for (let k = 0; k < 10; k++) {
    await esperar(30);
    const agora = assinatura();
    if (agora !== anterior) mudou++;
    anterior = agora;
  }
  dizer('  ' + mudou + ' de 10 leituras diferentes');

  r.marcaSobreviveu = marcaSobreviveu;
  r.assinaturasDistintas = distintas;
  r.mudouEm30ms = mudou;
  r.tintaParado = tintaDepois;

  // ============ (c) com o audio a TOCAR ============
  if (audio) {
    try { await audio.play(); } catch (e) { /* ignora */ }
    await esperar(1200);
    dizer('');
    dizer('--- (c) com o audio a TOCAR ---');
    dizer('  o paused ............. ' + audio.paused);
    const a1 = assinatura();
    await esperar(400);
    const a2 = assinatura();
    dizer('  a tinta .............. ' + contarTinta() + ' px');
    dizer('  a assinatura muda .... ' + (a1 !== a2 ? 'SIM' : 'NAO'));
    r.mudaComAudio = a1 !== a2;
    r.tintaTocando = contarTinta();
  }

  return r;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(78));
  console.log(' O LACO DESENHA COM O AUDIO PARADO?');
  console.log('='.repeat(78));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log();
  for (const p of v.passos) console.log('  ' + p);

  console.log('\n' + '='.repeat(78));
  console.log(' A LEITURA');
  console.log('='.repeat(78));

  if (v.marcaSobreviveu) {
    console.log('\n  >>> COM O AUDIO PARADO O LACO NAO REDESENHA.');
    console.log('      *A marca que eu pus no canvas ficou la\' 1,5 s — *logo nada');
    console.log('      a apagou.*');
    console.log('');
    console.log('      ***E isso explica o `27.547 px` em seis modos:*** *a sonda');
    console.log('      mudava a preferencia, o laco nao corria, e ela lia o mesmo');
    console.log('      quadro seis vezes.*');
    console.log('');
    console.log('      *(4) e (5) NUNCA FORAM VERIFICADOS.*');
  } else {
    console.log('\n  >>> O laco redesenha mesmo com o audio parado.');
    console.log('      *Logo o `27.547` igual vem de outro sitio.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
