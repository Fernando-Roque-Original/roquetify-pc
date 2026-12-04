#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — o ESTADO dos outros modos, medido
 * file: sondas/os-outros-modos-de-agora.mjs
 *
 * ===========================================================================
 * O QUE FALTA — o (5) do goal
 * ===========================================================================
 * *Toda a sessao foi o `circular|barras`.* ***O `normal`, o `curva` e o
 * `circular|onda` nao foram tocados.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE — os tres, e o que cada um tem e nao tem
 * ===========================================================================
 * *Para cada um:*
 *
 *     a tinta, e quanta esta FORA da capa (a que se ve)
 *     o `lineWidth` dos tracos (o halo desenha? a que largura?)
 *     a cor: esta dentro do tema?
 *     o perfil: ha gradiente por traco?
 *
 * *E compara com o `circular|barras`, que ja' esta' feito — *a referencia do
 * que se quer chegar.*
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const pag = lista.filter((t) => t.type === 'page');
  const alvo = pag.find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173')) || pag[0];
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
  });
  return { ws, enviar, alvo };
}

const FUNCAO = `
async (parametros) => {
  // A GUARDA: se a pagina esta' oculta, o requestAnimationFrame esta'
  // suspenso e o canvas mostra o ULTIMO quadro. Medir seria medir o passado.
  // (Sem backticks neste comentario: ele vive DENTRO de uma template string.)
  if (document.hidden === true) {
    return { erro: 'JANELA OCULTA - a sonda recusa medir. Traga a janela para a frente.' };
  }
  const { casos } = parametros;
  const des = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = [];

  const alturas = Array.from({ length: 48 }, (_, k) => {
    const p = k / 48;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  const LADO = 475;
  const RAIO_DA_CAPA = 265 / 2;

  for (const caso of casos) {
    const c = document.createElement('canvas');
    c.width = LADO; c.height = LADO;
    const real = c.getContext('2d', { willReadFrequently: true });

    // *espiao: as larguras e se ha' gradiente*
    const larguras = new Map();
    let gradientes = 0;
    let perfis = 0;
    const espiao = new Proxy(real, {
      get(alvo, prop) {
        if (prop === 'stroke') {
          return () => {
            const k = alvo.lineWidth.toFixed(1);
            larguras.set(k, (larguras.get(k) || 0) + 1);
            return alvo.stroke();
          };
        }
        // OS TRES TIPOS DE GRADIENTE.
        // A primeira versao desta sonda so contava DOIS - e o curva|onda
        // usa o RADIAL, entao ela dizia 0 para um desenho que ja tinha perfil.
        // > Um instrumento que nao conhece o que se desenha mente com toda a
        // > confianca.
        if (prop === 'createLinearGradient' || prop === 'createConicGradient'
          || prop === 'createRadialGradient') {
          return (...a) => { gradientes++; return alvo[prop](...a); };
        }
        const v = alvo[prop];
        if (typeof v === 'function') return v.bind(alvo);
        return v;
      },
      set(alvo, prop, val) { alvo[prop] = val; return true; },
    });

    try {
      des.desenhar(espiao, {
        alturas, largura: LADO, altura: LADO,
        forma: caso.forma, estilo: caso.estilo, fase: 0, cor: '#ff00ff',
        tocando: 1, continuo: caso.modo === 'continuo',
        batida: 0, bater: 0, limpar: true, ladoDoAro: 265, corte: 'serra',
      });
    } catch (e) {
      r.push({ nome: caso.nome, erro: String(e && e.message) });
      c.remove();
      continue;
    }

    const img = real.getImageData(0, 0, LADO, LADO);
    const px = img.data;
    const cx = LADO / 2, cy = LADO / 2;
    let tinta = 0, fora = 0;
    for (let y = 0; y < LADO; y++) {
      for (let x = 0; x < LADO; x++) {
        if (px[(y * LADO + x) * 4 + 3] <= 32) continue;
        tinta++;
        if (Math.hypot(x - cx, y - cy) > RAIO_DA_CAPA) fora++;
      }
    }

    r.push({
      nome: caso.nome,
      tinta, fora,
      larguras: [...larguras.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4),
      gradientes,
    });
    c.remove();
  }

  return r;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(84));
  console.log(' OS OUTROS MODOS DE AGORA — o que cada um tem');
  console.log('='.repeat(84));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const casos = [
    { nome: 'circular|barras (feito)', estilo: 'circular', forma: 'barras', modo: 'continuo' },
    { nome: 'circular|onda', estilo: 'circular', forma: 'onda', modo: 'continuo' },
    { nome: 'normal|barras', estilo: 'normal', forma: 'barras', modo: 'continuo' },
    { nome: 'normal|onda', estilo: 'normal', forma: 'onda', modo: 'continuo' },
    { nome: 'curva|barras', estilo: 'curva', forma: 'barras', modo: 'espelhado' },
    { nome: 'curva|onda', estilo: 'curva', forma: 'onda', modo: 'espelhado' },
  ];

  const expr = `(${FUNCAO})(${JSON.stringify({ casos })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!Array.isArray(v)) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 200));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  %-24s %9s %9s %9s %8s  %s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'caso'.padEnd(24) + 'tinta'.padStart(9) + 'fora'.padStart(9)
    + 'gradiente'.padStart(10) + 'tracos'.padStart(7) + '  as larguras');
  console.log('  ' + '-'.repeat(90));

  for (const x of v) {
    if (x.erro) { console.log('  ' + x.nome.padEnd(24) + 'ERRO: ' + x.erro); continue; }
    const total = x.larguras.reduce((a, c) => a + c[1], 0);
    console.log('  ' + x.nome.padEnd(24)
      + String(x.tinta).padStart(9)
      + String(x.fora).padStart(9)
      + String(x.gradientes).padStart(10)
      + String(total).padStart(7)
      + '  ' + JSON.stringify(x.larguras.map((l) => l[0])));
  }

  console.log('\n' + '='.repeat(84));
  console.log(' A LEITURA');
  console.log('='.repeat(84));
  console.log('\n  *A coluna `gradiente` conta os `createLinearGradient`/`ConicGradient`.*');
  console.log('  *O `circular|barras` usa um por barra (o perfil).*');
  console.log('  ***Se os outros derem `0`, eles nao tem perfil.***');

  const barra = v.find((x) => x.nome.includes('circular|barras'));
  if (barra) {
    console.log('\n  a referencia: `circular|barras` tem ' + barra.gradientes + ' gradientes.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
