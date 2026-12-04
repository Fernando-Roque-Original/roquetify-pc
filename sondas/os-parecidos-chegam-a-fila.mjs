/**
 * language: JavaScript (ESM) — a caixa DESLIGADA enche a fila com os parecidos
 * file: sondas/os-parecidos-chegam-a-fila.mjs
 *
 * ===========================================================================
 * O QUE SE PROVA AGORA
 * ===========================================================================
 * *Ate' aqui, caixa desligada = **aviso de fim de fila**. *A fila parava.*
 *
 * *Agora:*
 *
 *     caixa ☑ ligada    -> top do MESMO artista      (o `queueContinuation`)
 *     caixa ☐ desligada -> o artista E os PARECIDOS   (`/api/music-related`)
 *
 * ***O sinal de que funcionou:*** *a fila enche-se com nomes de **outros
 * artistas** — *se so' vier Djonga, o caminho novo nao correu.*
 *
 * O METODO
 * ========
 *   1. desligar a caixa pelo clique real
 *   2. limpar a fila e remover ate' sobrar UMA
 *   3. saltar para o fim e deixar acabar
 *   4. ler a fila: nomes E artistas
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(38)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(38)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 240)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 240 ? t.slice(0, 240) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * *Le^ a fila em memoria do painel — **nome E artista de cada linha**.*
 * *Sem `last-child` nem `:nth` — *leio o texto e separo pelo padrao do painel.*
 */
const A_FILA = `(() => {
  const p = document.querySelector("#queue-panel");
  if (!p) return { erro: "sem painel" };
  const linhas = [...p.querySelectorAll(".queue-list > *")];
  const itens = linhas.map((l) => {
    const txt = (l.innerText || "").replace(/\\s+/g, " ").trim();
    const btn = l.querySelector("button");
    const aria = btn ? (btn.getAttribute("aria-label") || "") : "";
    const nome = aria.replace(/^Remover\\s+/, "").replace(/\\s+da fila$/, "");
    // *o artista e' o texto que sobra depois do titulo*
    const resto = nome && txt.startsWith(nome) ? txt.slice(nome.length).trim() : txt;
    return { nome: nome || txt.slice(0, 34), artista: resto.split(" ").slice(0, 4).join(" ") };
  });
  const a = document.querySelector("audio");
  const t = document.querySelector("#player-title, .player-title, #player-track-title");
  return {
    quantos: itens.length,
    itens,
    aTocar: t ? t.textContent.trim().slice(0, 34) : null,
    t: a ? Number((a.currentTime || 0).toFixed(1)) : null,
    d: a ? Number((a.duration || 0).toFixed(1)) : null,
    status: (document.querySelector("#source-status")?.textContent || "").trim().slice(0, 66),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' OS PARECIDOS CHEGAM A' + " FILA? — caixa DESLIGADA");
  console.log('='.repeat(98) + '\n');

  // ---- 1. desligar a caixa ----
  console.log('  1. DESLIGAR A CAIXA');
  await ev(cdp, 'abrir o painel', `(() => {
    const b = [...document.querySelectorAll("button")].find((x) => /fila|queue/i.test((x.getAttribute("aria-label") || "") + " " + (x.textContent || "")));
    b?.click();
    return "ok";
  })()`);
  await espera(800);
  const caixa = await ev(cdp, 'o estado da caixa', `(() => {
    const c = document.querySelector("#queue-autoplay");
    if (!c) return "sem caixa";
    if (c.checked) c.click();
    return { marcadaAgora: c.checked, guardado: localStorage.getItem("roquetify:autoplay") };
  })()`);
  void caixa;
  await espera(600);
  await ev(cdp, 'confirmar desligada', `(() => ({ marcada: document.querySelector("#queue-autoplay")?.checked, guardado: localStorage.getItem("roquetify:autoplay") }))()`);

  // ---- 2. limpar e deixar UMA ----
  console.log('\n  2. LIMPAR E DEIXAR UMA SO' + " FAIXA");
  await ev(cdp, 'limpar', `document.querySelector("#queue-clear")?.click(); "ok"`);
  await espera(700);
  await ev(cdp, 'ir para a biblioteca e ouvir', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    location.hash = "#/library";
    await esperar(1300);
    const b = [...document.querySelectorAll("button")].find((x) => /^ouvir$/i.test((x.textContent || "").trim()));
    b?.click();
    await esperar(3000);
    return "ok";
  })()`);
  await espera(1200);

  for (let volta = 1; volta <= 5; volta++) {
    const f = await ev(cdp, `  a fila (volta ${volta})`, `(() => [...document.querySelectorAll("#queue-panel .queue-list > *")].length)()`);
    if (!f || f <= 1) break;
    await ev(cdp, '    remover a ultima', `(() => {
      const linhas = [...document.querySelectorAll("#queue-panel .queue-list > *")];
      if (linhas.length <= 1) return "ja'";
      linhas[linhas.length - 1].querySelector("button")?.click();
      return "removi";
    })()`);
    await espera(800);
  }

  const antes = await ev(cdp, 'a fila de partida', A_FILA);

  // ---- 3. saltar ao fim e esperar ----
  console.log('\n  3. A ESPERAR O FIM, COM A CAIXA DESLIGADA');
  await ev(cdp, 'saltar para 14 s do fim', `(() => {
    const a = document.querySelector("audio");
    if (!a || !Number.isFinite(a.duration) || a.duration < 20) return { erro: "sem duracao", d: a?.duration };
    a.currentTime = Math.max(0, a.duration - 14);
    return { saltouPara: Number(a.currentTime.toFixed(1)), d: Number(a.duration.toFixed(1)) };
  })()`);

  let ultima = null;
  for (let i = 1; i <= 14; i++) {
    await espera(5000);
    ultima = await ev(cdp, `  +${i * 5}s`, A_FILA);
    if (ultima && ultima.quantos > (antes?.quantos ?? 1)) {
      console.log(`\n  *** A FILA CRESCEU: ${antes?.quantos} -> ${ultima.quantos} ***`);
      break;
    }
  }

  // ---- 4. O VEREDICTO ----
  console.log('\n' + '='.repeat(98));
  console.log(' O VEREDICTO');
  console.log('='.repeat(98));
  console.log(`  a faixa de partida ...... «${antes?.aTocar}»  (a fila tinha ${antes?.quantos})`);
  console.log(`  a fila agora ............ ${ultima?.quantos} item(ns)`);
  const artistas = new Set((ultima?.itens ?? []).map((i) => i.artista).filter(Boolean));
  console.log(`  *** os artistas na fila: ${JSON.stringify([...artistas])} ***`);
  console.log(`  *** vieram OUTROS artistas? ${artistas.size > 1 ? 'SIM' : 'NAO — so o mesmo'} ***`);
  console.log('\n  a fila:');
  for (const it of (ultima?.itens ?? []).slice(0, 12)) {
    console.log(`    · ${String(it.nome).padEnd(34)} ${it.artista}`);
  }
  console.log(`\n  o status: «${ultima?.status}»`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  // ---- 5. RELIGAR A CAIXA (deixar o app como estava) ----
  await ev(cdp, 'religar a caixa', `(() => {
    const c = document.querySelector("#queue-autoplay");
    if (c && !c.checked) c.click();
    return { marcada: c?.checked, guardado: localStorage.getItem("roquetify:autoplay") };
  })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
