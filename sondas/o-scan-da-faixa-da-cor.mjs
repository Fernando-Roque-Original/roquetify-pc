/**
 * language: JavaScript (ESM) — que elemento está EM CADA `y` da faixa do bloco da cor
 * file: sondas/o-scan-da-faixa-da-cor.mjs
 *
 * ===========================================================================
 * O OPERADOR, com o print
 * ===========================================================================
 * ***«a linha ainda esta se sobrepondo ali nas margens, veja».***
 *
 * *MEDIDO (`a-linha-que-atravessa-a-cor.mjs`): **nada transborda** (grupo e campo
 * a `-17` da caixa) e **so' dois elementos tem borda**: a `.appearance-controls`
 * (1 px em todo o lado) e o campo da cor.*
 *
 * ***Logo a «linha» nao e' transbordo — *e' alguem a desenhar exactamente ali.***
 *
 * ---------------------------------------------------------------------------
 * O QUE ESTA SONDA FAZ: um SCAN VERTICAL
 * ---------------------------------------------------------------------------
 * *Para cada `y` da faixa do bloco (do topo do grupo ate' ao fundo do status),
 * pergunta-se ao browser:*
 *
 *     `document.elementsFromPoint(x, y)`  ->  **a pilha de elementos naquele pixel**
 *
 * *E procura-se, nessa pilha, elementos com `border` ou `background` de 1 px de
 * altura — *o candidato a linha.*
 *
 * *O `x` escolhido e' a **margem esquerda** (642 + 4) e o **meio** (950):* *uma
 * linha horizontal aparece nos dois; uma borda de caixa so' num.*
 */

import fs from 'node:fs';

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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 30000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(20)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(20)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O SCAN DA FAIXA — quem desenha a linha (y a y)');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'abrir as Preferências', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => x.close());
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(1800);

  // *rolar ate' ao bloco, para ele ficar no ecra (o `elementsFromPoint` precisa disso)*
  await ev(cdp, 'rolar até ao bloco', `(() => {
    const g = document.querySelector("#appearance-custom-group");
    if (!g) return "sem grupo";
    g.hidden = false;
    g.scrollIntoView({ block: "center" });
    return "ok";
  })()`);
  await espera(1000);

  const scan = await ev(cdp, 'o scan vertical', `(() => {
    const g = document.querySelector("#appearance-custom-group");
    const lab = g.querySelector("label");
    const sel = g.querySelector(".cor-seletor");
    const rg = g.getBoundingClientRect();
    const rl = lab.getBoundingClientRect();
    const rs = sel.getBoundingClientRect();
    const xs = [Math.round(rg.left + 6), Math.round(rg.left + rg.width / 2), Math.round(rg.right - 8)];
    const out = [];
    // *do fundo do rotulo ate' ao topo do seletor — *e' onde a linha aparece*
    const de = Math.round(rl.bottom) - 3;
    const ate = Math.round(rs.top) + 3;
    for (let y = de; y <= ate; y++) {
      const linha = { y };
      for (const x of xs) {
        const pilha = document.elementsFromPoint(x, y);
        const el = pilha[0];
        linha["x" + x] = el ? (el.id ? "#" + el.id : (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase())) : null;
      }
      out.push(linha);
    }
    return { rotuloFundo: Math.round(rl.bottom), seletorTopo: Math.round(rs.top), xs, faixa: out };
  })()`);

  if (scan?.faixa) {
    console.log(`  rótulo termina a ... y=${scan.rotuloFundo}`);
    console.log(`  seletor começa a ... y=${scan.seletorTopo}`);
    console.log(`  x sondados ......... ${scan.xs.join(' · ')}\n`);
    for (const l of scan.faixa) {
      const vals = scan.xs.map((x) => String(l["x" + x]).padEnd(28)).join(' | ');
      console.log(`   y=${String(l.y).padStart(4)}  ${vals}`);
    }
  }

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png', clip: { x: 600, y: 400, width: 720, height: 300, scale: 2 } }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\a-linha-da-cor.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('\n  print: ' + caminho);
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
