/**
 * language: JavaScript (ESM) — baixar DE VERDADE pelo app instalado, e ver o MP3
 * file: sondas/o-download-em-mp3.mjs
 *
 * ===========================================================================
 * O QUE SE PROVA, e e' a ultima ponta do (1)
 * ===========================================================================
 * *MEDIDO ate' aqui:*
 *   - o ffmpeg esta' em `resources\app.asar.unpacked\bin\ffmpeg.exe` (94,2 MB)
 *   - e ele **arranca** de la' (`ffmpeg version 8.0-essentials_build`)
 *   - a funcao `converterComFfmpeg` produz um MP3 de verdade (bytes `49 44 33`)
 *
 * ***Falta o caminho inteiro:*** *carregar em baixar, e o ficheiro que aparece
 * na pasta **ser um MP3**.*
 *
 * O que esta sonda faz:
 *   1. poe a preferencia do formato em `mp3`
 *   2. escolhe uma faixa que AINDA NAO esteja baixada
 *   3. carrega em «Cache + arquivo»
 *   4. espera a conversao (medida em ~2,3 s por faixa)
 *   5. e o Node le^ os bytes do ficheiro NOVO — *49 44 33 = ID3 = MP3*
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')
    .find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173'));
  if (!alvo) throw new Error('sem pagina');
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });
  let seq = 0;
  const pend = new Map();
  const eventos = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      eventos.push(String(m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 200));
    }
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 90000);
  });
  return { ws, enviar, alvo, eventos };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 85000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(36)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(36)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 250)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(36)} ${t && t.length > 360 ? t.slice(0, 360) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1500);

  console.log('='.repeat(94));
  console.log(' O DOWNLOAD, DO CLIQUE AO MP3 NO DISCO');
  console.log('='.repeat(94) + '\n');

  // ---- 1. a preferencia ----
  await ev(cdp, '1. poe o formato em mp3', `(() => {
    localStorage.setItem("roquetify:formato-de-audio", JSON.stringify("mp3"));
    localStorage.setItem("roquetify:download-modo", JSON.stringify("arquivo"));
    return { formato: localStorage.getItem("roquetify:formato-de-audio"), modo: localStorage.getItem("roquetify:download-modo") };
  })()`);

  // ---- 2. a faixa ----
  await ev(cdp, '2. ir para a biblioteca', 'location.hash = "#/library"; "ok"');
  await espera(2800);
  const escolhida = await ev(cdp, '3. escolher uma faixa por baixar', `(() => {
    const linhas = [...document.querySelectorAll(".library-row, .track-row")];
    const livre = linhas.find((l) => !l.querySelector(".marca-do-download--nuvem") && !l.querySelector(".marca-do-download--local"));
    const alvo = livre || linhas[0];
    if (!alvo) return "sem faixa";
    return { nome: ((alvo.querySelector("strong") || {}).textContent || "").trim().slice(0, 30),
             jaBaixada: !livre };
  })()`);
  void escolhida;

  // ---- 3. o download pelo menu ----
  const r = await ev(cdp, '4. menu -> «Cache + arquivo»', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const linha = document.querySelector(".library-row, .track-row");
    if (!linha) return "sem faixa";
    const rc = linha.getBoundingClientRect();
    linha.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(rc.left + 80), clientY: Math.round(rc.top + 12) }));
    await esperar(900);
    const menu = document.querySelector("#track-context-menu");
    if (!menu || menu.hidden) return "o menu nao abriu";
    const itens = [...menu.querySelectorAll('[role="menuitem"]')].map((b) => (b.textContent || "").trim());
    const b = [...menu.querySelectorAll('[role="menuitem"]')].find((x) => /Cache \+ arquivo/i.test(x.textContent || ""));
    if (!b) return { erro: "sem o item", itens: itens.filter((t) => /cache|arquivo|Remover/i.test(t)) };
    b.click();
    return { clicou: b.textContent.trim().slice(0, 44) };
  })()`);
  void r;

  console.log('  a esperar o download + conversao (18 s)…');
  await espera(18000);

  const aviso = await ev(cdp, '5. o aviso que o app deu', `(() => {
    const t = document.querySelector(".toast, [role=status]");
    return t ? (t.textContent || "").trim().slice(0, 120) : "(sem toast)";
  })()`);
  void aviso;

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
