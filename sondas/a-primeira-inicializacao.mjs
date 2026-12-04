/**
 * language: JavaScript (ESM) — a PRIMEIRA INICIALIZACAO: o app nasce limpo?
 * file: sondas/a-primeira-inicializacao.mjs
 *
 * ===========================================================================
 * O QUE SE PROVA, e porque importa
 * ===========================================================================
 * *O operador reparou no defeito:* *«ligou com musicas salvas e nao no modelo
 * padrao — tem que ser limpo a primeira inicializacao».*
 *
 * ***Ele estava certo — mas a causa era do ambiente, nao do pacote:*** *o
 * portatil le^ `%APPDATA%\Roquetify`, *o mesmo perfil do `npm run desktop`,*
 * *logo aqui ele viu a biblioteca dos testes.* *Numa maquina nova esse perfil
 * nao existe.*
 *
 * *O que se mede AGORA, com o perfil **renomeado** (o estado esta' guardado no
 * backup, e volta ao nome no fim):*
 *
 *   1. a biblioteca nasce **vazia**
 *   2. o historico nasce **vazio**
 *   3. as playlists nascem **vazias**
 *   4. e o app **desenha** o estado inicial (nao uma tela em branco)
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
  const eventos = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      eventos.push(String(m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 220));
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 60000);
  });
  return { ws, enviar, alvo, eventos };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 55000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(36)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(36)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 250)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(36)} ${t && t.length > 400 ? t.slice(0, 400) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(2000);

  console.log('='.repeat(94));
  console.log(' A PRIMEIRA INICIALIZACAO — o app nasce LIMPO?');
  console.log('='.repeat(94) + '\n');

  // ---- 1. O ARMAZEM ----
  await ev(cdp, '1. o localStorage', `(() => {
    const chaves = Object.keys(localStorage);
    const ler = (k) => {
      try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v.length : typeof v; }
      catch { return "ilegivel"; }
    };
    return {
      totalDeChaves: chaves.length,
      chaves: chaves.slice(0, 14),
      biblioteca: ler("roquetify:library"),
      playlists: ler("roquetify:playlists"),
      historico: ler("roquetify:playback-history"),
      favoritos: ler("roquetify:favorites"),
    };
  })()`);

  // ---- 2. A TELA ----
  await ev(cdp, '2. a Home desenhou?', `(() => ({
    hash: location.hash,
    textoNoMain: ((document.querySelector("main") || {}).innerText || "").length,
    cartoes: document.querySelectorAll(".album-card, .track-row, .library-row").length,
    temEstadoVazio: Boolean(document.querySelector(".empty-state, .empty-title, [class*=vazio]")),
  }))()`);

  // ---- 3. A BIBLIOTECA ----
  await ev(cdp, '3. ir para a biblioteca', 'location.hash = "#/library"; "ok"');
  await espera(2600);
  await ev(cdp, '4. a biblioteca esta VAZIA?', `(() => {
    const l = [...document.querySelectorAll(".library-row, .track-row")];
    const vazio = document.querySelector(".empty-state, .empty-title, [class*=vazio]");
    return { faixas: l.length, textoVazio: vazio ? (vazio.innerText || "").trim().slice(0, 80) : null,
             textoMain: ((document.querySelector("main") || {}).innerText || "").slice(0, 120) };
  })()`);

  // ---- 4. O HISTORICO ----
  await ev(cdp, '5. ir para recentes', 'location.hash = "#/history"; "ok"');
  await espera(2000);
  await ev(cdp, '6. o historico esta VAZIO?', `(() => {
    const l = [...document.querySelectorAll(".library-row, .track-row")];
    return { reproducoes: l.length, textoMain: ((document.querySelector("main") || {}).innerText || "").slice(0, 100) };
  })()`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
