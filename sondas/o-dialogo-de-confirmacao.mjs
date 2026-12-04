/**
 * language: JavaScript (ESM) — o dialogo de confirmacao, e o print dele
 * file: sondas/o-dialogo-de-confirmacao.mjs
 *
 * ===========================================================================
 * O PEDIDO
 * ===========================================================================
 * *O operador, com print do `window.confirm` do Windows:* ***«deixa mais bonito
 * esse painel de confirmacao de Exclusao».***
 *
 * *O dialogo novo e' o `#confirmar-dialog`.* O que se mede:
 *   1. abre com o titulo, a mensagem e o detalhe certos
 *   2. os botoes pela ordem que se ve': Cancelar a' esquerda, Excluir a' direita
 *   3. **Cancelar** fecha e NAO apaga
 *   4. **Excluir** apaga *(e so' quem se chama)*
 */

import fs from 'node:fs';

const SAIDA = 'C:/Users/ferna/Desktop/03 - Projetos e Código/Roquetify/APP/backups/analise-visual';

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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 25000);
  });
  return { ws, enviar, alvo, eventos };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(38)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(38)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 200 ? t.slice(0, 200) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(90));
  console.log(' O DIALOGO DE CONFIRMACAO');
  console.log('='.repeat(90) + '\n');

  await ev(cdp, 'ir para biblioteca', 'location.hash = "#/library"');
  await espera(1500);

  const ids = await ev(cdp, 'quem vai ser excluido', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    return l.map((p) => ({ id: p.id, nome: p.nome }));
  })()`);
  if (!ids?.length) { console.log('  sem playlists [' + JSON.stringify(ids) + ']'); try { cdp.ws.close(); } catch { /* ok */ } return; }

  // *pego na ULTIMA playlist — *a mais provavel de ser lixo de sonda*
  const alvo = ids[ids.length - 1];

  // ---- 1. abrir pelo botao direito -> Excluir ----
  const abriu = await ev(cdp, 'abrir o menu e clicar em Excluir', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const el = document.querySelector('.sidebar-favorites > *[data-id="${alvo.id}"]');
    if (!el) return "sem a linha da playlist";
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    await esperar(450);
    const b = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
      .find((x) => /excluir/i.test(x.textContent || ""));
    if (!b) return "sem item Excluir";
    b.click();
    await esperar(500);
    return "cliquei";
  })()`);
  void abriu;
  await espera(400);

  const dentro = await ev(cdp, 'o que o dialogo diz', `(() => {
    const d = document.querySelector("#confirmar-dialog");
    if (!d) return { erro: "sem dialogo" };
    const btns = [...d.querySelectorAll(".dialog-actions button")]
      .map((b) => ({ id: b.id, txt: b.textContent.trim(), x: Math.round(b.getBoundingClientRect().left) }))
      .sort((a, b) => a.x - b.x);
    return {
      aberto: d.open,
      titulo: document.querySelector("#confirmar-titulo")?.textContent,
      mensagem: document.querySelector("#confirmar-mensagem")?.textContent,
      detalhe: document.querySelector("#confirmar-detalhe")?.textContent,
      detalheEscondido: document.querySelector("#confirmar-detalhe")?.hidden,
      ordemQueSeVe: btns.map((b) => b.txt),
      ordemNoDom: [...d.querySelectorAll(".dialog-actions button")].map((b) => b.textContent.trim()),
      focoEm: document.activeElement?.id,
    };
  })()`);
  void dentro;

  // ---- o print ----
  console.log('\n     print ..... ' + await (async () => {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/CONFIRMAR-EXCLUIR.png`;
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  })());

  // ---- 2. CANCELAR nao apaga ----
  await ev(cdp, 'clicar em CANCELAR', `(() => {
    document.querySelector("#confirmar-cancelar")?.click();
    return "cliquei";
  })()`);
  await espera(500);
  await ev(cdp, 'a playlist ainda la?', `(() => {
    const d = document.querySelector("#confirmar-dialog");
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    return { dialogoFechou: !d?.open, aindaExiste: l.some((p) => p.id === "${alvo.id}") };
  })()`);

  // ---- 3. EXCLUIR apaga ----
  await ev(cdp, 'abrir outra vez', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const el = document.querySelector('.sidebar-favorites > *[data-id="${alvo.id}"]');
    if (!el) return "sem linha";
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    await esperar(450);
    [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
      .find((x) => /excluir/i.test(x.textContent || ""))?.click();
    await esperar(500);
    return "ok";
  })()`);
  await espera(400);
  await ev(cdp, 'clicar em EXCLUIR', `(() => {
    const b = document.querySelector("#confirmar-ok");
    if (!b) return "sem botao";
    b.click();
    return "cliquei";
  })()`);
  await espera(800);
  await ev(cdp, 'e agora?', `(() => {
    const d = document.querySelector("#confirmar-dialog");
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    return { dialogoFechou: !d?.open, aindaExiste: l.some((p) => p.id === "${alvo.id}"), ficaram: l.map((p) => p.nome) };
  })()`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(90));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
