/**
 * language: JavaScript (ESM) — a fila com UMA faixa so', e o fim a serio
 * file: sondas/a-fila-com-uma-faixa-so.mjs
 *
 * ===========================================================================
 * PORQUE AS SONDAS ANTERIORES NAO SERVIRAM
 * ===========================================================================
 * *MEDIDO: depois de «Limpar fila» + botao «Ouvir», o painel tinha **2** itens.*
 * ***Sem fila vazia nao ha' fim de fila — e o `prepare` da continuacao so'
 * corre quando `if (proxima) return` NAO acontece (app.js:7716).***
 *
 * *Logo as duas tentativas anteriores testaram o caminho **com** proxima, e o
 * caso do operador — **sem** proxima — nunca foi medido.*
 *
 * O METODO, e usa so' o interface
 * ===============================
 *   1. limpar a fila
 *   2. carregar em «Ouvir» numa faixa        -> a fila ganha 2
 *   3. remover itens com o `x` de cada linha -> ate' ficar SO' a que toca
 *   4. saltar para o fim e observar          -> ***aqui e' o caso real***
 *
 * *Se o `queueContinuation` funcionar, aparece uma faixa *nova* (que nao estava
 * na fila). Se nao, o silencio.*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 45000);
  });
  return { ws, enviar, alvo, eventos };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(36)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(36)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 240)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(36)} ${t && t.length > 230 ? t.slice(0, 230) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const OLHAR = `(() => {
  const a = document.querySelector("audio");
  const t = document.querySelector("#player-title, .player-title, #player-track-title");
  const p = document.querySelector("#queue-panel");
  const linhas = p ? [...p.querySelectorAll(".queue-list > *")] : [];
  return {
    titulo: t ? t.textContent.trim().slice(0, 36) : "(sem)",
    t: a ? Number((a.currentTime || 0).toFixed(1)) : null,
    d: a ? Number((a.duration || 0).toFixed(1)) : null,
    paused: a ? a.paused : null,
    status: (document.querySelector("#source-status")?.textContent || "").trim().slice(0, 62),
    naFila: linhas.length,
    fila: linhas.map((l) => (l.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 26)),
    endedVistos: window.__endedVistos || 0,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(96));
  console.log(' O FIM DA FILA A SERIO — com UMA so\' faixa');
  console.log('='.repeat(96) + '\n');

  await ev(cdp, 'instalar o espiao do ended', `(() => {
    if (window.__espiaoPosto) return "ja'";
    window.__endedVistos = 0;
    const original = HTMLMediaElement.prototype.addEventListener;
    HTMLMediaElement.prototype.addEventListener = function (tipo, fn, opts) {
      if (tipo === "ended") {
        return original.call(this, tipo, function () {
          window.__endedVistos = (window.__endedVistos || 0) + 1;
          return fn.apply(this, arguments);
        }, opts);
      }
      return original.call(this, tipo, fn, opts);
    };
    window.__espiaoPosto = true;
    return "posto";
  })()`);

  // ---- 1. limpar e tocar ----
  await ev(cdp, 'abrir o painel da fila', `(() => {
    const btn = [...document.querySelectorAll("button")].find((b) => /fila|queue/i.test((b.getAttribute("aria-label") || "") + " " + (b.textContent || "")));
    btn?.click();
    return "ok";
  })()`);
  await espera(600);
  await ev(cdp, 'limpar a fila', `document.querySelector("#queue-clear")?.click(); "ok"`);
  await espera(800);

  await ev(cdp, 'ir para a biblioteca', 'location.hash = "#/library"');
  await espera(1500);
  await ev(cdp, 'carregar em Ouvir', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const botao = [...document.querySelectorAll("button")].find((b) => /^ouvir$/i.test((b.textContent || "").trim()));
    if (!botao) return "sem botao Ouvir";
    botao.click();
    await esperar(3500);
    return "tocou";
  })()`);
  await espera(1500);

  // ---- 2. remover ate' ficar so' uma ----
  console.log('\n  2. REMOVER ATE' + " FICAR UMA");
  const passos = [];
  for (let volta = 1; volta <= 6; volta++) {
    const estado = await ev(cdp, `  volta ${volta}`, OLHAR);
    if (!estado || estado.naFila <= 1) break;
    passos.push(estado.naFila);
    // *removo a ULTIMA linha (nao a que toca)*
    await ev(cdp, `    remover a ultima (fila tem ${estado.naFila})`, `(() => {
      const p = document.querySelector("#queue-panel");
      if (!p) return "sem painel";
      const linhas = [...p.querySelectorAll(".queue-list > *")];
      if (linhas.length <= 1) return "ja' e' uma";
      const ultima = linhas[linhas.length - 1];
      const botao = ultima.querySelector("button");
      if (!botao) return "sem botao de remover";
      const rotulo = botao.getAttribute("aria-label") || "";
      botao.click();
      return "removi: " + rotulo.slice(0, 40);
    })()`);
    await espera(900);
  }
  const ficou = await ev(cdp, 'a fila ficou com', OLHAR);

  if (!ficou || ficou.naFila !== 1) {
    console.log('\n  *** NAO consegui deixar UMA so' + " faixa (fila: " + (ficou?.naFila ?? "?") + ") ***");
    console.log('  Sem isso, o caso do operador nao e\' testavel. Paro.');
    console.log('\n  a fila: ' + JSON.stringify(ficou?.fila));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  // ---- 3. saltar e observar ----
  console.log('\n  3. A ESPERAR O FIM (com UMA faixa na fila)');
  const inicial = ficou.titulo;
  await ev(cdp, 'saltar para 13 s do fim', `(() => {
    const a = document.querySelector("audio");
    if (!a || !Number.isFinite(a.duration) || a.duration < 20) return { erro: "sem duracao", d: a?.duration };
    a.currentTime = Math.max(0, a.duration - 13);
    return { saltouPara: Number(a.currentTime.toFixed(1)), d: Number(a.duration.toFixed(1)) };
  })()`);

  let mudou = false;
  let ultima = null;
  for (let i = 1; i <= 16; i++) {
    await espera(5000);
    const o = await ev(cdp, `  +${i * 5}s`, OLHAR);
    ultima = o;
    if (o && o.titulo && o.titulo !== inicial) {
      mudou = true;
      console.log(`\n  *** MUDOU: «${inicial}» -> «${o.titulo}» ***`);
      break;
    }
  }

  console.log('\n' + '='.repeat(96));
  console.log(' O VEREDICTO — o fim da fila, com uma so' + ' faixa');
  console.log('='.repeat(96));
  console.log(`  a faixa era .............. «${inicial}»`);
  console.log(`  o \`ended\` disparou ....... ${ultima?.endedVistos ?? 0} vez(es)`);
  console.log(`  *** mudou de faixa ....... ${mudou ? 'SIM -> «' + ultima.titulo + '»' : 'NAO — a fila morreu em silencio'} ***`);
  console.log(`  o que ficou a tocar ...... «${ultima?.titulo}»  t=${ultima?.t} d=${ultima?.d} paused=${ultima?.paused}`);
  console.log(`  a fila ................... ${ultima?.naFila} item(ns): ${JSON.stringify(ultima?.fila)}`);
  console.log(`  o status ................. «${ultima?.status}»`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  await ev(cdp, 'fechar o painel', `document.querySelector("#queue-close")?.click(); "ok"`);
  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
