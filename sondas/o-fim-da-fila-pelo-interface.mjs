/**
 * language: JavaScript (ESM) — o fim da fila, pelo interface (o "Limpar fila")
 * file: sondas/o-fim-da-fila-pelo-interface.mjs
 *
 * ===========================================================================
 * O QUE SE APRENDEU, e o que muda
 * ===========================================================================
 * *A fila NAO esta no `localStorage` — *vive em memoria, e o painel e' a unica
 * janela para ela.*
 *
 * ***E o painel tem os dois botoes que bastam:*** *«Limpar fila» (`#queue-clear`)
 * e «Remover X da fila».*
 *
 * O EXPERIMENTO, e e' o caso REAL do operador
 * ===========================================
 *   1. limpar a fila                  -> *nao ha' proxima*
 *   2. tocar UMA faixa                -> *a fila fica com uma so'*
 *   3. deixar acabar                  -> ***aqui, ou ha' continuacao, ou silencio***
 *   4. observar: o titulo mudou? o status disse algo? o `ended` disparou?
 *
 * *A fila em memoria reconstroi-se ao recarregar — *nao ha' nada a repor.*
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
  console.log(`  ${etiqueta.padEnd(36)} ${t && t.length > 220 ? t.slice(0, 220) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const OLHAR = `(() => {
  const a = document.querySelector("audio");
  const t = document.querySelector("#player-title, .player-title, #player-track-title");
  const p = document.querySelector("#queue-panel");
  const filaVisivel = p ? [...p.querySelectorAll(".queue-list > *")].length : null;
  return {
    titulo: t ? t.textContent.trim().slice(0, 38) : "(sem)",
    t: a ? Number((a.currentTime || 0).toFixed(1)) : null,
    d: a ? Number((a.duration || 0).toFixed(1)) : null,
    paused: a ? a.paused : null,
    status: (document.querySelector("#source-status")?.textContent || "").trim().slice(0, 62),
    naFila: filaVisivel,
    endedVistos: window.__endedVistos || 0,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' O FIM DA FILA — pelo interface, com uma so' + ' faixa');
  console.log('='.repeat(94) + '\n');

  // ---- 0. o espiao ----
  await ev(cdp, 'instalar o espiao do ended', `(() => {
    if (window.__espiaoPosto) return "ja'";
    window.__endedVistos = 0;
    window.__endedLog = [];
    const original = HTMLMediaElement.prototype.addEventListener;
    HTMLMediaElement.prototype.addEventListener = function (tipo, fn, opts) {
      if (tipo === "ended") {
        return original.call(this, tipo, function (e) {
          window.__endedVistos = (window.__endedVistos || 0) + 1;
          window.__endedLog.push({ t: Number((e.currentTarget.currentTime || 0).toFixed(2)), d: Number((e.currentTarget.duration || 0).toFixed(2)) });
          return fn.apply(this, arguments);
        }, opts);
      }
      return original.call(this, tipo, fn, opts);
    };
    window.__espiaoPosto = true;
    return "posto";
  })()`);

  // ---- 1. LIMPAR A FILA ----
  console.log('\n  1. LIMPAR A FILA');
  await ev(cdp, 'abrir o painel e limpar', `(() => {
    const btnFila = [...document.querySelectorAll("button")].find((b) => /fila|queue/i.test((b.getAttribute("aria-label") || "") + " " + (b.textContent || "")));
    btnFila?.click();
    const limpar = document.querySelector("#queue-clear");
    if (!limpar) return "sem botao Limpar fila";
    limpar.click();
    return "cliquei em Limpar fila";
  })()`);
  await espera(1200);
  await ev(cdp, 'a fila depois de limpar', OLHAR);

  // ---- 2. TOCAR UMA FAIXA ----
  console.log('\n  2. TOCAR UMA FAIXA');
  await ev(cdp, 'ir para a biblioteca', 'location.hash = "#/library"');
  await espera(1500);
  await ev(cdp, 'carregar em Ouvir', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const botao = [...document.querySelectorAll("button")].find((b) => /^ouvir$/i.test((b.textContent || "").trim()));
    if (!botao) return "sem botao Ouvir";
    botao.click();
    await esperar(3500);
    const a = document.querySelector("audio");
    return { d: a ? Number((a.duration || 0).toFixed(1)) : null, paused: a?.paused };
  })()`);
  await espera(2000);
  const aTocar = await ev(cdp, 'a tocar', OLHAR);
  await ev(cdp, 'a fila TEM so' + ' esta?', `(() => {
    const p = document.querySelector("#queue-panel");
    if (!p) return "sem painel";
    const n = p.querySelectorAll(".queue-list > *").length;
    return { itensNoPainel: n, aviso: n > 1 ? "*** ainda ha ' + ' proximas' + ' ***" : "so' + ' uma" };
  })()`);

  // ---- 3. SALTAR PARA PERTO DO FIM ----
  console.log('\n  3. A ESPERAR O FIM (ate' + ' 70 s)');
  const tituloInicial = aTocar?.titulo ?? "";
  await ev(cdp, 'saltar para 14 s do fim', `(() => {
    const a = document.querySelector("audio");
    if (!a || !Number.isFinite(a.duration) || a.duration < 20) return { erro: "sem duracao", d: a?.duration };
    a.currentTime = Math.max(0, a.duration - 14);
    return { saltouPara: Number(a.currentTime.toFixed(1)) };
  })()`);

  let mudou = false;
  let ultima = null;
  for (let i = 1; i <= 14; i++) {
    await espera(5000);
    const o = await ev(cdp, `  +${i * 5}s`, OLHAR);
    ultima = o;
    if (o && o.titulo && o.titulo !== tituloInicial) {
      mudou = true;
      console.log(`\n  *** MUDOU: «${tituloInicial}» -> «${o.titulo}» ***`);
      break;
    }
  }

  const log = await ev(cdp, 'o espiao viu', 'window.__endedLog');

  // ---- 4. O VEREDICTO ----
  console.log('\n' + '='.repeat(94));
  console.log(' O VEREDICTO');
  console.log('='.repeat(94));
  console.log(`  a faixa era .............. «${tituloInicial}»`);
  console.log(`  o \`ended\` disparou ....... ${ultima?.endedVistos ?? 0} vez(es)  ${JSON.stringify(log)}`);
  console.log(`  *** mudou de faixa ....... ${mudou ? 'SIM -> «' + ultima.titulo + '»' : 'NAO'} ***`);
  console.log(`  o que ficou a tocar ...... «${ultima?.titulo}»  t=${ultima?.t} d=${ultima?.d} paused=${ultima?.paused}`);
  console.log(`  o status ................. «${ultima?.status}»`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  // *fecha o painel*
  await ev(cdp, 'fechar o painel', `document.querySelector("#queue-close")?.click(); "ok"`);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
