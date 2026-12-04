#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de REGRESSAO do piso
 * file: sondas/os-tres-desenhos-com-o-piso-novo.mjs
 *
 * ===========================================================================
 * O QUE O `PISO_DO_RAIO` DECIDE, e sao TRES desenhos
 * ===========================================================================
 * *Li os sete sitios que o leem. Sao tres desenhos diferentes:*
 *
 *     `circular` (o anel) ... `r0` = `PISO * meioEfetivo + ...`
 *     `curva` ............... L2179 e L2601
 *     `squiggle` (a onda) ... L3241 e L3670
 *
 * **Baixei-o de `0,35` para `0,02`.** *Medi o anel — percurso `62 -> 93`
 * pontos, uma vitoria.*
 *
 * ***Mas os outros dois tambem mudaram, e nao os medi.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * Desenha **os tres** com o mesmo sinal e mede o que cada um precisa:
 *
 *     `circular` ... a tinta e o percurso do raio  (*ja' medido: 93 pontos*)
 *     `curva` ...... a tinta do painel, e se ela TOCA o disco
 *     `normal|onda`  a tinta da onda, e se ela SAI do canvas
 *
 * *E compara com os numeros que a documentacao da sessao ja' fixou:*
 *
 *     `curva|barras|espelhado` ..... esperado ~31.577
 *     `curva|barras|continuo` ...... esperado ~84.690
 *     `normal|onda|continuo` ....... esperado ~93.208
 *
 * ***Um numero que cai e' uma regressao; um que sobe pode ser melhoria.***
 * *Mas os dois tem de ser olhados.*
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = `
async (parametros) => {
  const { lado, alturas, casos, cor } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = [];

  for (const caso of casos) {
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    mod.desenhar(ctx, {
      alturas, largura: lado, altura: lado,
      forma: caso.forma, estilo: caso.estilo, fase: 0, cor,
      tocando: 1, continuo: caso.modo === 'continuo',
      batida: 0, bater: 0, limpar: true,
    });

    const img = ctx.getImageData(0, 0, lado, lado);
    const px = img.data;
    let tinta = 0;
    let minX = lado, maxX = 0, minY = lado, maxY = 0;

    for (let y = 0; y < lado; y++) {
      for (let x = 0; x < lado; x++) {
        const i = (y * lado + x) * 4;
        if (px[i + 3] <= 32) continue;
        tinta++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }

    // *toca a borda do canvas?*
    const tocaBorda = tinta > 0 && (minX <= 1 || minY <= 1 || maxX >= lado - 2 || maxY >= lado - 2);

    r.push({
      nome: caso.nome,
      tinta,
      caixa: tinta ? { x0: minX, x1: maxX, y0: minY, y1: maxY } : null,
      tocaBorda,
    });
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

  console.log('='.repeat(84));
  console.log(' OS TRES DESENHOS COM O PISO NOVO (0,02) — a regressao que eu avisei');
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

  const casos = [
    { nome: 'circular|barras', estilo: 'circular', forma: 'barras', modo: 'continuo' },
    { nome: 'circular|onda', estilo: 'circular', forma: 'onda', modo: 'continuo' },
    { nome: 'curva|barras|esp', estilo: 'curva', forma: 'barras', modo: 'espelhado' },
    { nome: 'curva|barras|cont', estilo: 'curva', forma: 'barras', modo: 'continuo' },
    { nome: 'curva|onda|esp', estilo: 'curva', forma: 'onda', modo: 'espelhado' },
    { nome: 'normal|onda|cont', estilo: 'normal', forma: 'onda', modo: 'continuo' },
    { nome: 'normal|onda|esp', estilo: 'normal', forma: 'onda', modo: 'espelhado' },
  ];

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, alturas, casos, cor: '#ff00ff' })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  // *os numeros de referencia da documentacao desta sessao*
  const ESPERADO = {
    'curva|barras|esp': 31577,
    'curva|barras|cont': 84690,
    'normal|onda|cont': 93208,
  };

  console.log('\n  %-22s %10s %10s %8s %s'
    .replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'caso'.padEnd(22) + 'tinta'.padStart(10)
    + 'esperado'.padStart(10) + 'dif'.padStart(8) + '   caixa / borda');
  console.log('  ' + '-'.repeat(80));

  let regressoes = 0;
  for (const x of v) {
    const esp = ESPERADO[x.nome];
    const dif = esp ? Math.round(100 * (x.tinta - esp) / esp) : null;
    if (esp && Math.abs(dif) > 40) regressoes++;
    const caixa = x.caixa
      ? `x ${x.caixa.x0}..${x.caixa.x1} y ${x.caixa.y0}..${x.caixa.y1}`
      : 'sem tinta';
    console.log('  ' + x.nome.padEnd(22)
      + String(x.tinta).padStart(10)
      + String(esp ?? '—').padStart(10)
      + String(dif === null ? '—' : (dif > 0 ? '+' : '') + dif + ' %').padStart(8)
      + '   ' + caixa
      + (x.tocaBorda ? '  <<< TOCA A BORDA' : ''));
  }

  console.log('\n' + '='.repeat(84));
  console.log(' VEREDITO');
  console.log('='.repeat(84));
  console.log('  casos com desvio acima de 40 % do esperado ... ' + regressoes);

  const colados = v.filter((x) => x.tocaBorda);
  if (colados.length) {
    console.log('\n  casos que TOCAM a borda do canvas:');
    for (const x of colados) console.log('    ' + x.nome);
  }

  const vazios = v.filter((x) => !x.tinta);
  if (vazios.length) {
    console.log('\n  casos SEM TINTA:');
    for (const x of vazios) console.log('    ' + x.nome);
  }

  if (!regressoes && !colados.length && !vazios.length) {
    console.log('\n  >>> Nenhuma regressao: os tres desenhos desenham, sem tocar a borda.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
