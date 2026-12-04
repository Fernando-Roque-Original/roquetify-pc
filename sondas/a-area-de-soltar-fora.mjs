/**
 * language: JavaScript (ESM) — onde esta' a area de «soltar fora», e onde estao as pastas
 * file: sondas/a-area-de-soltar-fora.mjs
 *
 * ===========================================================================
 * O PROBLEMA QUE O OPERADOR DESCREVEU
 * ===========================================================================
 * ***«so aparece ali e pode acabar caindo dentro de outra pasta; vai que o
 * usuario quer puxar e por mais pra baixo e acabar nao vendo a aba de selecao
 * tracejada».***
 *
 * *A moldura de «raiz» esta' na `.sidebar-favorites` — *e as **pastas estao
 * dentro dela**.* *Logo:*
 *
 *     soltar no VAZIO da lista ....... -> raiz
 *     soltar em cima de uma PASTA .... -> entra/move para a pasta
 *
 * ***O gesto e' o mesmo, e o resultado depende de milimetros.***
 *
 * *Esta sonda mede:*
 *   1. a caixa da lista, e a caixa de cada pasta
 *   2. quanto de lista e' **vazio** (por onde se pode «soltar fora»)
 *   3. onde fica o **cabecalho** e o **espaco abaixo** — *que hoje nao aceitam nada*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 25000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(34)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(34)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`);
    return null;
  }
  const v = r.result?.value;
  console.log(`  ${etiqueta.padEnd(34)} ${JSON.stringify(v)}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(88));
  console.log(' A AREA DE SOLTAR FORA — e onde estao as pastas');
  console.log('='.repeat(88) + '\n');

  // *estado limpo*
  await ev(cdp, 'repor', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem: l.map((p) => ({ tipo: "playlist", id: p.id })) }));
    location.hash = "#/library"; location.reload();
    return "ok";
  })()`);
  await espera(4200);

  // *duas pastas e umas soltas*
  await ev(cdp, 'criar duas pastas', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const criar = async (nome, ids) => {
      const els = [...document.querySelectorAll(".sidebar-favorites > *")].filter((e) => e.dataset?.tipo === "playlist");
      if (ids.length === 2) {
        const alvo = els[1];
        const r = alvo.getBoundingClientRect();
        const dt = new DataTransfer();
        dt.setData("text/plain", "playlist:" + els[0].dataset.id);
        const opts = { bubbles: true, cancelable: true, view: window,
          clientX: Math.round(r.left + r.width / 2), clientY: Math.round(r.top + r.height * 0.85), dataTransfer: dt };
        alvo.dispatchEvent(new DragEvent("dragover", opts));
        alvo.dispatchEvent(new DragEvent("drop", opts));
        await esperar(800);
        return "juntou";
      }
      const solta = document.querySelector('.sidebar-favorites > *[data-tipo="playlist"]');
      if (!solta) return "sem solta";
      const r = solta.getBoundingClientRect();
      solta.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
        clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
      await esperar(450);
      [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
        .find((x) => /criar pasta/i.test(x.textContent || ""))?.click();
      await esperar(700);
      const d = document.querySelector("#playlist-rename-dialog");
      const c = document.querySelector("#playlist-rename-input");
      if (!d || !c) return "sem dialogo";
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      setter.call(c, nome);
      c.dispatchEvent(new Event("input", { bubbles: true }));
      await esperar(120);
      d.querySelector('button[type="submit"]')?.click();
      await esperar(800);
      return "criou " + nome;
    };
    const a = await criar("PASTA-A", [1, 2]);
    const b = await criar("PASTA-B", [1]);
    return { a, b };
  })()`);
  await espera(900);

  const mapa = await ev(cdp, 'o mapa da sidebar', `(() => {
    const cx = (el) => { const r = el.getBoundingClientRect();
      return { y: Math.round(r.top), h: Math.round(r.height), baixo: Math.round(r.bottom) }; };
    const caixa = document.querySelector(".sidebar-favorites");
    const aside = document.querySelector("aside.sidebar");
    const head = document.querySelector(".sidebar-library-heading");
    const itens = [...caixa.children].map((el) => ({
      tipo: el.dataset?.tipo || "?", nome: (el.querySelector("strong") || {}).textContent || "", ...cx(el),
    }));
    const rc = caixa.getBoundingClientRect();
    const ra = aside.getBoundingClientRect();
    const rh = head ? head.getBoundingClientRect() : null;
    // *quanto de lista e' VAZIO? = altura da lista menos a soma dos itens*
    const somaItens = itens.reduce((s, i) => s + i.h, 0);
    return {
      aTela: { h: Math.round(window.innerHeight) },
      oAside: { y: Math.round(ra.top), h: Math.round(ra.height), baixo: Math.round(ra.bottom) },
      oCabecalho: rh ? { y: Math.round(rh.top), h: Math.round(rh.height), baixo: Math.round(rh.bottom) } : "sem cabecalho",
      aLista: { y: Math.round(rc.top), h: Math.round(rc.height), baixo: Math.round(rc.bottom) },
      osItens: itens,
      alturaDosItens: somaItens,
      vazioNaLista: Math.round(rc.height - somaItens),
      espacoAbaixoDaLista: rh ? Math.round(ra.bottom - rc.bottom) : null,
    };
  })()`);

  if (mapa && !mapa.erro) {
    console.log('  a tela .............. ' + mapa.aTela.h + 'px');
    console.log('  o aside ............. y=' + mapa.oAside.y + '  h=' + mapa.oAside.h + '  baixo=' + mapa.oAside.baixo);
    console.log('  o cabecalho ......... ' + JSON.stringify(mapa.oCabecalho));
    console.log('  a LISTA ............. y=' + mapa.aLista.y + '  h=' + mapa.aLista.h + '  baixo=' + mapa.aLista.baixo);
    console.log('  *** vazio na lista: ' + mapa.vazioNaLista + 'px   ·   abaixo da lista: ' + mapa.espacoAbaixoDaLista + 'px ***');
    console.log('  os itens:');
    for (const i of mapa.osItens) {
      console.log('    ' + i.tipo.padEnd(9) + String(i.nome).padEnd(34) + 'y=' + String(i.y).padStart(4) + ' h=' + String(i.h).padStart(3));
    }
  }

  console.log('\n' + '='.repeat(88));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
