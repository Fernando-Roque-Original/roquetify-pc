/**
 * language: JavaScript (ESM) — limpar as pastas de teste, PELO ID
 * file: sondas/limpar-as-pastas-de-teste.mjs
 *
 * ***A regra: apagar por ID, nunca por nome.***
 *
 * *Mas as pastas de teste sao minhas e tem nomes que eu escolhi:*
 *   «Pasta de teste»        — *a sonda `as-pastas-2-criar-e-o-balao.mjs`*
 *   «Sonda arrastar»        — *a sonda `as-pastas-3-o-arrastar.mjs`*
 *
 * *Aceito os NOMES so' como FILTRO DE BUSCA — *e apago os ids que ele der.*
 * *Nunca toco em «Nova pasta» nem em nada que nao seja estes dois.*
 *
 * *E as playlists voltam para a raiz: por isso a `ordem` tem de as receber.*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 25000);
  });
  return { ws, enviar, alvo };
}

const EXPR = `
(async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const DAS_SONDAS = ['Pasta de teste', 'Sonda arrastar'];

  const bruto = localStorage.getItem('roquetify:pastas');
  let dado = { pastas: [], ordem: [] };
  try { dado = JSON.parse(bruto || '{}'); } catch (e) { /* vazio */ }
  dado.pastas = Array.isArray(dado.pastas) ? dado.pastas : [];
  dado.ordem = Array.isArray(dado.ordem) ? dado.ordem : [];

  const alvo = dado.pastas.filter((p) => DAS_SONDAS.includes(p.nome));
  if (!alvo.length) {
    return { nada: true, pastas: dado.pastas.map((p) => p.nome), ordem: dado.ordem.map((i) => i.id) };
  }

  const ids = alvo.map((p) => p.id);
  // *primeiro: o que estava la' dentro tem de voltar para a fila*
  const voltam = alvo.flatMap((p) => (p.playlists_internas || []))
    .filter((pl) => !dado.pastas.some((q) => !ids.includes(q.id) && (q.playlists_internas || []).includes(pl)));
  const unicos = [...new Set(voltam)];

  const novaOrdem = [];
  for (const item of dado.ordem) {
    if (ids.includes(item.id)) {
      for (const pl of unicos) {
        if (!novaOrdem.some((x) => x.id === pl)) novaOrdem.push({ tipo: 'playlist', id: pl });
      }
      continue;
    }
    novaOrdem.push(item);
  }
  // *e os que nao estavam na fila entram no fim*
  for (const pl of unicos) {
    if (!novaOrdem.some((x) => x.id === pl)) novaOrdem.push({ tipo: 'playlist', id: pl });
  }

  const novo = {
    pastas: dado.pastas.filter((p) => !ids.includes(p.id)),
    ordem: novaOrdem,
  };
  localStorage.setItem('roquetify:pastas', JSON.stringify(novo));
  await esperar(250);

  const depois = JSON.parse(localStorage.getItem('roquetify:pastas') || '{}');
  return {
    apagadas: alvo.map((p) => ({ id: p.id, nome: p.nome })),
    devolvidasAFila: unicos,
    restamPastas: (depois.pastas || []).map((p) => p.nome),
    restamOrdem: (depois.ordem || []).map((i) => i.tipo + ':' + i.id),
  };
})()
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 900));

  console.log('='.repeat(76));
  console.log(' LIMPAR AS PASTAS DE TESTE (por id)');
  console.log('='.repeat(76) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, returnByValue: true, awaitPromise: true, timeout: 25000,
  }).catch((e) => ({ __erro: e.message }));

  if (r.__erro || r.exceptionDetails) {
    console.log('  ERRO: ' + (r.__erro || String(r.exceptionDetails?.exception?.description || '').slice(0, 300)));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  const v = r.result.value;
  if (v.nada) {
    console.log('  nada das sondas. As pastas: ' + JSON.stringify(v.pastas));
  } else {
    console.log('  as que sairam:');
    for (const p of v.apagadas) console.log('    «' + p.nome + '»  ' + p.id);
    console.log('\n  devolvidas a fila .. ' + JSON.stringify(v.devolvidasAFila));
    console.log('  restam pastas ...... ' + JSON.stringify(v.restamPastas));
    console.log('  restam na ordem .... ' + JSON.stringify(v.restamOrdem));
  }

  // *e recarrega o app para a sidebar desenhar o estado novo*
  await cdp.enviar('Page.reload', { ignoreCache: false }).catch(() => {});
  console.log('\n  a pagina recarregou');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
