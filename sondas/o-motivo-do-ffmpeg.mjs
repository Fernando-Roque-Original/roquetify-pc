/**
 * language: JavaScript (ESM) — PORQUE o ffmpeg falhou: o `stderr` inteiro
 * file: sondas/o-motivo-do-ffmpeg.mjs
 *
 * ===========================================================================
 * O QUE ACONTECEU
 * ===========================================================================
 * *O `salvarDownload` respondeu em 49 ms com:*
 *
 *     «conversao»: { «fez»: false, «motivo»: «O ffmpeg não converte…» }   <- cortado
 *     e o ficheiro saiu: **SONDA - SONDA-MP3 [3248241815].m4a**
 *
 * ***E o `caminhoDoFfmpeg()` devia tê-lo encontrado*** *— *MEDIDO: o `.exe` esta'
 * em `resources\app.asar.unpacked\bin\` e **arranca** de la'.*
 *
 * *Logo o spawn falhou por outra razao.* *Esta sonda le^ o motivo **inteiro**,
 * *sem o corte de 420 caracteres que a anterior fez.*
 */

import fs from 'node:fs';
import path from 'node:path';

const DL = path.join(process.env.APPDATA || '', 'Roquetify', 'Downloads');

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')
    .find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173'));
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 120000);
  });
  return { ws, enviar };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 115000,
    });
  } catch (e) { console.log(`  ${etiqueta} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 300)}`);
    return null;
  }
  return r.result?.value;
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 1200));

  const m4a = fs.readdirSync(DL).find((n) => n.toLowerCase().endsWith('.m4a') && n.includes('Djonga'));
  const fonte = path.join(DL, m4a ?? fs.readdirSync(DL).find((n) => n.endsWith('.m4a')));
  const b64 = fs.readFileSync(fonte).toString('base64');
  console.log(`  fonte: ${path.basename(fonte)}\n`);

  const resp = await ev(cdp, 'resposta:', `(async () => {
    const b64 = "${b64}";
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const r = await globalThis.roquetifyDesktop.salvarDownload({
      artista: "SONDA", titulo: "SONDA-DIAG", id: "diag-" + Date.now(),
      mimeType: "audio/mp4", bytes, formato: "mp3",
    });
    return r;
  })()`);

  console.log('='.repeat(90));
  console.log(' A RESPOSTA INTEIRA');
  console.log('='.repeat(90));
  console.log(JSON.stringify(resp, null, 2));

  console.log('\n' + '='.repeat(90));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
