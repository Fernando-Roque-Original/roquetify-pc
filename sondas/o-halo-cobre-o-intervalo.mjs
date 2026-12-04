#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda do CONTRASTE entre a barra e o fundo
 * file: sondas/o-halo-cobre-o-intervalo.mjs
 *
 * ===========================================================================
 * O QUE A SONDA ANTERIOR REVELOU
 * ===========================================================================
 *     n = 48 ....... `19.499` px · `144` de `144` sectores com tinta
 *     n = 76 ....... `28.306` px · `144` de `144` sectores com tinta
 *
 * ***Mais barras dao mais tinta — e nenhum sector vazio nos dois casos.***
 *
 * > ### ***"O anel ja' esta' cheio com 48. *Acrescentar barras nao enche
 * > ### nada: afinam cada traco dentro do mesmo espaco."***
 *
 * ===========================================================================
 * O QUE **REALMENTE** FALTA, e as imagens do operador di-lo
 * ===========================================================================
 * *Nas imagens dele VE-SE O FUNDO entre as barras.* **Aqui nao.**
 *
 *     a barra ....... `larguraFita` = `passo * 0,70`
 *     o halo ........ `larguraFita * 3,6` no bloom, preso ao `tetoDoHalo`
 *     o tecto ....... `passo`
 *
 * ***O halo chega a `passo` — e o `passo` E' o intervalo todo.*** *Logo o
 * brilho tapa o fundo entre uma barra e a seguinte.*
 *
 * **O que falta nao e' CONTAGEM: e' CONTRASTE.**
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * Ao longo de um circulo, a **opacidade** do desenho:
 *
 *     - quantos graus sao FORTES (`alfa > 200`)
 *     - quantos sao FRACOS (`32 < alfa <= 200`)   <- *o halo*
 *     - quantos sao VAZIOS (`alfa <= 32`)          <- *o fundo que se ve*
 *
 * *A proporcao fortes / fracos / vazios e' o CONTRASTE.*
 *
 * *E compara com a imagem do operador, onde ha' **vazios**.*
 */
const FUNCAO = `
async (parametros) => {
  const { lado, alturas, cor } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());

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

  // *Amostrar 360 graus, a meia altura do curso da barra (o meio do caminho).*
  const m = mod.geometriaDoAnel(lado, lado, alturas.length);
  const raioDaAmostra = m.r0 + m.curso * 0.5;

  let fortes = 0, fracos = 0, vazios = 0;
  const amostras = [];
  for (let g = 0; g < 360; g++) {
    const a = (g * Math.PI) / 180 - Math.PI / 2;
    const x = Math.round(cx + Math.cos(a) * raioDaAmostra);
    const y = Math.round(cy + Math.sin(a) * raioDaAmostra);
    const alfa = (x >= 0 && y >= 0 && x < lado && y < lado)
      ? px[(y * lado + x) * 4 + 3] : 0;
    amostras.push(alfa);
    if (alfa > 200) fortes++;
    else if (alfa > 32) fracos++;
    else vazios++;
  }

  // *E o MINIMO ao longo do circulo — se nunca desce, o halo tapa tudo.*
  const minimo = Math.min(...amostras);
  const maximo = Math.max(...amostras);

  return {
    raioDaAmostra: Math.round(raioDaAmostra),
    fortes, fracos, vazios,
    minimo, maximo,
    amostras,
  };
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
  const LADO = 480;

  console.log('='.repeat(80));
  console.log(' O HALO COBRE O INTERVALO? — a opacidade ao longo do circulo');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alturas = Array.from({ length: 48 }, (_, i) => 0.25 + 0.65 * Math.abs(Math.sin(i * 0.7)));

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, alturas, cor: '#ff00ff' })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  console.log('\n  raio da amostra: ' + v.raioDaAmostra + ' px (meio do curso da barra)');
  console.log();
  console.log('    FORTES  (alfa > 200) ... ' + String(v.fortes).padStart(3) + ' de 360 graus  '
    + (100 * v.fortes / 360).toFixed(0) + ' %   <- a barra solida');
  console.log('    FRACOS  (32..200) ..... ' + String(v.fracos).padStart(3) + ' de 360 graus  '
    + (100 * v.fracos / 360).toFixed(0) + ' %   <- o halo');
  console.log('    VAZIOS  (<= 32) ....... ' + String(v.vazios).padStart(3) + ' de 360 graus  '
    + (100 * v.vazios / 360).toFixed(0) + ' %   <- o fundo que se ve');
  console.log();
  console.log('    alfa minimo ........... ' + v.minimo);
  console.log('    alfa maximo ........... ' + v.maximo);

  console.log('\n' + '='.repeat(80));
  console.log(' VEREDITO');
  console.log('='.repeat(80));

  if (v.vazios === 0) {
    console.log('\n  >>> O FUNDO NAO SE VE EM LADO NENHUM.');
    console.log('      *O halo cobre o circulo inteiro — *e por isso o anel se le');
    console.log('      como uma ORLA CONTINUA e nao como barras.*');
    console.log('\n  ***E o que o operador pediu — «que lembrem apps de musica» —');
    console.log('  pede o contrario: barras separadas, com o fundo a ver-se.***');
  } else if (v.vazios < 36) {
    console.log('\n  >>> O fundo ve-se em ' + (100 * v.vazios / 360).toFixed(0)
      + ' % do circulo. *Pouco.*');
  } else {
    console.log('\n  >>> O fundo ve-se em ' + (100 * v.vazios / 360).toFixed(0)
      + ' % do circulo. *As barras leem-se separadas.*');
  }

  // *o grafico ASCII dos 360 graus*
  console.log('\n  --- a opacidade ao longo do anel (cada coluna = 5 graus) ---');
  let linha = '  ';
  for (let g = 0; g < 360; g += 5) {
    const a = v.amostras[g];
    linha += a > 200 ? '#' : (a > 32 ? '+' : '.');
  }
  console.log(linha);
  console.log('  (# barra solida   + halo   . fundo)');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
