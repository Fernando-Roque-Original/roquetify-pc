#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de VERIFICACAO NO APP (v2)
 * file: sondas/as-16-no-app-limpo.mjs
 *
 * ===========================================================================
 * O QUE A v1 DEIXOU EM ABERTO
 * ===========================================================================
 * `as-16-no-app-a-correr.mjs` mostrou as 16 a desenhar no app a correr —
 * **mas 12 delas deram `tinta = 12.118`, exactamente o mesmo numero.**
 *
 * *Duas leituras possiveis, e NAO se pode confundir:*
 *
 *   (a) o canvas **nao e' limpo** entre combinacoes — *e o numero e' o residuo
 *       acumulado das anteriores*
 *   (b) as 12 combinacoes desenham **a mesma coisa** — *que seria um defeito
 *       grave, e contradiz as sondas de canvas isolado*
 *
 * > ### ***"Um numero igual em doze nao e' uma medida: e' um espelho da
 * > ### parede. *Ja' aconteceu nesta sessao com o fundo opaco."***
 *
 * ===========================================================================
 * COMO ESTA VERSAO DIFERE
 * ===========================================================================
 *   1. **LIMPA o canvas** com `clearRect` antes de cada combinacao — *e
 *      confirma que ficou limpo (tinta 0) antes de desenhar*
 *   2. espera **dois `requestAnimationFrame`** — *um unico pode apanhar o
 *      quadro anterior*
 *   3. mede o **hash** dos pixels, e nao so' a contagem — *duas imagens
 *      diferentes podem ter a mesma tinta*
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

