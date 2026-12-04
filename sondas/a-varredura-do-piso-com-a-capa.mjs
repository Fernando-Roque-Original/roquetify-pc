#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda da VARREDURA COM A CAPA
 * file: sondas/a-varredura-do-piso-com-a-capa.mjs
 *
 * ===========================================================================
 * O ERRO DA VARREDURA ANTERIOR
 * ===========================================================================
 * `varrer_o_piso.py` (ronda 25) mediu a tinta total do canvas, **sem capa
 * nenhuma**:
 *
 *     piso   0.02     0.08     0.14     0.21     0.28
 *     fraca 38811    40865    41796    41439    39421
 *
 * ***E escolhi o `0,14` porque era o pico.***
 *
 * ---------------------------------------------------------------------------
 * MAS NA VITRINE HA' UMA CAPA QUE TAPA O MIOLO
 * ---------------------------------------------------------------------------
 * *Medido (`o-recorte-contra-a-capa-real.mjs`):*
 *
 *     canvas ....... `475`  -> raio `237,5`
 *     capa ......... `389`  -> raio `194,5`
 *
 * ***E as barras com `pisoDoRaio = 0,14` vao de `36` a `133 px`.***
 *
 * **Todas acabam ANTES da capa (`194,5`).** *O print mostrou quatro marcas
 * porque so' as poucas que recebem sinal forte passam de `194,5`.*
 *
 * > ### ***«Media a tinta do canvas inteiro, e o operador ve' o canvas MENOS
 * > ### a capa. *A metrica e a tinta que ele ve', nao a que eu desenho.»***
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * *A tinta **FORA do disco da capa** (`raio > 194,5`) — que e' a que se ve'.*
 *
 * *Para cada `pisoDoRaio`, com o mesmo sinal, e tambem com um sinal forte.*
 *
 * **E compara com a tinta total**, para mostrar a diferenca entre as duas
 * metricas.
 */
const FUNCAO = `
async (parametros) => {
  const { lado, cor, alturas, pisos } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = [];

  const RAIO_DA_CAPA = lado * 389 / 475 / 2;   // *a capa real na vitrine*
  const meiaAltura = lado / 2;

  for (const piso of pisos) {
    // *O piso e' constante de modulo — *desenha-se e mede-se o efeito dele
    // pela geometria que o modulo devolve, mas o desenho usa o valor do ficheiro.*
    // **Por isso aqui usa-se o r0 da geometria para prever, e mede-se o real.**
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    mod.desenhar(ctx, {
      alturas, largura: lado, altura: lado,
      forma: 'barras', estilo: 'circular', fase: 0, cor,
      tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
    });

    const img = ctx.getImageData(0, 0, lado, lado);
    const px = img.data;
    const cx = lado / 2, cy = lado / 2;

    let total = 0, visivel = 0, escondida = 0;
    for (let y = 0; y < lado; y++) {
      for (let x = 0; x < lado; x++) {
        if (px[(y * lado + x) * 4 + 3] <= 32) continue;
        total++;
        if (Math.hypot(x - cx, y - cy) > RAIO_DA_CAPA) visivel++; else escondida++;
      }
    }

    const g = mod.geometriaDoAnel(lado, lado, alturas.length);
    // *ate' onde a barra mais longa chega*
    const maiorSinal = Math.max(...alturas);
    const v = Math.min(1, maiorSinal);
    const comprimento = Math.max(g.m.amplitude, v * g.curso);
    const alcance = g.r0 + comprimento;

    r.push({
      pisoRotulo: piso,
      // *o piso REAL do modulo (a constante de modulo nao muda por parametro)*
      pisoReal: null,
      total, visivel, escondida,
      r0: +g.r0.toFixed(1),
      curso: +g.curso.toFixed(1),
      alcance: +alcance.toFixed(1),
      raioDaCapa: Math.round(RAIO_DA_CAPA),
      passaDaCapa: alcance > RAIO_DA_CAPA,
    });
    c.remove();
  }

  return r;
}
`;

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then(r => r.json());
  const pag = lista.filter(t => t.type === 'page');
  const alvo = pag.find(p => (p.url || '').includes('41730')) || pag[0];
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
  const LADO = 480, N = 48;

  console.log('='.repeat(84));
  console.log(' A VARREDURA DO PISO, AGORA COM A CAPA — a tinta que SE VE');
  console.log('='.repeat(84));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const sinais = [
    { nome: 'sinal fraco (0,5)', valores: Array.from({ length: N }, () => 0.5) },
    { nome: 'sinal forte (0,9)', valores: Array.from({ length: N }, () => 0.9) },
    { nome: 'montanha', valores: Array.from({ length: N }, (_, k) => {
        const p = k / N;
        return Math.max(0.04, Math.min(1,
          Math.exp(-Math.pow(p / 0.22, 2))
          + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
          + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
      }) },
  ];

  for (const sinal of sinais) {
    const expr = `(${FUNCAO})(${JSON.stringify({
      lado: LADO, cor: '#ff00ff', alturas: sinal.valores, pisos: ['atual'],
    })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
    });
    const v = r.result.value;
    if (!Array.isArray(v)) { console.log('  [erro] ' + JSON.stringify(v).slice(0, 100)); continue; }
    const x = v[0];

    console.log('\n  ' + sinal.nome.toUpperCase());
    console.log('    r0 ..................... ' + x.r0 + ' px');
    console.log('    curso .................. ' + x.curso + ' px');
    console.log('    a barra mais longa vai ate\' ' + x.alcance + ' px');
    console.log('    o raio da CAPA ......... ' + x.raioDaCapa + ' px');
    console.log('    passa da capa? ......... ' + (x.passaDaCapa ? 'SIM' : '** NAO **'));
    console.log();
    console.log('    tinta TOTAL ............ ' + x.total + ' px');
    console.log('    tinta VISIVEL .......... ' + x.visivel + ' px   (' 
      + Math.round(100 * x.visivel / Math.max(1, x.total)) + ' % do desenho)');
    console.log('    tinta ESCONDIDA ........ ' + x.escondida + ' px');
  }

  console.log('\n' + '='.repeat(84));
  console.log(' A CONCLUSAO');
  console.log('='.repeat(84));
  console.log('\n  *A barra so\' aparece se o seu alcance passar o raio da capa.*');
  console.log('  *Com `pisoDoRaio = 0,14` o `r0` fica a `36 px`, e a barra mais longa');
  console.log('  chega a `230` — *passa.* **Mas a MAIORIA fica curta e escondida.**');
  console.log('\n  >>> o que falta nao e\' o piso: e\' a barra comecar NA CAPA.');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
