/**
 * language: JavaScript (ESM) — a cunha NA VITRINE, com a capa verdadeira
 * file: sondas/a-cunha-na-vitrine.mjs
 *
 * ===========================================================================
 * O ERRO QUE ESTA SONDA EVITA
 * ===========================================================================
 * *A cunha foi medida tres vezes — **sempre no canvas isolado**, com uma capa
 * simulada e um sinal sintetico:*
 *
 *     `a-cunha-do-anel-medida.mjs` .... **9,1 %**
 *     `a-cunha-com-o-sinal-real.mjs` .. **7,8 %**  (*com o sinal do app*)
 *
 * ***Mas o operador nao ve o canvas: ve a vitrine, com a `<img>` da capa por
 * cima.***
 *
 * > ### ***«Medi o canvas e chamei-lhe o desenho. *E' o erro do `ANEL-montanha.png`
 * > ### outra vez.»***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — a silhueta VISTA
 * ===========================================================================
 * *Le^ os pixels da vitrine (o canvas + a capa ja' compostos), e mede:*
 *
 *     para cada um dos `720` angulos, o raio da ULTIMA tinta (a silhueta)
 *     a irregularidade dessa silhueta
 *
 * *E compara com a irregularidade do desenho cru (`7,8 %`).*
 *
 * ***Se a silhueta vista for mais regular que o desenho, a capa esta' a
 * esconder a cunha.***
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
async () => {
  // A GUARDA: se a pagina esta' oculta, o requestAnimationFrame esta'
  // suspenso e o canvas mostra o ULTIMO quadro. Medir seria medir o passado.
  // (Sem backticks neste comentario: ele vive DENTRO de uma template string.)
  if (document.hidden === true) {
    return { erro: 'JANELA OCULTA - a sonda recusa medir. Traga a janela para a frente.' };
  }
  const r = { passos: [] };
  const dizer = (m) => r.passos.push(m);

  const canvas = document.querySelector('#vitrine-visualizador');
  const aro = document.querySelector('.vitrine-capa-aro');
  if (!canvas) { r.erro = 'sem canvas'; return r; }

  dizer('canvas ....... ' + canvas.width + 'x' + canvas.height);
  dizer('aro .......... ' + (aro ? Math.round(aro.getBoundingClientRect().width) + ' px' : 'ausente'));

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = img.data;
  const W = canvas.width, H = canvas.height;
  const cx = W / 2, cy = H / 2;

  // *para cada angulo, o raio da ULTIMA tinta*
  const ANGULOS = 720;
  const raios = [];
  for (let k = 0; k < ANGULOS; k++) {
    const a = (k / ANGULOS) * Math.PI * 2;
    let ultimo = 0;
    for (let rr = 4; rr < Math.min(W, H) / 2; rr += 1) {
      const x = Math.round(cx + Math.cos(a) * rr);
      const y = Math.round(cy + Math.sin(a) * rr);
      if (x < 0 || y < 0 || x >= W || y >= H) break;
      if (px[(y * W + x) * 4 + 3] > 32) ultimo = rr;
    }
    raios.push(ultimo);
  }

  const comTinta = raios.filter((v) => v > 0);
  if (!comTinta.length) {
    dizer('*** nenhuma tinta no canvas ***');
    r.irregularidade = null;
    return r;
  }

  const min = Math.min(...comTinta);
  const max = Math.max(...comTinta);
  const media = comTinta.reduce((a, c) => a + c, 0) / comTinta.length;
  const desvioMedio = comTinta.reduce((a, c) => a + Math.abs(c - media), 0) / comTinta.length;

  dizer('');
  dizer('a silhueta VISTA:');
  dizer('  o raio mais curto .... ' + min + ' px');
  dizer('  o raio medio ......... ' + media.toFixed(1) + ' px');
  dizer('  o raio mais longo .... ' + max + ' px');
  dizer('  a amplitude .......... ' + (max - min) + ' px');
  dizer('  a IRREGULARIDADE ..... ' + (desvioMedio / media * 100).toFixed(1) + ' %');
  dizer('  angulos com tinta .... ' + comTinta.length + ' de ' + ANGULOS);

  r.irregularidade = +(desvioMedio / media * 100).toFixed(1);
  r.amplitude = max - min;
  r.raioMedio = +media.toFixed(1);
  return r;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(78));
  console.log(' A CUNHA NA VITRINE — a silhueta que o operador VE');
  console.log('='.repeat(78));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log();
  for (const p of v.passos) console.log('  ' + p);

  console.log('\n' + '='.repeat(78));
  console.log(' A COMPARACAO');
  console.log('='.repeat(78));
  console.log('\n  a cunha do DESENHO CRU .. 7,8 %   (o canvas isolado, sinal real)');
  console.log('  a cunha VISTA ........... ' + (v.irregularidade === null ? 'sem tinta' : v.irregularidade + ' %'));

  if (v.irregularidade !== null) {
    console.log('');
    if (v.irregularidade < 4) {
      console.log('  >>> A silhueta VISTA e bem mais regular que o desenho cru.');
      console.log('      *A capa e a composicao estao a esconder a cunha.*');
    } else {
      console.log('  >>> A cunha VE-SE na vitrine.');
      console.log('      *A silhueta varia ' + v.amplitude + ' px num raio de ' + v.raioMedio + '.*');
    }
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
