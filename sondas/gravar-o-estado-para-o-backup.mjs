/**
 * language: JavaScript (ESM) — gravar o estado vivo da app para o backup
 * file: sondas/gravar-o-estado-para-o-backup.mjs
 *
 * ===========================================================================
 * PORQUE ISTO FAZ PARTE DO BACKUP
 * ===========================================================================
 * *Um zip do `src/` guarda o **codigo** — *mas nao guarda o **estado** do app:*
 * *as 145 faixas, as 50 reproducoes, as pastas.*
 *
 * *Se algo correr mal a testar o fim da fila, o codigo volta do zip — *mas o
 * operador perde a biblioteca.*
 *
 * ***Esta sonda so' LE^ e escreve um ficheiro JSON ao lado do zip.***
 */

import fs from 'node:fs';

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')
    .find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173'));
  if (!alvo) throw new Error('sem pagina (o app nao esta a correr)');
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 25000);
  });
  return { ws, enviar, alvo };
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 800));

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(() => {
      const tudo = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        tudo[k] = localStorage.getItem(k);
      }
      return tudo;
    })()`,
    returnByValue: true,
    timeout: 25000,
  });

  if (r.exceptionDetails) throw new Error(String(r.exceptionDetails.exception?.description || '').slice(0, 300));
  const tudo = r.result.value;

  const agora = new Date();
  const stamp = agora.toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const destino = `C:/Users/ferna/Desktop/03 - Projetos e Código/Roquetify/backups/estado-do-app-${stamp}.json`;

  fs.writeFileSync(destino, JSON.stringify({
    quando: agora.toISOString(),
    de: 'Roquetify APP — localStorage completo',
    chaves: Object.keys(tudo).length,
    conteudo: tudo,
  }, null, 2), 'utf8');

  const tamanho = fs.statSync(destino).size;
  console.log('='.repeat(70));
  console.log(' O ESTADO GRAVADO');
  console.log('='.repeat(70));
  for (const k of Object.keys(tudo).sort()) {
    console.log(`  ${k.padEnd(36)} ${String(tudo[k].length).padStart(8)} bytes`);
  }
  console.log(`\n  chaves: ${Object.keys(tudo).length}`);
  console.log(`  ficheiro: ${destino}`);
  console.log(`  tamanho: ${(tamanho / 1024).toFixed(1)} KB`);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
