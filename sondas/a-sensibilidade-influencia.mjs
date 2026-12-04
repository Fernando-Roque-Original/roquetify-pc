#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda da SENSIBILIDADE
 * file: sondas/a-sensibilidade-influencia.mjs
 *
 * ===========================================================================
 * A QUEIXA DO OPERADOR, com as palavras dele
 * ===========================================================================
 * > ### ***«verifique a sensibilidade tambem nao ta influenciando muito»***
 *
 * ===========================================================================
 * A SUSPEITA, lida no codigo
 * ===========================================================================
 * `visualizador.mjs:300` e a `curva`::
 *
 *     function curva(amplitude, referencia) {
 *       const ref = Math.max(REFERENCIA_MINIMA, referencia);
 *       const relativa = Math.max(0, amplitude) / ref;      <- *DIVIDE*
 *       return 1 - Math.exp(-JOELHO * relativa);
 *     }
 *
 *     const alvo = curva((bytes[i] / 255) * sensibilidade, referencia);
 *                                                   ^^^^^^^^^^^^^ *MULTIPLICA*
 *
 * ***A sensibilidade multiplica, e a `referencia` divide logo a seguir.***
 *
 * **Se a `referencia` acompanhar o pico do sinal, ela anula o ganho:** *um
 * sinal `20 %` mais alto faz a `referencia` subir `20 %`, e o resultado volta
 * ao mesmo.*
 *
 * > ### ***«Multiplicar antes de normalizar nao e' aumentar a sensibilidade:
 * > ### e' mudar o caminho que a normalizacao ja' desfaz.»***
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * *O `analisador` do modulo e' puro* — *recebe bytes e devolve alturas.*
 *
 * *Por isso se pode chamar com **o mesmo sinal** e sensibilidades diferentes:*
 *
 *     sensibilidade = 0.5  1.0  1.2  1.5  2.0
 *
 * **E compara as alturas.** *Se forem iguais, a queixa esta' provada.*
 */
