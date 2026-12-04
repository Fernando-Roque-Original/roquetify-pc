/**
 * language: JavaScript (ESM) — o atalho, lido DEPOIS de o IPC responder
 * file: sondas/o-atalho-com-espera.mjs
 *
 * ===========================================================================
 * O QUE A SONDA ANTERIOR MEDIU, e porque estava errada
 * ===========================================================================
 *     inicial ......... `aria-pressed: false`
 *     Ctrl+Alt+M #1 ... `aria-pressed: ***false***`   <- *parecia falhar*
 *     Ctrl+Alt+M #2 ... `aria-pressed: ***true***`
 *
 * ***Mas o `pintarOEstadoDaJanela()` so' corre **depois** de o IPC responder:***
 *
 *     janelaMaximizar.addEventListener("click", async () => {
 *       const resposta = await pedirAJanela("maximizar");   <- ***IPC assincrono***
 *       pintarOEstadoDaJanela(resposta);                    <- *so' aqui o aria muda*
 *     });
 *
 * *Logo a sonda lia o `aria` **antes** da resposta do `main.mjs`.*
 *
 * O que esta sonda faz, e e' a medicao certa:
 *   1. le^ o `aria` e o **estado real da janela** (via `janelaEstado()`)
 *   2. dispara `Ctrl+Alt+M`
 *   3. espera **4 s** (o IPC responde em milissegundos; 4 s e' folga)
 *   4. le^ outra vez  -> *o estado da janela TEM de ter mudado*
 *   5. repete, e confirma que alterna
 */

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
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(26)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`); return null; }
  const v = r.result?.value;
  console.log(`  ${etiqueta.padEnd(26)} ${JSON.stringify(v)}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const ESTADO = `(async () => {
  const estado = await globalThis.roquetifyDesktop?.janelaEstado?.().catch(() => null);
  return {
    dialogo: document.querySelector("dialog[open]")?.id ?? "nenhum",
    ariaPressed: document.querySelector("#janela-maximizar")?.getAttribute("aria-pressed"),
    ariaLabel: document.querySelector("#janela-maximizar")?.getAttribute("aria-label"),
    janela: estado ? { maximizada: estado.maximizada } : "sem ponte",
  };
})()`;

const ATALHO = `(() => {
  document.dispatchEvent(new KeyboardEvent("keydown", {
    key: "m", code: "KeyM", ctrlKey: true, altKey: true, bubbles: true, cancelable: true,
  }));
  return "enviado";
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O ATALHO, com 4 s de espera e o estado REAL da janela');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, '0. fechar tudo', `(() => {
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    return "ok";
  })()`);
  await espera(700);
  await ev(cdp, '1. abrir as Preferências', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(2200);

  console.log('  ── A · antes ──');
  const A = await ev(cdp, 'estado', ESTADO);

  console.log('\n  ── B · Ctrl+Alt+M #1, e esperar 4 s ──');
  await ev(cdp, 'disparar', ATALHO);
  await espera(4000);
  const B = await ev(cdp, 'estado', ESTADO);

  console.log('\n  ── C · Ctrl+Alt+M #2, e esperar 4 s ──');
  await ev(cdp, 'disparar', ATALHO);
  await espera(4000);
  const C = await ev(cdp, 'estado', ESTADO);

  console.log('\n  ── O VEREDICTO ──');
  const maximizadaA = A?.janela?.maximizada;
  const maximizadaB = B?.janela?.maximizada;
  const maximizadaC = C?.janela?.maximizada;
  console.log(`     A  janela.maximizada: ${maximizadaA}`);
  console.log(`     B  janela.maximizada: ${maximizadaB}   ${maximizadaB !== maximizadaA ? '*** MUDOU (o atalho funciona) ***' : '*** nao mudou ***'}`);
  console.log(`     C  janela.maximizada: ${maximizadaC}   ${maximizadaC !== maximizadaB ? '*** MUDOU OUTRA VEZ (alterna) ***' : '*** nao mudou ***'}`);
  console.log(`     diálogo sempre aberto? ${A?.dialogo === 'source-dialog' && B?.dialogo === 'source-dialog' && C?.dialogo === 'source-dialog' ? '*** sim ***' : 'nao'}`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
