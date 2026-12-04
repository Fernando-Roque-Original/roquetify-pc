/**
 * language: JavaScript (ESM) — o FIM DA FILA a serio, com rede para voltar atras
 * file: sondas/o-fim-da-fila-a-serio.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA E' DIFERENTE DA ANTERIOR
 * ===========================================================================
 * *A anterior tocou «SOLTO» e a fila **avancou sozinha** para «Pos (Ao Vivo)».*
 * *Mas nao se sabia se «Pos» ja' estava na fila ou se foi **buscada** pelo
 * `queue-continuation`.* ***As duas coisas parecem iguais a olhar.***
 *
 * *Agora esvazia-se a fila ate' **uma so' faixa** — *a ultima.* *Quando ela
 * acabar, **nao ha' proxima**: ou o `queue-continuation` age, ou o silencio fica.*
 *
 * REDE DE SEGURANCA, e e' o mais importante aqui
 * ==============================================
 *   1. grava a fila inteira num ficheiro ANTES de mexer
 *   2. deixa so' uma faixa
 *   3. toca, observa, e **reporta**
 *   4. repoe a fila exactamente como estava
 *   5. e confirma que ficou igual, lendo outra vez
 *
 * *Se o passo 4 falhar por qualquer razao, o ficheiro do passo 1 tem tudo.*
 */

import fs from 'node:fs';

