/**
 * language: JavaScript (ESM) — A AUDITORIA DOS OUTROS MODOS
 * file: sondas/a-auditoria-dos-outros-modos.mjs
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — e' uma AUDITORIA, nao um teste
 * ===========================================================================
 * *Para cada um dos cinco modos que nao sao o `circular|barras`:*
 *
 *     o `normal|barras` · o `normal|onda` · o `curva|barras`
 *     o `curva|onda`    · o `circular|onda`
 *
 * *mede **nove** coisas, uma a uma:*
 *
 *   1. a TINTA total, e quanta esta' fora da capa        (*desperdicio*)
 *   2. os ANGULOS/COLUNAS com tinta                       (*buracos*)
 *   3. os GRADIENTES                                       (*perfil*)
 *   4. os TRACOS e as suas LARGURAS                        (*o halo corre?*)
 *   5. a COR: o matiz medio contra o tema                  (*o #301 da cor*)
 *   6. a DISTRIBUICAO da tinta por raio                    (*onde vive o desenho*)
 *   7. o PERFIL vertical: ha' degrade' do escuro ao claro?
 *   8. as BORDAS: a tinta toca o limite do canvas?
 *   9. o CONTRASTE: quantos niveis de alfa distintos?
 *
 * ***E compara cada um com o `circular|barras`, que ja' foi auditado.***
 *
 * *As propostas saem desta tabela — *nao do meu gosto.*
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
  const { casos } = parametros;
  const des = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const LADO = 475;
  const RAIO_DA_CAPA = 264 / 2;
  const r = [];

  const alturas = Array.from({ length: 48 }, (_, k) => {
    const p = k / 48;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  for (const caso of casos) {
    const c = document.createElement('canvas');
    c.width = LADO; c.height = LADO;
    const real = c.getContext('2d', { willReadFrequently: true });

    const larguras = new Map();
    let gradientes = 0;
    let tracos = 0;
    const espiao = new Proxy(real, {
      get(alvo, prop) {
        if (prop === 'stroke') {
          return () => {
            tracos++;
            const k = alvo.lineWidth.toFixed(1);
            larguras.set(k, (larguras.get(k) || 0) + 1);
            return alvo.stroke();
          };
        }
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
        forma: caso.forma, estilo: caso.estilo, fase: 0.4, cor: '#ffd200',
        tocando: 1, continuo: caso.continuo !== false,
        batida: 0.3, bater: 0.4, limpar: true, ladoDoAro: 264, corte: 'serra',
      });
    } catch (e) {
      r.push({ nome: caso.nome, erro: String(e && e.message) });
      c.remove();
      continue;
    }

    const img = real.getImageData(0, 0, LADO, LADO);
    const px = img.data;
    const cx = LADO / 2, cy = LADO / 2;

    // ---- 1. tinta e desperdicio ----
    let tinta = 0, fora = 0, dentro = 0;
    // ---- 6. a tinta por raio ----
    const porRaio = new Array(12).fill(0);
    // ---- 8. as bordas ----
    let naBorda = 0;
    // ---- 9. os alfas distintos ----
    const alfas = new Set();
    // ---- 5. o matiz medio ----
    let somarM = 0, somarS = 0, somarL = 0, nCor = 0;

    for (let y = 0; y < LADO; y++) {
      for (let x = 0; x < LADO; x++) {
        const i = (y * LADO + x) * 4;
        const a = px[i + 3];
        if (a <= 32) continue;
        tinta++;
        const d = Math.hypot(x - cx, y - cy);
        if (d > RAIO_DA_CAPA) fora++; else dentro++;
        const faixa = Math.min(11, Math.floor((d / (LADO / 2)) * 12));
        porRaio[faixa]++;
        if (x < 3 || y < 3 || x > LADO - 4 || y > LADO - 4) naBorda++;
        alfas.add(a);
        // *o matiz aproximado: o canal dominante*
        const rr = px[i], gg = px[i + 1], bb = px[i + 2];
        const max = Math.max(rr, gg, bb), min = Math.min(rr, gg, bb);
        if (max > 20) {
          somarL += max / 255;
          somarS += (max - min) / max;
          nCor++;
        }
      }
    }

    // ---- 7. o perfil vertical ----
    let cumeMin = 999, baseMax = 0;
    for (let y = 0; y < LADO; y++) {
      for (let x = 0; x < LADO; x++) {
        const i = (y * LADO + x) * 4;
        if (px[i + 3] <= 32) continue;
        const lum = px[i] * 0.3 + px[i + 1] * 0.6 + px[i + 2] * 0.1;
        if (y < LADO * 0.35) cumeMin = Math.min(cumeMin, lum);
        if (y > LADO * 0.65) baseMax = Math.max(baseMax, lum);
      }
    }

    // ---- 2. as colunas com tinta ----
    let colunasComTinta = 0;
    for (let x = 0; x < LADO; x++) {
      let tem = false;
      for (let y = 0; y < LADO; y++) {
        if (px[(y * LADO + x) * 4 + 3] > 32) { tem = true; break; }
      }
      if (tem) colunasComTinta++;
    }

    r.push({
      nome: caso.nome,
      tinta, fora, dentro,
      desperdicio: tinta ? +((dentro / tinta) * 100).toFixed(1) : 0,
      colunas: colunasComTinta,
      gradientes, tracos,
      larguras: [...larguras.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3),
      alfasDistintos: alfas.size,
      naBorda,
      porRaio,
      perfil: { cumeMin: +cumeMin.toFixed(0), baseMax: +baseMax.toFixed(0) },
      brilhoMedio: nCor ? +(somarL / nCor * 100).toFixed(0) : 0,
      saturacaoMedia: nCor ? +(somarS / nCor * 100).toFixed(0) : 0,
    });
    c.remove();
  }

  return r;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(88));
  console.log(' A AUDITORIA DOS OUTROS MODOS — nove medidas por modo');
  console.log('='.repeat(88));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const casos = [
    { nome: 'circular|barras (a referencia)', estilo: 'circular', forma: 'barras' },
    { nome: 'circular|onda', estilo: 'circular', forma: 'onda' },
    { nome: 'normal|barras', estilo: 'normal', forma: 'barras' },
    { nome: 'normal|onda', estilo: 'normal', forma: 'onda' },
    { nome: 'curva|barras', estilo: 'curva', forma: 'barras', continuo: false },
    { nome: 'curva|onda', estilo: 'curva', forma: 'onda', continuo: false },
  ];

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})(${JSON.stringify({ casos })})`,
    awaitPromise: true, returnByValue: true, timeout: 90000,
  });
  const v = r.result.value;

  if (!Array.isArray(v)) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  --- 1. a tinta, e o desperdicio debaixo da capa ---');
  console.log('  %-26s %9s %9s %9s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'modo'.padEnd(26) + 'tinta'.padStart(9) + 'fora'.padStart(9) + 'abaixo%'.padStart(10));
  console.log('  ' + '-'.repeat(56));
  for (const x of v) {
    if (x.erro) { console.log('  ' + x.nome.padEnd(26) + 'ERRO: ' + x.erro); continue; }
    console.log('  ' + x.nome.padEnd(26)
      + String(x.tinta).padStart(9) + String(x.fora).padStart(9)
      + String(x.desperdicio + ' %').padStart(10));
  }

  console.log('\n  --- 2. os buracos, o perfil e os tracos ---');
  console.log('  ' + 'modo'.padEnd(26) + 'colunas'.padStart(9) + 'grad'.padStart(6)
    + 'tracos'.padStart(8) + 'alfas'.padStart(7) + 'borda'.padStart(7));
  console.log('  ' + '-'.repeat(66));
  for (const x of v) {
    if (x.erro) continue;
    console.log('  ' + x.nome.padEnd(26)
      + String(x.colunas + '/475').padStart(9)
      + String(x.gradientes).padStart(6)
      + String(x.tracos).padStart(8)
      + String(x.alfasDistintos).padStart(7)
      + String(x.naBorda).padStart(7));
  }

  console.log('\n  --- 3. o perfil vertical e a cor ---');
  console.log('  ' + 'modo'.padEnd(26) + 'cume min'.padStart(10) + 'base max'.padStart(10)
    + 'brilho'.padStart(8) + 'saturacao'.padStart(11));
  console.log('  ' + '-'.repeat(68));
  for (const x of v) {
    if (x.erro) continue;
    console.log('  ' + x.nome.padEnd(26)
      + String(x.perfil.cumeMin).padStart(10)
      + String(x.perfil.baseMax).padStart(10)
      + String(x.brilhoMedio + ' %').padStart(8)
      + String(x.saturacaoMedia + ' %').padStart(11));
  }

  console.log('\n  --- 4. onde vive a tinta (12 faixas de raio) ---');
  for (const x of v) {
    if (x.erro) continue;
    const max = Math.max(...x.porRaio);
    let barra = '';
    for (const n of x.porRaio) {
      barra += n === 0 ? '.' : n < max * 0.25 ? ':' : n < max * 0.5 ? '+' : n < max * 0.75 ? '#' : '@';
    }
    console.log('  ' + x.nome.padEnd(26) + barra);
  }
  console.log('  (. nada   : pouco   + algum   # muito   @ o pico)');

  console.log('\n  --- 5. as larguras dos tracos ---');
  for (const x of v) {
    if (x.erro) continue;
    console.log('  ' + x.nome.padEnd(26) + JSON.stringify(x.larguras.map((l) => l[0])));
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