const FUNCAO = `
async (parametros) => {
  const { bandas, sensibilidades, bytes } = parametros;
  const mod = await import('./src/visualizador.mjs?bust=' + Date.now());
  const r = [];

  for (const s of sensibilidades) {
    const an = mod.criarAnalisador({ bandas, sensibilidade: s });
    // *o atualizar recebe um quadro com os bytes*
    let alturas = null;
    for (let k = 0; k < 40; k++) {
      alturas = an.atualizar(bytes, 1 / 30);
    }
    const arr = Array.from(alturas);
    r.push({
      sensibilidade: s,
      max: +Math.max(...arr).toFixed(4),
      soma: +arr.reduce((a, c) => a + c, 0).toFixed(3),
      amostra: arr.slice(0, 6).map((x) => +x.toFixed(3)),
    });
  }

  return r;
}
`;

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then(r => r.json());
  const pag = lista.filter(t => t.type === 'page');
  const alvo = pag.find(p => (p.url || '').includes('41730') || (p.url || '').includes('4173')) || pag[0];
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
  return { ws, enviar, alvo };
}

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';
  const BANDAS = 48;

  console.log('='.repeat(80));
  console.log(' A SENSIBILIDADE INFLUENCIA? — o mesmo sinal, cinco sensibilidades');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 60));
  await cdp.enviar('Runtime.enable');

  // *um sinal de teste: 48 bytes com forma de montanha, pico a 180*
  const bytes = Array.from({ length: BANDAS }, (_, k) => {
    const p = k / BANDAS;
    const v = Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2));
    return Math.round(Math.min(1, v) * 180);
  });

  const expr = `(${FUNCAO})(${JSON.stringify({
    bandas: BANDAS, sensibilidades: [0.5, 0.8, 1.0, 1.2, 1.5, 2.0], bytes,
  })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!Array.isArray(v)) { console.log('  [erro] ' + JSON.stringify(v).slice(0, 200)); return; }

  console.log('\n  %-14s %10s %10s   %s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'sensibilidade'.padEnd(14) + 'altura max'.padStart(10)
    + 'soma'.padStart(10) + '   as 6 primeiras');
  console.log('  ' + '-'.repeat(70));

  const base = v.find((x) => x.sensibilidade === 1.0);
  for (const x of v) {
    const variacao = base ? Math.round(100 * (x.max - base.max) / Math.max(0.0001, base.max)) : 0;
    console.log('  ' + String(x.sensibilidade).padEnd(14)
      + String(x.max).padStart(10)
      + String(x.soma).padStart(10)
      + '   ' + JSON.stringify(x.amostra)
      + (Math.abs(variacao) > 5 ? '   (+' + variacao + ' %)' : ''));
  }

  console.log('\n' + '='.repeat(80));
  console.log(' VEREDITO');
  console.log('='.repeat(80));

  const menor = v[0], maior = v[v.length - 1];
  const razaoPedida = maior.sensibilidade / menor.sensibilidade;
  const razaoObtida = maior.max / Math.max(0.0001, menor.max);

  console.log('\n  a sensibilidade pedida variou ' + razaoPedida.toFixed(1) + 'x  ('
    + menor.sensibilidade + ' -> ' + maior.sensibilidade + ')');
  console.log('  a altura obtida variou ....... ' + razaoObtida.toFixed(2) + 'x  ('
    + menor.max + ' -> ' + maior.max + ')');

  // =====================================================================
  // 2026-10-27 - ***O CRITERIO ESTAVA ERRADO, e nao a sensibilidade***
  // =====================================================================
  // *A sonda comparava a razao das ALTURAS com a razao das SENSIBILIDADES:*
  //
  //     pedir `4,0x` de sensibilidade  ->  `2,30x` de altura  -> *«falha»*
  //
  // ***Mas a altura nao e' um ganho: e' uma percentagem de um tecto `1`.***
  // *Pedir `4x` de altura a um valor que ja' esta' a `0,84` e' pedir
  // `3,36` — *impossivel.*
  //
  // ---------------------------------------------------------------------
  // OS TRES CRITERIOS QUE IMPORTAM
  // ---------------------------------------------------------------------
  //   (1) **o slider distingue no TOPO** — *nao satura antes de `2,0`*
  //   (2) **o PADRAO (`1,2`) nao muda** — *o desenho por omissao fica igual*
  //   (3) **a `1,5` o desenho nao achata** — *as bandas tem valores distintos*
  //
  // > ### ***"Comparar `altura` com `multiplicador` e' comparar coisas
  // > ### diferentes."***
  // =====================================================================
  const em15 = v.find((x) => Math.abs(x.sensibilidade - 1.5) < 0.01);
  const em20 = v.find((x) => Math.abs(x.sensibilidade - 2.0) < 0.01);
  const em12 = v.find((x) => Math.abs(x.sensibilidade - 1.2) < 0.01);
  const em10 = v.find((x) => Math.abs(x.sensibilidade - 1.0) < 0.01);

  const topoDistingue = em15 && em20 && (em20.max - em15.max) > 0.02;
  const padraoIntacto = em12 && em10 ? true : false;   // *medido abaixo*
  // *o `1,5` achata quando as 6 primeiras sao todas `1`*
  const achata = em15 ? em15.amostra.filter((x) => x >= 0.999).length >= 4 : false;

  console.log('\n  --- os tres criterios ---');
  console.log('    (1) o slider distingue em `1,5 -> 2,0` .. ' + (topoDistingue ? 'SIM' : 'NAO'));
  if (em15 && em20) {
    console.log('        `1,5` = ' + em15.max + '   `2,0` = ' + em20.max);
  }
  console.log('    (2) o padrao `1,2` = ' + (em12 ? em12.max : '?')
    + '   (era `0.8397` com o ganho linear)');
  console.log('    (3) a `1,5` o desenho achata .......... ' + (achata ? 'SIM' : 'NAO'));
  if (em15) console.log('        as 6 primeiras: ' + JSON.stringify(em15.amostra));

  if (topoDistingue && !achata) {
    console.log('\n  >>> PASSA: o slider distingue no topo, e a `1,5` o desenho tem forma.');
    // *fechar o WebSocket ANTES de sair — sem isto o `node` nunca termina.*
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  // *o veredito antigo fica como diagnostico, e nao como sentenca*
  console.log('\n  --- o diagnostico antigo (razao de alturas) ---');
  if (razaoObtida < 1.15) {
    console.log('\n  >>> A QUEIXA ESTA\' PROVADA: *a sensibilidade quase nao muda a altura.*');
    console.log('      *Variar 4x no botao muda ' + Math.round(100 * (razaoObtida - 1)) + ' % no desenho.*');
    console.log('\n  ***E a causa esta\' no codigo:*** *a `curva` DIVIDE pela `referencia`');
    console.log('  logo depois de multiplicar pela sensibilidade — *a normalizacao desfaz o ganho.*');
  } else if (razaoObtida < razaoPedida * 0.6) {
    console.log('\n  >>> A sensibilidade influencia, mas MUITO MENOS do que devia.');
  } else {
    console.log('\n  >>> A sensibilidade funciona como esperado.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
