/**
 * language: JavaScript (ESM) — O PIXEL: que cor tem a «linha», e a que distancia do select
 * file: sondas/o-pixel-da-linha.mjs
 *
 * ===========================================================================
 * O QUE JA' ESTA' PROVADO, e o que NAO esta'
 * ===========================================================================
 * PROVADO: com o dialogo aberto a pilha em `(1851,17)` e' `["html"]`; fechado tem 6.
 * PROVADO: nao e' o `<dialog>` (`y=50`), nem o `::backdrop` (4 variantes), nem o
 *          `inert` (`false`), nem markup invalido (6/6 fieldset equilibrados).
 * PROVADO: o grupo da cor esta' dentro do fieldset, mesmo fundo, sem containing block.
 * ***NAO RESOLVIDO:*** *a linha entre o «Destaque» e a «Cor personalizada».*
 *
 * ---------------------------------------------------------------------------
 * O QUE FALTA E' OLHAR PARA O PIXEL, nao para o `rect`
 * ---------------------------------------------------------------------------
 * *Todas as sondas ate' aqui leram **geometria** e **estilos computados**.*
 * *O pixel nao mente: le^-se a cor exacta de cada `y`, numa coluna fixa, e ve^-se
 * **em que `y` a cor muda** — *e para **que** cor muda.*
 *
 * O que esta sonda faz:
 *   1. abre as Preferencias com «Personalizado» e rola ate' ao bloco
 *   2. tira **uma tira de 1 px de largura** por **toda** a altura, no `x` da margem
 *   3. descodifica o PNG **a mao** (sem dependencias: `zlib.inflateSync` + filtros)
 *   4. imprime a **cor de cada `y`**, e marca onde ela muda
 *
 * *Assim sabemos se a linha e' `--line`, o fundo do dialogo, ou outra coisa.*
 */

import fs from 'node:fs';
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(22)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** *Descodifica um PNG RGBA de 8 bits (o que o `Page.captureScreenshot` devolve).* */
function lerPng(buf) {
  let off = 8;
  let larg = 0, alt = 0, prof = 0, tipoCor = 0;
  const idat = [];
  while (off < buf.length) {
    const tam = buf.readUInt32BE(off);
    const nome = buf.toString('ascii', off + 4, off + 8);
    const dados = buf.subarray(off + 8, off + 8 + tam);
    if (nome === 'IHDR') {
      larg = dados.readUInt32BE(0);
      alt = dados.readUInt32BE(4);
      prof = dados[8];
      tipoCor = dados[9];
    } else if (nome === 'IDAT') {
      idat.push(dados);
    } else if (nome === 'IEND') break;
    off += 12 + tam;
  }
  if (prof !== 8) throw new Error('profundidade ' + prof + ' nao suportada');
  const canais = tipoCor === 6 ? 4 : tipoCor === 2 ? 3 : 0;
  if (!canais) throw new Error('tipo de cor ' + tipoCor + ' nao suportado');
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
  console.log(' O PIXEL DA «LINHA» — cor a cor, y a y');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'abrir + Personalizado', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => { try { x.close(); } catch {} });
    document.querySelector("#source-settings").click();
    const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "custom"));
    if (sel) { sel.value = "custom"; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    return "ok";
  })()`);
  await espera(2200);

  const alvo = await ev(cdp, 'rolar e medir', `(() => {
    const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "custom"));
    const g = document.querySelector("#appearance-custom-group");
    sel?.scrollIntoView({ block: "center" });
    const rs = sel?.getBoundingClientRect();
    const rg = g?.getBoundingClientRect();
    const rf = document.querySelector(".appearance-controls").getBoundingClientRect();
    const x = Math.round(rf.left + 8);
    return {
      x,
      selectFundo: rs ? Math.round(rs.bottom) : null,
      grupoTopo: rg ? Math.round(rg.top) : null,
      fieldsetFundo: Math.round(rf.bottom),
    };
  })()`);
  console.log('  ' + JSON.stringify(alvo) + '\n');
  if (!alvo) { try { cdp.ws.close(); } catch { /* ok */ } return; }

  // *tira uma tira vertical de 1 px de largura*
  const de = Math.max(0, alvo.selectFundo - 24);
  const ate = Math.min(1032, alvo.grupoTopo + 40);
  const altura = ate - de;
  const shot = await cdp.enviar('Page.captureScreenshot', {
    format: 'png',
    clip: { x: alvo.x, y: de, width: 1, height: altura, scale: 1 },
  }).catch(() => null);
  if (!shot?.data) { console.log('  *** sem print ***'); try { cdp.ws.close(); } catch { /* ok */ } return; }

  const png = Buffer.from(shot.data, 'base64');
  const img = lerPng(png);
  console.log(`  tira: ${img.larg}x${img.alt} · x=${alvo.x} · y de ${de} a ${ate}\n`);
  console.log('     y     RGB                   (o que muda)');
  let anterior = null;
  for (let i = 0; i < img.alt; i++) {
    const o = i * img.canais;
    const r = img.pixels[o], g = img.pixels[o + 1], b = img.pixels[o + 2];
    const rgb = `${String(r).padStart(3)} ${String(g).padStart(3)} ${String(b).padStart(3)}`;
    const mudou = anterior === null || rgb !== anterior;
    if (mudou) console.log(`  ${String(de + i).padStart(5)}   ${rgb}   ${anterior === null ? '(inicio)' : '*** MUDOU ***'}`);
    anterior = rgb;
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
