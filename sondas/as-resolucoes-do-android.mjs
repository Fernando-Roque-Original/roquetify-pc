/**
 * language: JavaScript (ESM) — a varredura de RESOLUÇÕES no app do Android
 * file: sondas/as-resolucoes-do-android.mjs
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ, e porque
 * ===========================================================================
 * ***O objetivo:*** *«o app tem de ficar alinhado em resoluções de celular, com
 * auto ajuste de resolução — sem ficar tudo desalinhado».*
 *
 * *E já há um defeito medido:* *o `#search-input` mede **4 px** no telemóvel*
 * *(360×640), encolhido ao lado da lupa.*
 *
 * ---------------------------------------------------------------------------
 * COMO SE MEDE «DESALINHADO», sem opinião
 * ---------------------------------------------------------------------------
 * *Para cada resolução, em cada rota, esta sonda verifica **quatro** coisas
 * objectivas:*
 *
 *   1. **scroll horizontal** — `scrollWidth > clientWidth` no `<html>`
 *      *é o defeito mais grave: o conteúdo sai do ecrã.*
 *   2. **elementos fora do ecrã** — *algo com `right > innerWidth + 1`
 *      ou `left < -1`, e visível.*
 *   3. **alvos de toque pequenos** — *botões/links visíveis com menos de
 *      **44×44** *— *a regra que este projecto já usa (`css-na-media-certa`).*
 *   4. **elementos cortados** — *`scrollWidth > clientWidth` num contentor
 *      com `overflow: hidden`.*
 *
 * *E tudo isto **por rota**, porque um layout pode estar certo na Home e
 * partir na Busca.*
 *
 * ---------------------------------------------------------------------------
 * O ALVO: O CDP DO WEBVIEW ANDROID (porta 9222, via `adb forward`)
 * ---------------------------------------------------------------------------
 * *Com `Emulation.setDeviceMetricsOverride` mudamos a resolução **sem
 * reiniciar o app** — *e o mesmo WebView é medido nas cinco.*
 */

import fs from 'node:fs';

const PORTAS = [9222, 9333];   // *9222 = Android · 9333 = app de desktop*

const ROTAS = [
  ['#/home', 'Início'],
  ['#/search/lofi', 'Busca'],
  ['#/library', 'Biblioteca'],
  ['#/history', 'Recentes'],
];

const RESOLUCOES = [
  [360, 640, 'pequeno'],
  [390, 844, 'iPhone 12/13'],
  [412, 915, 'Pixel 7'],
  [360, 800, 'Galaxy comum'],
  [844, 390, 'deitado'],
];

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')[0];
  if (!alvo) throw new Error(`sem pagina em ${porta}`);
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 60000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, expr, tempo = 60000) {
  const r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: tempo });
  if (r.exceptionDetails) throw new Error(String(r.exceptionDetails.exception?.description || 'EXC').slice(0, 200));
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** *A medição de uma rota, numa resolução.* */
const MEDIR = `(() => {
  const nome = (el) => el.id ? "#" + el.id
    : (el.className && typeof el.className === "string" ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase());
  // =======================================================================
  // AS EXCLUSOES, e porque
  // =======================================================================
  // ***Um instrumento que acusa acessibilidade como defeito e um instrumento
  // que mente*** — *e eu ja vi isso nesta sessao.*
  //
  //   .sr-only ............ *1 px POR DEFINICAO: e o texto que so o leitor de
  //                         ecra le. Acusa-lo seria pedir que se estragasse.*
  //   .skip-link .......... *so aparece com foco de teclado; medido em repouso
  //                         da 39 px e nao e um alvo visivel.*
  //   *progress* .......... *uma barra de progresso NAO e um alvo de toque.*
  //
  // *Nota: nada de crases dentro destes comentarios — eles vivem dentro de uma
  // template string, e uma crase FECHA-A.*
  const EXCLUIR = ["sr-only", "skip-link", "progress", "scrollbar"];
  const excluido = (el) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const c = typeof n.className === "string" ? n.className : "";
      if (EXCLUIR.some((x) => c.includes(x))) return true;
      if (n.id && EXCLUIR.some((x) => n.id.includes(x))) return true;
    }
    return false;
  };
  const visivel = (el) => {
    if (excluido(el)) return false;
    const r = el.getBoundingClientRect();
    const c = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && c.visibility !== "hidden" && c.display !== "none" && c.opacity !== "0";
  };
  const doc = document.documentElement;

  // 1 · scroll horizontal
  const scrollH = doc.scrollWidth > doc.clientWidth + 1;

  // 2 · fora do ecrã
  const fora = [];
  for (const el of document.querySelectorAll("body *")) {
    if (!visivel(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width > doc.clientWidth + 2) continue;            // *contentores largos: tratados no (1)*
    if (r.right > innerWidth + 2 || r.left < -2) {
      fora.push({ el: nome(el), left: Math.round(r.left), right: Math.round(r.right) });
      if (fora.length >= 6) break;
    }
  }

  // 3 · alvos de toque pequenos
  const pequenos = [];
  for (const el of document.querySelectorAll("button, a[href], input, select, [role=button]")) {
    if (!visivel(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 44 || r.height < 44) {
      pequenos.push({ el: nome(el), w: Math.round(r.width), h: Math.round(r.height) });
      if (pequenos.length >= 8) break;
    }
  }

  // 4 - elementos cortados (scrollWidth maior que o contentor visivel)
  //
  // E com duas exclusoes, as duas por MEDICAO:
  //   - text-overflow: ellipsis  -> o corte E O DESENHO. Um elemento com
  //     ellipsis DEVE ter scrollWidth > clientWidth; e' assim que o "..." aparece.
  //   - .sr-only                 -> 1 px por definicao.
  const cortados = [];
  for (const el of document.querySelectorAll("body *")) {
    if (excluido(el)) continue;
    const c = getComputedStyle(el);
    if (c.overflowX !== "hidden" && c.overflowX !== "clip") continue;
    if (String(c.textOverflow).includes("ellipsis")) continue;
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
      cortados.push({ el: nome(el), visivel: el.clientWidth, conteudo: el.scrollWidth });
      if (cortados.length >= 6) break;
    }
  }

  return {
    janela: { w: innerWidth, h: innerHeight },
    rota: location.hash,
    scrollH, scrollLargura: doc.scrollWidth, clientLargura: doc.clientWidth,
    fora, pequenos, cortados,
  };
})()`;

