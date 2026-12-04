/**
 * language: JavaScript (ESM) — os SEIS modos, desenhados e gravados
 * file: sondas/os-seis-modos-em-png.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA EXISTE
 * ===========================================================================
 * *Os seis modos foram **medidos** (tinta, gradientes, traços) — e nao vistos.*
 *
 * ***E nesta sessao a medicao ja mentiu varias vezes:*** *contou tracos que nao
 * eram barras, chamou «parado» a um relogio que dava a volta, e disse `0`
 * gradientes a um desenho que tinha um radial.*
 *
 * > ### ***«Uma tabela diz o que se desenhou. *So' a imagem diz o que se ve'.»***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * *Desenha os seis modos num canvas de `475`, **com a capa simulada** (um
 * circulo escuro no centro, do tamanho do aro), e grava um PNG de cada.*
 *
 * *A capa simulada e' o que o app faz: o canvas desenha por baixo e a `<img>`
 * tapa o miolo. Sem ela, o `normal|barras` parece ter `103.957 px` — *quando
 * `31.082` deles estao debaixo da capa.*
 */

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
  const { caso } = parametros;
  const LADO = 475;
  const des = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());

  const c = document.createElement('canvas');
  c.width = LADO; c.height = LADO;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  // *o fundo da app*
  ctx.fillStyle = '#2a0d1c';
  ctx.fillRect(0, 0, LADO, LADO);

  const alturas = Array.from({ length: 48 }, (_, k) => {
    const p = k / 48;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  des.desenhar(ctx, {
    alturas, largura: LADO, altura: LADO,
    forma: caso.forma, estilo: caso.estilo, fase: 0.4, cor: '#ffd200',
    tocando: 1, continuo: caso.modo === 'continuo',
    batida: 0.3, bater: 0.4, limpar: false, ladoDoAro: 261, corte: 'serra',
  });

  // a capa simulada - o que a tag img faz no app
  const raio = 261 / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(LADO / 2, LADO / 2, raio, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = '#4d1c36';
  ctx.fillRect(0, 0, LADO, LADO);
  // *uma marca, para se ver que e' uma capa*
  ctx.fillStyle = '#8a5480';
  ctx.fillRect(LADO / 2 - 60, LADO / 2 - 14, 120, 28);
  ctx.restore();

  return c.toDataURL('image/png');
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';
  const fs = await import('node:fs');
  const path = await import('node:path');
  const SAIDA = path.resolve(process.cwd(), 'backups', 'analise-visual', 'SEIS');
  fs.mkdirSync(SAIDA, { recursive: true });

  console.log('='.repeat(76));
  console.log(' OS SEIS MODOS EM PNG — com a capa simulada');
  console.log('='.repeat(76));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const casos = [
    { nome: '1-circular-barras', estilo: 'circular', forma: 'barras', modo: 'continuo' },
    { nome: '2-circular-onda', estilo: 'circular', forma: 'onda', modo: 'continuo' },
    { nome: '3-normal-barras', estilo: 'normal', forma: 'barras', modo: 'continuo' },
    { nome: '4-normal-onda', estilo: 'normal', forma: 'onda', modo: 'continuo' },
    { nome: '5-curva-barras', estilo: 'curva', forma: 'barras', modo: 'espelhado' },
    { nome: '6-curva-onda', estilo: 'curva', forma: 'onda', modo: 'espelhado' },
  ];

  for (const caso of casos) {
    const expr = `(${FUNCAO})(${JSON.stringify({ caso })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
    });
    const dataUrl = r.result.value;
    if (!dataUrl || typeof dataUrl !== 'string') {
      console.log('  ' + caso.nome + ': [falhou] ' + JSON.stringify(r.result).slice(0, 120));
      continue;
    }
    const base64 = dataUrl.split(',')[1];
    const buf = Buffer.from(base64, 'base64');
    fs.writeFileSync(path.join(SAIDA, caso.nome + '.png'), buf);
    console.log('  ' + caso.nome.padEnd(20) + buf.length + ' bytes');
  }

  console.log('\n  prints em: backups/analise-visual/SEIS/');
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
