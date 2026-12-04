#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda do PISO, varios valores, uma corrida
 * file: sondas/o-piso-em-cinco-valores.mjs
 *
 * ===========================================================================
 * O CONFLITO, e ele e' real
 * ===========================================================================
 * *Duas medicoes minhas, em sentidos opostos:*
 *
 *     `PISO_DO_RAIO = 0,02` ... percurso da barra `62 -> 93` pontos  (bom)
 *     *mas* o nucleo do anel fica **CHEIO**, porque `r0 = 4,7 px`
 *
 *     o `radial` deles ....... `radius = unit * 0.21` -> **`101 px`**
 *     *o nucleo fica VAZIO, como a imagem do operador*
 *
 * ***O `piso` baixo da' mais percurso; o `piso` alto da' o nucleo vazio.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — e porque e' que pode
 * ===========================================================================
 * *O `PISO_DO_RAIO` e' uma constante de modulo, mas o **modulo** pode ser
 * importado com uma query diferente.* ***E' outro modulo, com o mesmo codigo.***
 *
 * *Por isso esta sonda:*
 *
 *   1. vai buscar o texto do `.mjs`
 *   2. troca o `PISO_DO_RAIO` no **texto**
 *   3. cria um `blob:` com esse texto
 *   4. importa-o — *e' um modulo novo, com o piso pedido*
 *
 * **Cinco valores, uma corrida, sem tocar no disco.** *E mede, para cada:*
 *
 *     a tinta total
 *     o raio onde a tinta comeca (*o nucleo*)
 *     o percurso da barra (*o maximo menos o minimo*)
 *     um PNG, para ver
 */
const FUNCAO = `
async (parametros) => {
  const { lado, cor, alturas, pisos } = parametros;

  // *o texto do modulo, como o servidor o serve*
  const texto = await fetch('./src/visualizador-desenho.mjs?bust=' + Date.now()).then((x) => x.text());

  const r = [];
  for (const piso of pisos) {
    // *trocar a constante no TEXTO*
    const alvo = texto.match(/export const PISO_DO_RAIO = [\\d.]+;/);
    if (!alvo) return { erro: 'nao achei o PISO_DO_RAIO no texto' };
    const novo = texto.replace(alvo[0], 'export const PISO_DO_RAIO = ' + piso + ';');

    // *blob -> import*
    const url = URL.createObjectURL(new Blob([novo], { type: 'text/javascript' }));
    let mod;
    try { mod = await import(url); }
    catch (e) { r.push({ piso, erro: String(e && e.message) }); URL.revokeObjectURL(url); continue; }
    URL.revokeObjectURL(url);

    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    let erro = null;
    try {
      mod.desenhar(ctx, {
        alturas, largura: lado, altura: lado,
        forma: 'barras', estilo: 'circular', fase: 0, cor,
        tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
      });
    } catch (e) { erro = String(e && e.message); }

    const img = ctx.getImageData(0, 0, lado, lado);
    const px = img.data;
    const cx = lado / 2, cy = lado / 2;

    const porRaio = new Array(lado / 2).fill(0);
    let tinta = 0, raioMax = 0;
    for (let y = 0; y < lado; y++) {
      for (let x = 0; x < lado; x++) {
        const i = (y * lado + x) * 4;
        if (px[i + 3] <= 32) continue;
        tinta++;
        const d = Math.floor(Math.hypot(x - cx, y - cy));
        if (d < porRaio.length) porRaio[d]++;
        if (d > raioMax) raioMax = d;
      }
    }

    // *o nucleo: o raio ate' onde a tinta e' densa*
    const maxPorRaio = Math.max(...porRaio);
    let raioDoNucleo = 0;
    for (let d = 0; d < porRaio.length; d++) {
      if (porRaio[d] > maxPorRaio * 0.15) raioDoNucleo = d;
    }

    // *o percurso: o raio minimo com tinta significativa*
    let raioMinimo = porRaio.length;
    for (let d = 0; d < porRaio.length; d++) {
      if (porRaio[d] > 0) { raioMinimo = d; break; }
    }

    let g = null;
    try { g = mod.geometriaDoAnel(lado, lado, alturas.length); } catch (e) { /* ignora */ }

    r.push({
      piso,
      erro,
      tinta,
      raioDoNucleo,
      raioMinimo,
      raioMax,
      percurso: raioMax - raioMinimo,
      r0: g ? +g.r0.toFixed(1) : null,
      curso: g ? +g.curso.toFixed(1) : null,
      png: c.toDataURL('image/png'),
    });
    c.remove();
  }

  return r;
}
`;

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
  const LADO = 480, N = 48;

  const fs = await import('node:fs');
  const path = await import('node:path');
  const SAIDA = path.resolve(process.cwd(), 'backups', 'analise-visual');
  fs.mkdirSync(SAIDA, { recursive: true });

  console.log('='.repeat(84));
  console.log(' O PISO EM CINCO VALORES — uma corrida, sem mexer no disco');
  console.log('='.repeat(84));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alturas = Array.from({ length: N }, (_, k) => {
    const p = k / N;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  const pisos = [0.02, 0.08, 0.14, 0.21, 0.28];
  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, cor: '#ff00ff', alturas, pisos })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 120000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }
  if (!Array.isArray(v)) { console.log('  [erro] resposta inesperada'); return; }

  console.log('\n  %-7s %8s %10s %10s %10s %8s %8s'
    .replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'piso'.padEnd(7) + 'tinta'.padStart(8) + 'r0'.padStart(10)
    + 'nucleo'.padStart(10) + 'percurso'.padStart(10) + 'curso'.padStart(8)
    + 'raioMax'.padStart(9));
  console.log('  ' + '-'.repeat(70));

  for (const x of v) {
    if (x.erro) { console.log('  ' + String(x.piso).padEnd(7) + 'ERRO: ' + x.erro); continue; }
    fs.writeFileSync(path.join(SAIDA, 'PISO-' + String(x.piso).replace('.', '-') + '.png'),
      Buffer.from(x.png.split(',')[1], 'base64'));
    console.log('  ' + String(x.piso).padEnd(7)
      + String(x.tinta).padStart(8)
      + String(x.r0).padStart(10)
      + String(x.raioDoNucleo + ' px').padStart(10)
      + String(x.percurso + ' px').padStart(10)
      + String(x.curso).padStart(8)
      + String(x.raioMax + ' px').padStart(9));
  }

  console.log('\n' + '='.repeat(84));
  console.log(' A REFERENCIA');
  console.log('='.repeat(84));
  console.log('\n  o `radial` deles: `radius = unit * 0.21`  ->  num canvas de 480,');
  console.log('  as barras nascem a `101 px` do centro.');
  console.log('\n  Os prints estao em: ' + SAIDA);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