async function main() {
  let cdp = null;
  let portaUsada = null;
  for (const p of PORTAS) {
    try { cdp = await conectar(p); portaUsada = p; break; } catch { /* tenta a proxima */ }
  }
  if (!cdp) { console.log('  *** sem CDP em ' + PORTAS.join(' nem ') + ' ***'); return; }
  console.log(`  CDP na porta ${portaUsada} · ${cdp.alvo.url}\n`);

  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');

  const relatorio = [];
  for (const [larg, alt, apelido] of RESOLUCOES) {
    console.log('='.repeat(98));
    console.log(`  ${larg} x ${alt}  (${apelido})`);
    console.log('='.repeat(98));
    await cdp.enviar('Emulation.setDeviceMetricsOverride', {
      width: larg, height: alt, deviceScaleFactor: 1, mobile: true,
    });
    await espera(1200);

    for (const [rota, nomeRota] of ROTAS) {
      await ev(cdp, `(location.hash = ${JSON.stringify(rota)}, "ok")`);
      await espera(2500);
      let m;
      try { m = await ev(cdp, MEDIR); } catch (e) { console.log(`  ${nomeRota.padEnd(12)} *** ${e.message}`); continue; }
      const ok = !m.scrollH && m.fora.length === 0 && m.cortados.length === 0;
      const marca = ok ? '✅' : '❌';
      console.log(`  ${marca} ${nomeRota.padEnd(12)} scrollH=${m.scrollH ? '***SIM***' : 'nao'} · fora=${m.fora.length} · pequenos=${m.pequenos.length} · cortados=${m.cortados.length}`);
      if (m.scrollH) console.log(`       scrollWidth ${m.scrollLargura} > clientWidth ${m.clientLargura}`);
      for (const f of m.fora) console.log(`       FORA .... ${f.el}  left=${f.left} right=${f.right}`);
      for (const c of m.cortados) console.log(`       CORTADO . ${c.el}  visivel=${c.visivel} conteudo=${c.conteudo}`);
      for (const p of m.pequenos.slice(0, 5)) console.log(`       pequeno . ${p.el}  ${p.w}x${p.h}`);
      relatorio.push({ resolucao: `${larg}x${alt}`, rota: nomeRota, ok, m });
    }
    console.log('');
  }

  await cdp.enviar('Emulation.clearDeviceMetricsOverride', {}).catch(() => {});

  // *gravar o relatorio para as rondas seguintes*
  const destino = process.env.TEMP + '\\relatorio-resolucoes.json';
  fs.writeFileSync(destino, JSON.stringify(relatorio, null, 2), 'utf8');
  console.log(`  relatório: ${destino}`);

  const totalOk = relatorio.filter((r) => r.ok).length;
  console.log(`\n  *** ${totalOk} de ${relatorio.length} combinações OK ***`);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
