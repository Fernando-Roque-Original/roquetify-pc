/**
 * language: JavaScript (ESM) — o caminho inteiro do IPC ate' ao MP3 no disco
 * file: sondas/o-ipc-ate-ao-mp3.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA, e nao o clique
 * ===========================================================================
 * *O teste do clique parou no mesmo sitio das outras sondas:* *a biblioteca tem
 * **uma** faixa, e ela esta' baixada — *o menu so' oferece os modos a uma faixa
 * livre.*
 *
 * ***Mas o que falta provar nao e' o clique:*** *e' o caminho*
 *
 *     app instalado -> preload -> IPC salvar-download
 *        -> caminhoDoFfmpeg() acha o .exe em app.asar.unpacked
 *        -> ffmpeg corre -> MP3 no disco
 *
 * *Por isso esta sonda le^ um `.m4a` que **ja' existe** e o entrega ao
 * `salvarDownload` com `formato: "mp3"`* — *as mesmas funcoes, o mesmo ficheiro
 * a sair, sem depender de uma faixa nova.*
 *
 * *O ficheiro que ela cria tem um titulo proprio (`SONDA-MP3`) para se poder
 * apagar sem tocar em nada do operador.*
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
  const eventos = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      eventos.push(String(m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 200));
    }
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
  return { ws, enviar, alvo, eventos };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 115000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(34)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(34)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(34)} ${t && t.length > 420 ? t.slice(0, 420) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' O IPC ATE AO MP3 (com o app INSTALADO)');
  console.log('='.repeat(94) + '\n');

  // ---- 1. ha ponte? ----
  await ev(cdp, '1. a ponte', `(() => ({
    temPonte: Boolean(globalThis.roquetifyDesktop),
    temSalvar: typeof globalThis.roquetifyDesktop?.salvarDownload,
  }))()`);

  // ---- 2. mandar os bytes de um .m4a real, com formato mp3 ----
  const m4a = fs.readdirSync(DL).find((n) => n.toLowerCase().endsWith('.m4a'));
  if (!m4a) throw new Error('sem .m4a na pasta para servir de fonte');
  const bytes = fs.readFileSync(path.join(DL, m4a));
  console.log(`  fonte: ${m4a}  (${(bytes.length / 1024 / 1024).toFixed(2)} MB)`);
  const b64 = bytes.toString('base64');
  console.log(`  a enviar ${(b64.length / 1024 / 1024).toFixed(2)} MB de base64 ao renderer…`);

  const t0 = Date.now();
  const r = await ev(cdp, '2. salvarDownload(formato=mp3)', `(async () => {
    const b64 = "${b64}";
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const t0 = Date.now();
    const r = await globalThis.roquetifyDesktop.salvarDownload({
      artista: "SONDA",
      titulo: "SONDA-MP3",
      id: "sonda-mp3-${Date.now()}",
      mimeType: "audio/mp4",
      bytes,
      formato: "mp3",
    });
    return { ms: Date.now() - t0, resposta: r };
  })()`);
  void r;
  console.log(`  (ida e volta: ${Date.now() - t0} ms)`);
  await espera(1000);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
