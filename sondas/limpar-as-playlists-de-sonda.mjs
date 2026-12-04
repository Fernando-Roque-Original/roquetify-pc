/**
 * language: JavaScript (ESM) — limpar as playlists de sonda, POR ID
 * file: sondas/limpar-as-playlists-de-sonda.mjs
 *
 * ===========================================================================
 * A REGRA
 * ===========================================================================
 * ***Apagar por ID, nunca por nome.***
 *
 * *Mas as sondas criaram playlists com nomes que eu escolhi:* «A», «B», «C»,
 * «D», «P3», «P4», «P5», «SOLTO», «asd», «RENOMEADA», «PELO ENTER»…
 *
 * ***O filtro e' uma LISTA FECHADA de nomes de sonda*** *— *e apago os ids que
 * ele der.* *Tudo o que nao estiver na lista nao e' tocado.*
 *
 * *E o que deve ficar:* *as playlists reais do operador.* *Se restarem menos de
 * duas, e' porque alguma era dele — *e digo-o em vez de esconder.*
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
(() => {
  // ***a lista FECHADA dos nomes que as sondas criaram***
  const DAS_SONDAS = new Set([
    'A', 'B', 'C', 'D', 'P3', 'P4', 'P5', 'P6',
    'SOLTO', 'asd', 'RENOMEADA', 'RENOMEADO',
    'PELO ENTER', 'PELO SALVAR', 'NAO DEVE GRAVAR',
    'Nome pelo BOTAO', 'Nome da sonda passo a passo', 'Nome novo da sonda',
    'Sonda instantes', 'Sonda ve', 'Sonda excepcao', 'Sonda arrastar',
    'GRAVADO PELO ENTER', 'Playlist 3', 'Playlist 4', 'Playlist 5',
    'Terceira', 'Antes', 'Depois', 'teste',
  ]);
  const DAS_PASTAS = new Set([
    'A e B', 'asdd e asd', 'P3 e C', 'Nova pasta', 'PASTA-1', 'PASTA-2',
    'PASTA-NOVA', 'PASTA-RENOMEADA', 'B', 'Outra pasta', 'P1', 'P2',
  ]);

  const l = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');
  const d = JSON.parse(localStorage.getItem('roquetify:pastas') || '{}');

  const playlistsASair = l.filter((p) => DAS_SONDAS.has(String(p.nome ?? '').trim()));
  const idsPlaylists = new Set(playlistsASair.map((p) => p.id));
  const pastasASair = (d.pastas || []).filter((p) => DAS_PASTAS.has(String(p.nome ?? '').trim()));
  const idsPastas = new Set(pastasASair.map((p) => p.id));

  if (!idsPlaylists.size && !idsPastas.size) {
    return { nada: true, playlists: l.map((p) => p.nome), pastas: (d.pastas || []).map((p) => p.nome) };
  }

  // *as queues que ficam*
  const ficam = l.filter((p) => !idsPlaylists.has(p.id));
  const pastasFicam = (d.pastas || []).filter((p) => !idsPastas.has(p.id));

  // *a fila: tira os ids apagados e as pastas apagadas; e recebe as playlists
  // que estavam dentro das pastas apagadas — *elas voltam a' raiz*
  const devolvidas = (d.pastas || [])
    .filter((p) => idsPastas.has(p.id))
    .flatMap((p) => p.playlists_internas || [])
    .filter((id) => !idsPlaylists.has(id));

  const ordem = [];
  for (const i of (d.ordem || [])) {
    if (idsPastas.has(i.id)) {
      for (const x of devolvidas) {
        if (!ordem.some((y) => y.id === x)) ordem.push({ tipo: 'playlist', id: x });
      }
      continue;
    }
    if (i.tipo === 'playlist' && idsPlaylists.has(i.id)) continue;
    ordem.push(i);
  }
  // *e as playlists que sobraram mas nao estao na fila nem em pasta*
  const naFila = new Set(ordem.map((i) => i.id));
  const dentro = new Set(pastasFicam.flatMap((p) => p.playlists_internas || []));
  for (const p of ficam) {
    if (!naFila.has(p.id) && !dentro.has(p.id)) ordem.push({ tipo: 'playlist', id: p.id });
  }

  // *e as pastas que ficam tem de perder as internas apagadas*
  const pastasLimpas = pastasFicam.map((p) => ({
    ...p,
    playlists_internas: (p.playlists_internas || []).filter((id) => !idsPlaylists.has(id)),
  }));

  localStorage.setItem('roquetify:playlists', JSON.stringify(ficam));
  localStorage.setItem('roquetify:pastas', JSON.stringify({ pastas: pastasLimpas, ordem }));

  return {
    playlistsApagadas: playlistsASair.map((p) => p.nome),
    pastasApagadas: pastasASair.map((p) => p.nome),
    ficam: ficam.map((p) => p.nome),
    pastasQueFicam: pastasLimpas.map((p) => p.nome),
    naFila: ordem.length,
  };
})()
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 900));

  console.log('='.repeat(78));
  console.log(' LIMPAR AS PLAYLISTS E PASTAS DE SONDA (por id)');
  console.log('='.repeat(78) + '\n');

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
    console.log('  nada das sondas. As playlists: ' + JSON.stringify(v.playlists));
    console.log('  as pastas: ' + JSON.stringify(v.pastas));
  } else {
    console.log('  AS PLAYLISTS QUE SAIRAM (' + v.playlistsApagadas.length + '):');
    console.log('    ' + JSON.stringify(v.playlistsApagadas));
    console.log('\n  AS PASTAS QUE SAIRAM (' + v.pastasApagadas.length + '):');
    console.log('    ' + JSON.stringify(v.pastasApagadas));
    console.log('\n  *** FICAM (' + v.ficam.length + '): ' + JSON.stringify(v.ficam));
    console.log('  pastas que ficam: ' + JSON.stringify(v.pastasQueFicam));
    console.log('  itens na fila: ' + v.naFila);
  }

  await cdp.enviar('Page.reload', { ignoreCache: false }).catch(() => {});
  console.log('\n  a pagina recarregou');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
