#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/o-no-do-visualizador-aberto.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * `curva|barras` fica em `1008` px em 8 amostras ao longo de `1,2 s` — *e as
 * outras 14 combinacoes variam.*
 *
 * *Mas a sonda anterior nao conseguiu ler as bandas* (`bandas.max = '-'`),
 * *logo nao distingue:*
 *
 *   (a) o laco **nao corre** neste estilo — *o `deveRodar` recusa*
 *   (b) o laco corre mas **nao le o audio** — *`alturas` fixas*
 *   (c) le o audio e **o desenho nao muda** — *a `escala` normaliza tudo*
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * Abre o no' do visualizador e lista **as chaves e os tipos** — *sem supor
 * nomes.* *Depois procura, em cada chave, um array ou typed array que tenha o
 * tamanho das bandas.*
 */
const EXPR = `(async () => {
  const r = { chaves: [], candidatos: [], passos: [] };
  const dizer = (m) => r.passos.push(m);

  const R = globalThis.Roquetify || {};
  const no = R.__noDoVisualizador;
  if (!no) { r.erro = 'sem __noDoVisualizador'; return r; }

  r.tipo = typeof no;
  r.ehObjeto = no !== null && typeof no === 'object';

  // *Listar as chaves e o tipo de cada valor — sem supor.*
  for (const k of Object.keys(no)) {
    let v;
    try { v = no[k]; } catch { v = undefined; }
    const t = v === null ? 'null'
      : (v === undefined ? 'undefined'
        : (Array.isArray(v) ? 'array[' + v.length + ']'
          : (ArrayBuffer.isView(v) ? v.constructor.name + '[' + v.length + ']'
            : typeof v)));
    r.chaves.push({ k, t, amostra: (typeof v === 'number' ? v : (typeof v === 'string' ? v.slice(0, 30) : null)) });

    // *Candidatos a bandas: arrays com 30..60 elementos.*
    try {
      if (v && typeof v === 'object' && typeof v.length === 'number'
          && v.length >= 8 && v.length <= 128) {
        r.candidatos.push({ k, len: v.length, construtor: v.constructor && v.constructor.name });
      }
    } catch { /* ignora */ }
  }

  // *E o Roquetify.visualizador tambem — pode ter outro sitio.*
  const vis = R.visualizador;
  if (vis && typeof vis === 'object') {
    for (const k of Object.keys(vis)) {
      let v;
      try { v = vis[k]; } catch { v = undefined; }
      const t = v === null ? 'null'
        : (v === undefined ? 'undefined'
          : (Array.isArray(v) ? 'array[' + v.length + ']'
            : (ArrayBuffer.isView(v) ? v.constructor.name + '[' + v.length + ']'
              : typeof v)));
      r.chaves.push({ k: 'visualizador.' + k, t, amostra: null });
    }
  }

  return r;
})()`;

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

  console.log('='.repeat(80));
  console.log(' O NO DO VISUALIZADOR, ABERTO');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v) { console.log('  sem resultado'); return; }
  if (v.erro) { console.log('  [erro] ' + v.erro); return; }

  console.log('\n  tipo: ' + v.tipo + ' · objeto: ' + v.ehObjeto);

  console.log('\n  --- as chaves ---');
  for (const c of v.chaves) {
    const amostra = c.amostra !== null ? '  = ' + JSON.stringify(c.amostra) : '';
    console.log('    ' + String(c.k).padEnd(24) + String(c.t).padEnd(22) + amostra);
  }

  console.log('\n  --- candidatos a BANDAS (arrays de 8 a 128) ---');
  if (!v.candidatos.length) {
    console.log('    nenhum. *As bandas nao estao expostas no no.*');
  } else {
    for (const c of v.candidatos) {
      console.log('    ' + String(c.k).padEnd(24) + c.construtor + '[' + c.len + ']');
    }
  }

  console.log('\n' + '='.repeat(80));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
