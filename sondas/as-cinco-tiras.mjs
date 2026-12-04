/**
 * language: JavaScript (ESM) — 5 tiras verticais: onde a cor MUDA, e para quê
 * file: sondas/as-cinco-tiras.mjs
 *
 * ===========================================================================
 * O QUE A PRIMEIRA TIRA DISSE
 * ===========================================================================
 * ***`sondas/o-pixel-da-linha.mjs`, a `x=163`:***
 *
 *     y 356 -> 432 .... ***`18 18 18` em TODOS os 76 px***   <- *nunca muda*
 *
 * *E:*
 *     o `<select>` termina a 380 · o grupo comeca a 392 · o fieldset a 1120
 *
 * ***Logo a «linha» nao esta' na margem esquerda.***
 *
 * ---------------------------------------------------------------------------
 * O QUE ESTA SONDA FAZ
 * ---------------------------------------------------------------------------
 * *Le^ **cinco tiras verticais** (margem, 25 %, meio, 75 %, margem direita) e
 * imprime **so' onde a cor muda** — *com o `y` e o RGB novo.*
 *
 * ***Se a linha existir em algum `x`, aparece nomeada.*** *Se nao existir em
 * nenhum, entao ela **nao esta' nesta janela** — *e o que o operador ve^ vem de
 * outro sitio (outro zoom, outra altura, ou uma imagem antiga).*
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
  console.log(' AS CINCO TIRAS — onde a cor MUDA');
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
    const g = document.querySelector("#appearance-custom-group");
    sel?.scrollIntoView({ block: "center" });
    const rf = document.querySelector(".appearance-controls").getBoundingClientRect();
    const rs = sel?.getBoundingClientRect();
    const rg = g?.getBoundingClientRect();
    const xs = [rf.left + 4, rf.left + rf.width * 0.25, rf.left + rf.width / 2, rf.left + rf.width * 0.75, rf.right - 6];
    return {
      xs: xs.map((v) => Math.round(v)),
      de: Math.max(0, Math.round((rs?.bottom ?? 300) - 20)),
      ate: Math.min(1032, Math.round((rg?.top ?? 400) + 30)),
      selectFundo: rs ? Math.round(rs.bottom) : null,
      grupoTopo: rg ? Math.round(rg.top) : null,
    };
  })()`);
  console.log('  ' + JSON.stringify(m) + '\n');
  if (!m || !m.xs) { try { cdp.ws.close(); } catch { /* ok */ } return; }

  const altura = m.ate - m.de;
  for (const x of m.xs) {
    const shot = await cdp.enviar('Page.captureScreenshot', {
      format: 'png', clip: { x, y: m.de, width: 1, height: altura, scale: 1 },
    }).catch(() => null);
    if (!shot?.data) { console.log(`  x=${x}  *** sem print ***`); continue; }
    const img = lerPng(Buffer.from(shot.data, 'base64'));
    console.log(`  ── x = ${x}  (${img.larg}x${img.alt}) ──`);
    let anterior = null;
    let n = 0;
    for (let i = 0; i < img.alt; i++) {
      const o = i * img.canais;
      const r = img.pixels[o], g = img.pixels[o + 1], b = img.pixels[o + 2];
      const rgb = `${r} ${g} ${b}`;
      if (rgb !== anterior) {
        console.log(`     y=${String(m.de + i).padStart(5)}  ***rgb(${rgb})***`);
        n++;
      }
      anterior = rgb;
    }
    if (n <= 1) console.log('     (cor unica em toda a tira — nenhuma linha)');
    console.log('');
  }

  console.log('='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