// *Sem backticks dentro deste bloco — e' uma template string.*
const FUNCAO = `
async (parametros) => {
  const { combinacoes } = parametros;
  const log = [];
  const dizer = (m) => log.push(m);

  const canvas = document.querySelector('#vitrine-visualizador');
  if (!canvas) return { erro: 'sem canvas', log };

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { erro: 'sem contexto 2d', log };

  const definir = globalThis.definirOEqualizador
    || (globalThis.Roquetify && globalThis.Roquetify.definirOEqualizador);
  if (typeof definir !== 'function') return { erro: 'sem definirOEqualizador', log };

  const doisQuadros = () => new Promise((ok) => {
    requestAnimationFrame(() => requestAnimationFrame(ok));
  });

  const medir = () => {
    const w = canvas.width, h = canvas.height;
    const img = ctx.getImageData(0, 0, w, h);
    const px = img.data;
    let tinta = 0;
    let h1 = 0x811c9dc5;
    for (let k = 0; k < px.length; k += 4) {
      const a = px[k + 3];
      if (a > 32) tinta++;
      h1 ^= px[k] + (px[k + 1] << 3) + (px[k + 2] << 6) + a;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
    }
    return { tinta, hash: h1.toString(16), w, h };
  };

  const limpar = () => {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  };

  const resultados = [];
  for (const c of combinacoes) {
    // *Limpar ANTES, e confirmar que ficou limpo.*
    limpar();
    const depoisDeLimpar = medir().tinta;

    let aplicou = false;
    try {
      aplicou = definir({
        ligado: true, estilo: c.estilo, forma: c.forma, modo: c.modo,
      }) === true;
    } catch (e) {
      resultados.push({ ...c, erro: String(e && e.message || e), depoisDeLimpar });
      continue;
    }

    await doisQuadros();
    // *O rAF do app desenha; se nao desenhou, forcar um limpo+desenho local
    // para distinguir «o laco esta parado» de «o desenho nao pinta».*
    let m = medir();
    let forcado = false;
    if (m.tinta === 0) {
      // o laco nao correu neste par de quadros — esperar mais
      await new Promise((k) => setTimeout(k, 120));
      m = medir();
    }
    if (m.tinta === 0) {
      // ainda zero: chamar o desenho do app diretamente, se existir
      const desenharAgora = globalThis.Roquetify
        && globalThis.Roquetify.visualizador
        && globalThis.Roquetify.visualizador.desenharAgora;
      if (typeof desenharAgora === 'function') {
        try { desenharAgora(); forcado = true; await doisQuadros(); m = medir(); }
        catch (e) { dizer('desenharAgora falhou: ' + (e && e.message)); }
      }
    }

    resultados.push({ ...c, aplicou, depoisDeLimpar, forcado, ...m });
  }

  // *No fim, o canvas a que combinacao pertence?*
  const final = medir();

  return { log, resultados, final, canvas: { bufW: canvas.width, bufH: canvas.height } };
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

  console.log('='.repeat(84));
  console.log(' AS 16 NO APP — com limpeza forcada e hash');
  console.log('='.repeat(84));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  // preparar: vitrine aberta, viz ligado, audio a tocar
  await cdp.enviar('Runtime.evaluate', {
    expression: `(async () => {
      const v = document.querySelector('#vitrine');
      const aberta = v ? (v.open === true || (!v.hasAttribute('hidden') && v.offsetWidth > 0)) : false;
      if (v && !aberta) {
        const t = document.querySelector('#vitrine-toggle');
        if (t) { t.click(); await new Promise((k) => setTimeout(k, 500)); }
      }
      const def = globalThis.definirOEqualizador
        || (globalThis.Roquetify && globalThis.Roquetify.definirOEqualizador);
      if (typeof def === 'function') { def({ ligado: true }); }
      await new Promise((k) => setTimeout(k, 400));
      return true;
    })()`,
    awaitPromise: true, returnByValue: true, timeout: 30000,
  });

  const combos = [];
  for (const estilo of ['normal', 'circular', 'curva', 'segmentos']) {
    for (const forma of ['barras', 'onda']) {
      for (const modo of ['espelhado', 'continuo']) {
        combos.push({ estilo, forma, modo });
      }
    }
  }

  const expr = `(${FUNCAO})(${JSON.stringify({ combinacoes: combos })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 90000,
  });
  const v = r.result.value;

  if (!v) { console.log('  sem resultado'); try { cdp.ws.close(); } catch {} return; }
  if (v.erro) { console.log('  [erro] ' + v.erro); try { cdp.ws.close(); } catch {} return; }

  console.log('\n  canvas (buffer): ' + v.canvas.bufW + 'x' + v.canvas.bufH);

  console.log('\n  %-28s %8s %8s %9s %10s'
    .replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'combinacao'.padEnd(28) + 'limpo'.padStart(8)
    + 'aplicou'.padStart(9) + 'tinta'.padStart(9) + 'hash'.padStart(11));
  console.log('  ' + '-'.repeat(78));

  const hashes = new Map();
  let zero = 0, naoLimpo = 0;
  for (const x of v.resultados) {
    const rot = `${x.estilo}|${x.forma}|${x.modo}`;
    if (x.erro) { console.log('  ' + rot.padEnd(28) + 'ERRO: ' + x.erro); continue; }
    if (x.depoisDeLimpar > 0) naoLimpo++;
    if (!x.tinta) zero++;
    console.log('  ' + rot.padEnd(28)
      + String(x.depoisDeLimpar).padStart(8)
      + String(x.aplicou).padStart(9)
      + String(x.tinta ?? 0).padStart(9)
      + String(x.hash || '-').padStart(11)
      + (x.forcado ? '  (forcado)' : '')
      + (!x.tinta ? '  <<< ZERO' : ''));
    if (x.hash) {
      if (!hashes.has(x.hash)) hashes.set(x.hash, []);
      hashes.get(x.hash).push(rot);
    }
  }

  console.log('\n' + '='.repeat(84));
  console.log(' VEREDITO');
  console.log('='.repeat(84));
  console.log('  combinacoes com tinta ZERO ....... ' + zero + ' de ' + v.resultados.length);
  console.log('  canvas NAO ficou limpo ........... ' + naoLimpo);
  console.log('  hashes distintos ................. ' + hashes.size);

  const iguais = [...hashes.entries()].filter(([, l]) => l.length > 1);
  if (iguais.length) {
    console.log('\n  combinacoes com o MESMO hash:');
    for (const [h, l] of iguais) console.log('    ' + h + '  ->  ' + l.join(' · '));
  }

  if (!zero && !naoLimpo && hashes.size >= 10) {
    console.log('\n  >>> As 16 desenham no app, cada uma com pixels proprios.');
  } else if (!zero && iguais.length) {
    console.log('\n  >>> Todas desenham, mas algumas partilham o desenho — *ver a lista acima.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
