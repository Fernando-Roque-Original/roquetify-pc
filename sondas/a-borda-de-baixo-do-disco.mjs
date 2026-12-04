#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de MEDICAO
 * file: sondas/a-borda-de-baixo-do-disco.mjs
 *
 * ===========================================================================
 * O NUMERO QUE FALTA
 * ===========================================================================
 * O `normal` recorta o disco. O `espelhado` nasce no eixo (`fracaoDaBase=0.5`,
 * i.e. o centro do canvas) — **que esta' dentro do recorte, e e' apagado.**
 *
 * A correcao e' descer o eixo ate' a BORDA DE BAIXO do disco. *Mas onde e'
 * essa borda, em funcao de `largura`/`altura`?* Isso nao se adivinha: mede-se.
 *
 * ===========================================================================
 * COMO
 * ===========================================================================
 * Desenha um rect CHEIO com o mesmo `clip` do `normal` (canvas menos disco) e
 * le', na coluna central, onde o disco termina:
 *
 *     `yDoFimDoDisco = o primeiro y pintado DEPOIS do miolo`
 *
 * E mede em 3 tamanhos, porque o numero tem de servir para todos.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = `
async (parametros) => {
  const { lado, desenharSrc, visualizadorSrc } = parametros;

  // O caminho da capa vem do visualizador.mjs
  const v = await import(visualizadorSrc);
  const caminhoDaCapa = v.caminhoDaCapa;
  if (typeof caminhoDaCapa !== 'function') {
    return { erro: 'caminhoDaCapa nao exportado' };
  }

  const { path } = caminhoDaCapa(lado, lado, 0);

  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  // o MESMO clip do estilo normal
  const fora = new Path2D();
  fora.rect(0, 0, lado, lado);
  fora.addPath(new Path2D(path));
  ctx.save();
  ctx.clip(fora, 'evenodd');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, lado, lado);
  ctx.restore();

  const img = ctx.getImageData(0, 0, lado, lado);
  const px = img.data;
  const cx = Math.floor(lado / 2);

  // varrer a coluna central: pintado (fora do disco) ou nao (dentro)
  let mioloIni = -1, mioloFim = -1, pintadoAcima = -1;
  for (let y = 0; y < lado; y++) {
    const i = (y * lado + cx) * 4;
    const tem = px[i + 3] > 32;
    if (!tem && mioloIni < 0) mioloIni = y;
    if (tem && mioloIni >= 0 && mioloFim < 0) mioloFim = y;
  }

  return { mioloIni, mioloFim, lado, cx };
}
`;

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then(r => r.json());
  const pag = lista.filter(t => t.type === 'page');
  const alvo = pag.find(p => (p.url || '').includes('4173')) || pag[0];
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

  console.log('='.repeat(76));
  console.log(' A BORDA DE BAIXO DO DISCO, em 3 tamanhos');
  console.log('='.repeat(76));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const linhas = [];
  for (const lado of [351, 475, 600]) {
    const expr = `(${FUNCAO})(${JSON.stringify({
      lado,
      desenharSrc: './src/visualizador-desenho.mjs?bust=' + Date.now(),
      visualizadorSrc: './src/visualizador.mjs?bust=' + Date.now(),
    })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 30000,
    });
    const v = r.result.value;

    console.log('\n  canvas ' + lado + 'x' + lado);
    if (v.erro) { console.log('    ERRO: ' + v.erro); continue; }

    const meio = lado / 2;
    const raio = (v.mioloFim - v.mioloIni) / 2;
    console.log('    o disco (coluna central) de y=' + v.mioloIni + ' a y=' + v.mioloFim);
    console.log('    -> raio vertical = ' + raio.toFixed(1)
      + ' px  (metade do canvas = ' + meio + ')');
    console.log('    -> a BORDA DE BAIXO do disco: y = ' + v.mioloFim
      + '  (' + (100 * v.mioloFim / lado).toFixed(1) + '% da altura)');

    linhas.push({ lado, mioloIni: v.mioloIni, mioloFim: v.mioloFim, raio });
  }

  console.log('\n' + '='.repeat(76));
  console.log(' A FORMULA');
  console.log('='.repeat(76));
  if (linhas.length >= 2) {
    console.log('\n  a borda de baixo, como FRAÇAO da altura:');
    for (const l of linhas) {
      console.log('    L=' + String(l.lado).padEnd(4)
        + ' y=' + String(l.mioloFim).padEnd(5)
        + ' fracao = ' + (l.mioloFim / l.lado).toFixed(4));
    }
    const fracoes = linhas.map(l => l.mioloFim / l.lado);
    const minF = Math.min(...fracoes), maxF = Math.max(...fracoes);
    console.log('\n  a fração é ESTÁVEL? ' + (maxF - minF < 0.02 ? 'SIM' : 'NAO')
      + '  (variacao ' + ((maxF - minF) * 100).toFixed(2) + ' pontos)');

    console.log('\n  >>> o eixo do `espelhado` deve ir para y = '
      + (maxF * 100).toFixed(0) + '% da altura');
    console.log('      em vez dos 50% de hoje (`fracaoDaBase = 0.5`).');
    console.log('      Assim as barras nascem ABAIXO do disco e crescem');
    console.log('      para fora — como o `SpectrumItem.cpp` deles descreve:');
    console.log('      «the feet stand under the cover ... the cover hides the rest».');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
