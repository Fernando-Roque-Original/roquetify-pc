#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de PROVA VISUAL
 * file: sondas/o-anel-alternado-em-png.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA EXISTE
 * ===========================================================================
 * `o-anel-com-tres-sinais.mjs` provou por NUMERO que o desenho responde ao
 * sinal: *o `alternado` (pico em todas as bandas pares) da' **36 ondas**;
 * o `graves` (11 bandas acima de +0,1) da' **8**.*
 *
 * ***Um numero nao e' uma imagem.*** *Se o desenho de 36 ondas parecer uma
 * engrenagem ou um ruido, entao 36 ondas tambem nao e' uma curva.*

 * Grava o PNG do `alternado` para se ver.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(AQUI, '..');
const SAIDA = path.join(APP, 'backups', 'analise-visual');

const FUNCAO = `
async (parametros) => {
  const { lado, alturas, desenharSrc, continuo } = parametros;
  const mod = await import(desenharSrc);
  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  mod.desenhar(ctx, {
    alturas, largura: lado, altura: lado,
    forma: 'onda', estilo: 'curva', fase: 0, cor: '#2fd45f',
    tocando: 1, continuo, batida: 0, bater: 0, limpar: true,
  });
  return { png: c.toDataURL('image/png') };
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
  const LADO = 480, N = 36;

  fs.mkdirSync(SAIDA, { recursive: true });
  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alternado = Array.from({ length: N }, (_, k) => (k % 2 === 0 ? 0.95 : 0.05));

  console.log('='.repeat(76));
  console.log(' O ANEL COM O SINAL ALTERNADO — a prova visual');
  console.log('='.repeat(76));

  for (const continuo of [false, true]) {
    const expr = `(${FUNCAO})(${JSON.stringify({
      lado: LADO, alturas: alternado, continuo,
      desenharSrc: './src/visualizador-desenho.mjs?bust=' + Date.now(),
    })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 30000,
    });
    const v = r.result.value;
    if (v.erro) { console.log('ERRO: ' + v.erro); continue; }

    const nome = 'PROVA-anel-alternado-' + (continuo ? 'continuo' : 'espelhado') + '.png';
    const b64 = (v.png || '').split(',')[1] || '';
    if (b64) {
      fs.writeFileSync(path.join(SAIDA, nome), Buffer.from(b64, 'base64'));
      console.log('  gravado: ' + nome);
    }
  }

  console.log('\n  *Se o desenho de 36 ondas parecer uma ENGREMAGEM ou RUIDO,');
  console.log('   entao 36 ondas tambem nao e uma curva — e o defeito e do');
  console.log('   DESENHO, nao do sinal.*');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
