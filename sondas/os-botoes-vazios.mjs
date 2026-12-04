/**
 * language: JavaScript (ESM) — os botoes VAZIOS ao lado do comentario
 * file: sondas/os-botoes-vazios.mjs
 *
 * ===========================================================================
 * O PRINT DO OPERADOR
 * ===========================================================================
 * *Depois do icone do comentario ha' **dois circulos brancos vazios** — *sem
 * icone nenhum.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — lista os botoes e diz quais nao tem icone
 * ===========================================================================
 * *Percorre os `<button>` da barra de controlo, e para cada um:*
 *
 *     o id, o aria-label, e SE o `<svg>` tem filhos que desenham
 *
 * ***Um `path` com `d` vazio, ou um `<svg>` sem filhos, e' um botao mudo.***
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const pag = lista.filter((t) => t.type === 'page');
  const alvo = pag.find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173')) || pag[0];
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
  });
  return { ws, enviar, alvo };
}

const FUNCAO = `
() => {
  const saida = [];
  for (const b of document.querySelectorAll('button')) {
    const r = b.getBoundingClientRect();
    // *so' os da barra de baixo (o transporte do player)*
    if (r.width === 0 || r.height === 0) continue;
    if (r.top < window.innerHeight * 0.75) continue;
    const svg = b.querySelector('svg');
    let filhos = 0;
    let temD = false;
    if (svg) {
      filhos = svg.children.length;
      for (const c of svg.querySelectorAll('path,line,polyline,polygon,circle,rect')) {
        const d = c.getAttribute('d');
        if (c.tagName.toLowerCase() === 'path') {
          if (d && d.trim().length > 2) temD = true;
        } else {
          temD = true;
        }
      }
    }
    saida.push({
      id: b.id || '(sem id)',
      classe: (b.className || '').toString().slice(0, 40),
      rotulo: b.getAttribute('aria-label') || b.title || '-',
      texto: (b.textContent || '').trim().slice(0, 20),
      svg: !!svg,
      filhos,
      desenha: temD,
      x: Math.round(r.left),
      largura: Math.round(r.width),
      fundo: getComputedStyle(b).backgroundColor,
    });
  }
  return saida;
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 500));

  console.log('='.repeat(92));
  console.log(' OS BOTOES DA BARRA DE BAIXO — e quais estao MUDOS');
  console.log('='.repeat(92) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 30000,
  });
  const v = r.result.value;

  if (!Array.isArray(v)) {
    console.log('  [erro] ' + JSON.stringify(v).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  let mudos = 0;
  for (const b of v) {
    const marca = b.desenha || b.texto ? '  ' : '!!';
    if (!b.desenha && !b.texto) mudos++;
    console.log('  ' + marca + ' #' + b.id.padEnd(18)
      + ' x=' + String(b.x).padStart(5)
      + '  svg=' + (b.svg ? String(b.filhos) + ' filhos' : 'nao').padEnd(10)
      + '  desenha=' + (b.desenha ? 'sim' : 'NAO').padEnd(4)
      + '  «' + b.rotulo.slice(0, 28) + '»');
  }

  console.log('\n' + '='.repeat(92));
  console.log('  os botoes MUDOS (sem svg a desenhar e sem texto): ' + mudos);
  if (mudos) console.log('  >>> sao esses os dois circulos vazios do print.');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
