/**
 * language: JavaScript (ESM) — a LINHA HORIZONTAL completa, à altura da linha
 * file: sondas/a-linha-horizontal-completa.mjs
 *
 * ===========================================================================
 * O QUE A ULTIMA SONDA DISSE (e e' o que faltava)
 * ===========================================================================
 * ***`sondas/as-cinco-tiras.mjs`, cinco tiras verticais de 1 px:***
 *
 *     x = 159 ... `rgb(18,18,18)` em toda a tira        <- nenhuma linha
 *     x = ***319*** ... `rgb(24,24,24)` ate' y=379
 *                       ***`rgb(52,52,52)`*** em ***y=379***   <- ***A LINHA***
 *                       `rgb(18,18,18)` em y=380
 *     x = 483 ... `rgb(18,18,18)`
 *     x = 646 ... `rgb(18,18,18)`
 *     x = 804 ... `rgb(18,18,18)`
 *
 * *E o `<select>` termina a **380**.* ***Logo a linha esta' 1 px acima do fundo do
 * select — *e so' na coluna do select.***
 *
 * ---------------------------------------------------------------------------
 * O QUE ESTA SONDA FAZ: ler a LINHA INTEIRA, na horizontal
 * ---------------------------------------------------------------------------
 * *A `y=379`, le^-se **de `x` a `x`**, pixel a pixel, e imprime-se **so' onde a
 * cor muda**.*
 *
 *     se `rgb(52,52,52)` aparecer em TODA a largura -> e' uma borda de caixa
 *     se aparecer so' debaixo do select          -> e' a borda DO SELECT
 */

import zlib from 'node:zlib';

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const paginas = lista.filter((t) => t.type === 'page');
  const alvo = paginas.find((p) => (p.url || '').includes('41730')) || paginas[0];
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 40000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(18)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(18)} *** EXC`); return null; }
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

function lerPng(buf) {
  let off = 8, larg = 0, alt = 0, prof = 0, tipoCor = 0;
  const idat = [];
  while (off < buf.length) {
    const tam = buf.readUInt32BE(off);
    const nome = buf.toString('ascii', off + 4, off + 8);
    const dados = buf.subarray(off + 8, off + 8 + tam);
    if (nome === 'IHDR') { larg = dados.readUInt32BE(0); alt = dados.readUInt32BE(4); prof = dados[8]; tipoCor = dados[9]; }
    else if (nome === 'IDAT') idat.push(dados);
    else if (nome === 'IEND') break;
    off += 12 + tam;
  }
  if (prof !== 8) throw new Error('profundidade ' + prof);
  const canais = tipoCor === 6 ? 4 : tipoCor === 2 ? 3 : 0;
  if (!canais) throw new Error('tipo de cor ' + tipoCor);
  const cru = zlib.inflateSync(Buffer.concat(idat));
  const passo = larg * canais;
  const saida = Buffer.alloc(larg * alt * canais);
  let anterior = Buffer.alloc(passo);
  for (let y = 0; y < alt; y++) {
    const filtro = cru[y * (passo + 1)];
    const linha = cru.subarray(y * (passo + 1) + 1, (y + 1) * (passo + 1));
    const actual = Buffer.alloc(passo);
    for (let i = 0; i < passo; i++) {
      const a = i >= canais ? actual[i - canais] : 0;
      const b = anterior[i];
      const c = i >= canais ? anterior[i - canais] : 0;
      let v = linha[i];
      if (filtro === 1) v = (v + a) & 255;
      else if (filtro === 2) v = (v + b) & 255;
      else if (filtro === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (filtro === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
      actual[i] = v;
    }
    actual.copy(saida, y * passo);
    anterior = actual;
  }
  return { larg, alt, canais, pixels: saida };
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' A LINHA HORIZONTAL COMPLETA, a y=379');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'abrir + Personalizado', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => { try { x.close(); } catch {} });
    document.querySelector("#source-settings").click();
    const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "custom"));
    if (sel) { sel.value = "custom"; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    return "ok";
  })()`);
  await espera(2200);

  const m = await ev(cdp, 'rolar e medir', `(() => {
    const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "custom"));
    sel?.scrollIntoView({ block: "center" });
    const rf = document.querySelector(".appearance-controls").getBoundingClientRect();
    const rs = sel?.getBoundingClientRect();
    return {
      x0: Math.round(rf.left), x1: Math.round(rf.right),
      selectX: rs ? Math.round(rs.left) : null, selectRight: rs ? Math.round(rs.right) : null,
      selectFundo: rs ? Math.round(rs.bottom) : null,
    };
  })()`);
  console.log('  ' + JSON.stringify(m) + '\n');
  if (!m || !m.selectFundo) { try { cdp.ws.close(); } catch { /* ok */ } return; }

  // *tres linhas: 379, 380 e 381*
  for (const y of [m.selectFundo - 1, m.selectFundo, m.selectFundo + 1]) {
    const larg = m.x1 - m.x0;
    const shot = await cdp.enviar('Page.captureScreenshot', {
      format: 'png', clip: { x: m.x0, y, width: larg, height: 1, scale: 1 },
    }).catch(() => null);
    if (!shot?.data) { console.log(`  y=${y}  *** sem print ***`); continue; }
    const img = lerPng(Buffer.from(shot.data, 'base64'));
    console.log(`  ── y = ${y}  (x de ${m.x0} a ${m.x1}) ──`);
    let anterior = null;
    let n = 0;
    for (let i = 0; i < img.larg; i++) {
      const o = i * img.canais;
      const rgb = `${img.pixels[o]} ${img.pixels[o + 1]} ${img.pixels[o + 2]}`;
      if (rgb !== anterior) {
        console.log(`     x=${String(m.x0 + i).padStart(5)}  ***rgb(${rgb})***`);
        n++;
      }
      anterior = rgb;
    }
    if (n <= 1) console.log('     (cor unica em toda a linha)');
    console.log('');
  }
  console.log(`  o select vai de x=${m.selectX} a ${m.selectRight}`);
  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