const PASTA = 'C:/Users/ferna/Desktop/03 - Projetos e Código/Roquetify/backups';
const FILA = `${PASTA}/fila-guardada-antes-do-teste.json`;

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
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 210 ? t.slice(0, 210) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const OLHAR = `(() => {
  const a = document.querySelector("audio");
  const titulo = document.querySelector("#player-title, .player-title, #player-track-title");
  return {
    t: a ? Number((a.currentTime || 0).toFixed(1)) : null,
    d: a ? Number((a.duration || 0).toFixed(1)) : null,
    paused: a ? a.paused : null,
    titulo: titulo ? titulo.textContent.trim().slice(0, 40) : "(sem)",
    status: (document.querySelector("#source-status")?.textContent || "").trim().slice(0, 70),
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
  console.log(' O FIM DA FILA A SERIO');
  console.log('='.repeat(96) + '\n');

  // =====================================================================
  // 1. GUARDAR A FILA
  // =====================================================================
  console.log('  1. GUARDAR A FILA');
  const guardada = await ev(cdp, 'a fila no armazenamento', `(() => {
    const bruto = localStorage.getItem("roquetify:playlist-queue");
    return { existe: bruto !== null, bytes: (bruto || "").length, amostra: (bruto || "").slice(0, 120) };
  })()`);
  void guardada;

  const fila = await ev(cdp, 'a fila EXPORTAVEL', `(() => {
    // *o app guarda a fila no armazenamento se o fizer; se nao, leio do DOM*
    const bruto = localStorage.getItem("roquetify:playlist-queue");
    if (bruto) { try { return { fonte: "localStorage", itens: JSON.parse(bruto) }; } catch (e) {} }
    // *o painel da fila mostra os itens — leio de la*
    const painel = document.querySelector("#queue-panel");
    return { fonte: painel ? "painel" : "nenhuma", existePainel: Boolean(painel) };
  })()`);

  if (fila?.fonte !== "localStorage") {
    console.log('\n  *** A fila NAO esta no localStorage ***');
    console.log('  fonte: ' + JSON.stringify(fila));
    console.log('\n  Nao vou mexer na fila sem saber guarda-la. Paro aqui.');
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  fs.writeFileSync(FILA, JSON.stringify({ quando: new Date().toISOString(), itens: fila.itens }, null, 2), 'utf8');
  console.log(`  *** a fila completa (${fila.itens.length} itens) foi para ${FILA} ***`);

  // =====================================================================
  // 2. DEIXAR UMA SO' FAIXA
  // =====================================================================
  console.log('\n  2. DEIXAR UMA SO' + " FAIXA");
  const soUma = await ev(cdp, 'deixar a ultima sozinha', `(() => {
    const itens = JSON.parse(localStorage.getItem("roquetify:playlist-queue") || "[]");
    if (!Array.isArray(itens) || !itens.length) return { erro: "fila vazia" };
    const ultima = itens[itens.length - 1];
    localStorage.setItem("roquetify:playlist-queue", JSON.stringify([ultima]));
    return { eramItens: itens.length, ficou: 1, nome: ultima.name || ultima.nome, dur: ultima.durationSeconds };
  })()`);
  void soUma;

  // *o app so' le^ a fila ao arrancar — *recarregar para ele ver a fila nova*
  await ev(cdp, 'recarregar', 'location.reload(); "ok"');
  await espera(4500);

  const viu = await ev(cdp, 'a fila que o app ve^', `(() => {
    const p = document.querySelector("#queue-panel");
    const itens = p ? [...p.querySelectorAll("[data-queue-index], li")].length : null;
    return { painelExiste: Boolean(p), itensNoPainel: itens, fila: JSON.parse(localStorage.getItem("roquetify:playlist-queue") || "[]").length };
  })()`);
  void viu;

  // =====================================================================
  // 3. TOCAR E OBSERVAR
  // =====================================================================
  console.log('\n  3. TOCAR A ULTIMA FAIXA ATE' + " AO FIM");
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

  await ev(cdp, 'tocar', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const botao = [...document.querySelectorAll("button")].find((b) => /^ouvir$/i.test((b.textContent || "").trim()));
    if (!botao) return "sem botao Ouvir";
    botao.click();
    await esperar(3000);
    const a = document.querySelector("audio");
    return { d: a ? Number((a.duration || 0).toFixed(1)) : null, paused: a?.paused };
  })()`);
  await espera(2000);

  const antesDeSaltar = await ev(cdp, 'a tocar agora', OLHAR);
  await ev(cdp, 'saltar para 10 s do fim', `(() => {
    const a = document.querySelector("audio");
    if (!a || !Number.isFinite(a.duration) || a.duration < 15) return { erro: "sem duracao", d: a?.duration };
    a.currentTime = Math.max(0, a.duration - 10);
    return { saltouPara: Number(a.currentTime.toFixed(1)) };
  })()`);

  console.log('\n  a esperar o fim (ate' + " 60 s), a olhar a cada 5 s:");
  const tituloInicial = antesDeSaltar?.titulo ?? "";
  let mudou = false;
  let observacoes = [];
  for (let i = 1; i <= 12; i++) {
    await espera(5000);
    const o = await ev(cdp, `  +${i * 5}s`, OLHAR);
    observacoes.push({ t: i * 5, ...o });
    if (o && o.titulo && o.titulo !== tituloInicial) {
      mudou = true;
      console.log(`\n  *** MUDOU: «${tituloInicial}» -> «${o.titulo}» ***`);
      break;
    }
  }

  // ---- o veredicto ----
  const fim = await ev(cdp, 'o estado final', OLHAR);
  const filaDepois = await ev(cdp, 'a fila DEPOIS', `(() => {
    const itens = JSON.parse(localStorage.getItem("roquetify:playlist-queue") || "[]");
    return { quantos: itens.length, nomes: itens.slice(0, 4).map((i) => i.name || i.nome) };
  })()`);
  void filaDepois;

  console.log('\n' + '='.repeat(96));
  console.log(' O VEREDICTO — o fim da fila');
  console.log('='.repeat(96));
  console.log(`  a ultima faixa era ....... «${tituloInicial}»`);
  console.log(`  o \`ended\` disparou ....... ${fim?.endedVistos ?? 0} vez(es)`);
  console.log(`  *** mudou de faixa ....... ${mudou ? 'SIM -> «' + (observacoes[observacoes.length - 1]?.titulo || '?') + '»' : 'NAO — a fila morreu em silencio'} ***`);
  console.log(`  o status final ........... «${fim?.status || ''}»`);

  // =====================================================================
  // 4. REPOR A FILA
  // =====================================================================
  console.log('\n  4. REPOR A FILA');
  const itensGuardados = JSON.parse(fs.readFileSync(FILA, 'utf8')).itens;
  const reposto = await ev(cdp, 'repor (contando)', `(() => {
    localStorage.setItem("roquetify:playlist-queue", ${JSON.stringify(JSON.stringify(itensGuardados))});
    const lido = JSON.parse(localStorage.getItem("roquetify:playlist-queue") || "[]");
    return { reposto: lido.length, igualAoGuardado: lido.length === ${itensGuardados.length} };
  })()`);
  void reposto;
  await ev(cdp, 'recarregar', 'location.reload(); "ok"');
  await espera(4000);
  await ev(cdp, 'a fila final', `(() => JSON.parse(localStorage.getItem("roquetify:playlist-queue") || "[]").length)()`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
