/**
 * language: JavaScript (ESM) — o spy das setas: o meu handler corre? com que foco?
 * file: sondas/o-spy-das-setas.mjs
 *
 * ===========================================================================
 * O QUE SE QUER SABER
 * ===========================================================================
 * *Depois da cura do menu por teclado:*
 *
 *     ENTER no «…» ..... menuAberto: true · 9 itens · foco em «Ouvir agora»   OK
 *     ARROWDOWN ........ *** o foco NAO se move ***
 *
 * *O `aoTeclar` (o unico `keydown` em **capture**) so' trata o `Escape`* *— *logo
 * nao e' ele que come as setas.*
 *
 * ***Entao o meu handler corre, e o foco nao anda.*** *Esta sonda diz porquê:
 * poe um espia no proprio `document` para registar, a cada `keydown` das setas:*
 *
 *   - a `key`
 *   - o `activeElement` **antes**
 *   - se o evento chegou ao meu handler *(um marcador)*
 *   - o `activeElement` **depois** *(num `setTimeout` 0)*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 45000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(36)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(36)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(36)} ${t && t.length > 380 ? t.slice(0, 380) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(96));
  console.log(' O SPY DAS SETAS');
  console.log('='.repeat(96) + '\n');

  await ev(cdp, 'ir para a biblioteca', 'location.hash = "#/library"; "ok"');
  await espera(2600);

  // ---- instalar o espiao ----
  await ev(cdp, 'instalar o espiao', `(() => {
    window.__teclas = [];
    document.addEventListener("keydown", (e) => {
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
      const m = document.querySelector("#track-context-menu");
      const antes = document.activeElement;
      const registo = {
        key: e.key,
        menuAberto: m ? !m.hidden : null,
        focoAntes: antes ? (antes.textContent || "").trim().slice(0, 24) || antes.tagName : null,
        focoDentroDoMenu: Boolean(m && antes && m.contains(antes)),
        defaultPrevented: e.defaultPrevented,
        depois: null,
      };
      window.__teclas.push(registo);
      setTimeout(() => {
        const d = document.activeElement;
        registo.depois = d ? (d.textContent || "").trim().slice(0, 24) || d.tagName : null;
        registo.defaultPreventedFinal = e.defaultPrevented;
      }, 0);
    }, true);
    return "posto";
  })()`);

  // ---- abrir o menu pelo Enter ----
  await ev(cdp, 'focar o «...» e abrir', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const b = document.querySelector(".track-more");
    if (!b) return "sem botao";
    b.focus();
    b.click();
    await esperar(500);
    const m = document.querySelector("#track-context-menu");
    return { aberto: m ? !m.hidden : null, itens: m ? m.querySelectorAll('[role="menuitem"]').length : 0 };
  })()`);
  await espera(600);

  // ---- a seta, disparada NO ELEMENTO FOCADO (como o browser faria) ----
  const r = await ev(cdp, 'ArrowDown no elemento focado', `(() => {
    const alvo = document.activeElement;
    if (!alvo) return "sem foco";
    const nomes = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')].map((x) => (x.textContent || "").trim().slice(0, 18));
    alvo.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
    return { focadoEra: (alvo.textContent || "").trim().slice(0, 24), itens: nomes };
  })()`);
  void r;
  await espera(400);

  await ev(cdp, 'o que o espiao viu', `window.__teclas`);
  await ev(cdp, 'onde esta o foco agora', `(() => {
    const d = document.activeElement;
    const m = document.querySelector("#track-context-menu");
    return { foco: d ? (d.textContent || "").trim().slice(0, 24) : null, noMenu: Boolean(m && d && m.contains(d)) };
  })()`);

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
