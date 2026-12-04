/**
 * language: JavaScript (ESM) — o `escolherRelacionadas` com os dados REAIS
 * file: sondas/o-escolher-com-dados-reais.mjs
 *
 * ===========================================================================
 * O QUE SE QUER SABER
 * ===========================================================================
 * *O caminho novo corre e o `status` fica preso em «Procurando parecidas…».*
 * *O `fetch` responde **em 2 ms com 12 itens** (medido).* *Nao ha excepcao.*
 *
 * ***Hipotese: `acrescentar.length === 0` e o `notify` do motivo passa despercebido.***
 *
 * *A causa provavel:* *o **historico** tem as 50 reproducoes — *e as 12 do
 * `music-related` podem ser **exactamente as que ele ja' ouviu**.*
 *
 * *Esta sonda chama o **modulo real** com os dados **reais** e diz o que ele
 * decide — *sem tocar em nada.*
 */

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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 45000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(38)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(38)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 330 ? t.slice(0, 330) + '…' : t}`);
  return v;
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 900));

  console.log('='.repeat(98));
  console.log(' O `escolherRelacionadas` COM OS DADOS REAIS');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'o modulo real, com o historico real', `(async () => {
    const { escolherRelacionadas } = await import("./src/relacionadas.mjs");
    const hist = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");

    const r = await fetch("/api/music-related?artist=Djonga&limit=12");
    const d = await r.json();
    const itens = d.items || [];

    // *1. com o historico INTEIRO (como o app faz)*
    const comHistorico = escolherRelacionadas({ itens, fila: [], historico: hist, limite: 12 });
    // *2. sem historico, para comparar*
    const semHistorico = escolherRelacionadas({ itens, fila: [], historico: [], limite: 12 });

    const idsHist = new Set(hist.map((f) => f.id));
    const idsItens = itens.map((i) => i.id);

    return {
      itensDaRota: itens.length,
      historicoTem: hist.length,
      dosItensJaOuvidos: idsItens.filter((id) => idsHist.has(id)).length,
      COM_HISTORICO: { acrescentar: comHistorico.acrescentar.length, motivo: comHistorico.motivo },
      SEM_HISTORICO: { acrescentar: semHistorico.acrescentar.length, motivo: semHistorico.motivo },
      nomesDaRota: itens.slice(0, 6).map((i) => (i.name || "").slice(0, 24) + " · " + (i.creator || "").slice(0, 14)),
    };
  })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
