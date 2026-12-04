/**
 * language: JavaScript (ESM) — as TRES PORTAS do `ended`, observadas ao vivo
 * file: sondas/as-tres-portas-do-ended.mjs
 *
 * ===========================================================================
 * O QUE SE QUER SABER
 * ===========================================================================
 * *O operador:* ***«ao terminar a fila e nao ter mais nenhuma … nao se procura
 * mais musicas para continuar ouvindo».***
 *
 * *Ja' se mediu, e todas as hipoteses de LEITURA falharam:*
 *
 *     o autoplay esta' ligado ................. true
 *     a busca do mesmo artista devolve ........ 68-113 itens
 *     o filtro exacto passa ................... 27-42 faixas
 *     o `blocked` do historico nao corta ...... sobram 22-38
 *     o prefetch corre ........................ as faixas sao `playbackType: audio`
 *
 * ***Logo o defeito esta' numa das TRES portas do `ended`:***
 *
 *     ①  isYouTubeTrack() || isSpotifyTrack() || !audioRequest?.isCurrent()
 *     ②  transicaoDeCrossfade.deveIgnorarEnded()
 *     ③  ["complete","expected-limit","unknown-duration","live-ended"].includes(status)
 *
 * A ESTRATEGIA, e porque nao se pode ler de fora
 * ==============================================
 * *O `audio` e' um elemento do DOM — *a sonda pode ouvi-lo.*
 * *Mas as variaveis (`audioRequest`, `transicaoDeCrossfade`, `currentTrack`) sao
 * privadas do modulo `app.js`.*
 *
 * ***Entao a sonda nao le^ as variaveis: ela observa o EFEITO.***
 *
 *   - poe um espião no `ended` do `<audio>`, em **capture** — *corre antes do app*
 *   - espera a faixa acabar
 *   - e depois, em instantes sucessivos, le^ o DOM: *o titulo do player mudou?
 *     o `sourceStatus` disse alguma coisa? a fila mudou?*
 *
 * ***Se o `ended` disparou e o titulo NAO mudou em 12 s, uma das portas fechou.***
 * *E o `sourceStatus` diz qual: a ③ escreve nele.*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(40)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(40)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 240)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(40)} ${t && t.length > 210 ? t.slice(0, 210) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** *O que se ve^ no player, agora.* */
const OLHAR = `(() => {
  const a = document.querySelector("audio");
  const titulo = document.querySelector("#player-title, .player-title, #player-track-title");
  return {
    a: a ? { t: Number(a.currentTime.toFixed(1)), d: Number((a.duration || 0).toFixed(1)), paused: a.paused, ended: a.ended, src: (a.src || "").slice(-40) } : null,
    titulo: titulo ? titulo.textContent.trim().slice(0, 44) : "(sem titulo)",
    status: (document.querySelector("#source-status")?.textContent || "").trim().slice(0, 70),
    espiao: window.__endedVistos || 0,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(96));
  console.log(' AS TRES PORTAS DO `ended` — observadas ao vivo');
  console.log('='.repeat(96) + '\n');

  // ---- 0. o estado de partida ----
  await ev(cdp, 'o player antes', OLHAR);

  // ---- 1. o espiao, em CAPTURE, no <audio> ----
  await ev(cdp, 'instalar o espiao do ended', `(() => {
    if (window.__espiaoPosto) return "ja' estava";
    window.__endedVistos = 0;
    window.__endedLog = [];
    const original = HTMLMediaElement.prototype.addEventListener;
    HTMLMediaElement.prototype.addEventListener = function (tipo, fn, opts) {
      if (tipo === "ended") {
        // *envolvo o handler do app para saber QUANDO ele corre e o que ve^*
        const envolvido = function (evento) {
          window.__endedVistos = (window.__endedVistos || 0) + 1;
          const a = evento.currentTarget;
          window.__endedLog.push({
            quando: Date.now(),
            t: Number((a.currentTime || 0).toFixed(2)),
            d: Number((a.duration || 0).toFixed(2)),
            ratio: a.duration ? Number((a.currentTime / a.duration).toFixed(4)) : null,
          });
          return fn.apply(this, arguments);
        };
        return original.call(this, tipo, envolvido, opts);
      }
      return original.call(this, tipo, fn, opts);
    };
    window.__espiaoPosto = true;
    return "posto";
  })()`);

  // ---- 2. tocar a PRIMEIRA faixa da fila ----
  const antes = await ev(cdp, 'a fila e a faixa actual', `(() => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    return { historico: h.length, primeira: h[0] ? { nome: h[0].name, dur: h[0].durationSeconds } : null };
  })()`);
  void antes;

  await ev(cdp, 'ir para a biblioteca', 'location.hash = "#/library"');
  await espera(1500);

  const tocou = await ev(cdp, 'tocar a 1.a faixa', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const botao = [...document.querySelectorAll("button")].find((b) => /^ouvir$/i.test((b.textContent || "").trim()));
    if (!botao) return "sem botao Ouvir";
    botao.click();
    await esperar(3000);
    const a = document.querySelector("audio");
    return { a: a ? { d: Number((a.duration || 0).toFixed(1)), paused: a.paused } : null };
  })()`);
  void tocou;
  await espera(2500);

  const aTocar = await ev(cdp, 'o que esta a tocar', OLHAR);

  // ---- 3. saltar para PERTO DO FIM, para nao esperar 3 minutos ----
  // *busco para duration - 12: o prefetch tem 15 s de janela, logo dispara.*
  await ev(cdp, 'saltar para 12 s antes do fim', `(() => {
    const a = document.querySelector("audio");
    if (!a || !Number.isFinite(a.duration) || a.duration < 20) return { erro: "sem duracao valida", d: a?.duration };
    a.currentTime = Math.max(0, a.duration - 12);
    return { saltouPara: Number(a.currentTime.toFixed(1)), duracao: Number(a.duration.toFixed(1)) };
  })()`);
  await espera(1500);
  await ev(cdp, 'e o prefetch foi chamado? (status)', OLHAR);

  // ---- 4. esperar o fim, a olhar ----
  console.log('\n  a esperar o fim da faixa (ate 40 s), a olhar a cada 4 s:');
  let mudouDeFaixa = false;
  let primeiroTitulo = aTocar?.titulo ?? "";
  for (let i = 1; i <= 10; i++) {
    await espera(4000);
    const agora = await ev(cdp, `  +${i * 4}s`, OLHAR);
    if (agora && agora.titulo !== primeiroTitulo && primeiroTitulo) {
      mudouDeFaixa = true;
      console.log('\n  *** MUDOU DE FAIXA: ' + primeiroTitulo + '  ->  ' + agora.titulo + ' ***');
      break;
    }
    if (agora?.espiao === 0 && i >= 3) {
      // *ainda nao acabou*
      continue;
    }
  }

  // ---- 5. o veredicto ----
  const fim = await ev(cdp, 'o estado final', OLHAR);
  const log = await ev(cdp, 'o espiao viu', `window.__endedLog`);

  console.log('\n' + '='.repeat(96));
  console.log(' O VEREDICTO');
  console.log('='.repeat(96));
  console.log('  o `ended` disparou .......... ' + (fim?.espiao ?? 0) + ' vez(es)');
  console.log('  mudou de faixa .............. *** ' + mudouDeFaixa + ' ***');
  if (Array.isArray(log) && log.length) {
    for (const l of log) {
      console.log(`     t=${l.t}  d=${l.d}  ratio=${l.ratio}`);
    }
  }
  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
