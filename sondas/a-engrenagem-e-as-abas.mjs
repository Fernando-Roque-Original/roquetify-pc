/**
 * language: JavaScript (ESM) — a engrenagem e as duas abas do diálogo
 * file: sondas/a-engrenagem-e-as-abas.mjs
 *
 * ===========================================================================
 * O QUE O OPERADOR PEDIU
 * ===========================================================================
 * ***«adicione uma engrenagem ao lado de preferencias — *isso vai ser o
 * configurações; *la' vamos tirar o conteudo que esta em preferencias
 * relacionado a chaves api do youtube ou do spotify».***
 * ***«o backup da biblioteca tbm vai pra la».***
 *
 * O que esta sonda mede:
 *   1. a engrenagem existe, **a direita** do botão «Preferências», e e' visivel
 *   2. abrir por «Preferências» -> a aba `preferencias` visivel, e a
 *      `configuracoes` **escondida**; e o título diz «Fontes e aparência»
 *   3. abrir pela engrenagem -> o contrario; e o título diz «Configurações»
 *   4. ***e cada aba tem os blocos certos:***
 *        preferencias .... Aparencia, Disco, Downloads, Nome do visual
 *        configuracoes ... Chave da YouTube, Backup, Spotify
 *   5. e nenhum `id` critico desapareceu (`#youtube-api-key`, `#library-backup-export`, …)
 */

import fs from 'node:fs';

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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 30000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 30000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 800 ? t.slice(0, 800) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const ESTADO = `(() => {
  const d = document.querySelector("#source-dialog");
  if (!d) return "sem #source-dialog";
  const g = document.querySelector("#source-configuracoes");
  const b = document.querySelector("#source-settings");
  const rg = g ? g.getBoundingClientRect() : null;
  const rb = b ? b.getBoundingClientRect() : null;
  const abas = [...d.querySelectorAll(".pref-aba")].map((el) => ({
    aba: el.dataset.aba,
    escondida: el.hidden,
    itens: [...el.querySelectorAll("legend, label[for], .appearance-preset")].map((x) => (x.textContent || "").trim().slice(0, 30)).filter(Boolean).slice(0, 6),
  }));
  return {
    aberto: d.open,
    engrenagem: g ? { x: Math.round(rg.left), w: Math.round(rg.width), h: Math.round(rg.height), visivel: rg.width > 0 } : null,
    preferencias: b ? { x: Math.round(rb.left), w: Math.round(rb.width) } : null,
    engrenagemADireita: (rg && rb) ? rg.left > rb.left : null,
    titulo: (d.querySelector(".dialog-heading h2")?.textContent || "").trim(),
    sobretitulo: (d.querySelector(".dialog-heading small")?.textContent || "").trim(),
    abaMarcada: d.dataset.aba ?? null,
    abas,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1500);

  console.log('='.repeat(98));
  console.log(' A ENGRENAGEM E AS DUAS ABAS');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'fechar o que estiver aberto', `(() => { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); return "ok"; })()`);
  await espera(600);

  // *1. o botao «Preferências»*
  console.log('  ── 1. pelo botão «Preferências» ──');
  await ev(cdp, 'clicar', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(1600);
  await ev(cdp, 'a tela', ESTADO);

  // *2. fechar e abrir pela engrenagem*
  await ev(cdp, 'fechar', `(() => { document.querySelector("#source-dialog").close(); return "ok"; })()`);
  await espera(600);
  console.log('\n  ── 2. pela ENGRENAGEM ──');
  await ev(cdp, 'clicar', `(() => { document.querySelector("#source-configuracoes").click(); return "ok"; })()`);
  await espera(1600);
  await ev(cdp, 'a tela', ESTADO);

  // *3. os ids criticos continuam vivos?*
  console.log('\n  ── 3. os id críticos ──');
  await ev(cdp, 'existem?', `(() => {
    const ids = ["youtube-api-key", "youtube-key-status", "youtube-key-remove", "spotify-link", "spotify-link-open",
                 "library-backup-export", "library-backup-file", "library-backup-inspect", "library-backup-restore", "library-backup-ack",
                 "download-modo", "download-formato", "appearance-theme", "source-dialog-close"];
    const falta = ids.filter((i) => !document.getElementById(i));
    return { total: ids.length, faltam: falta.length ? falta : "nenhum" };
  })()`);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\configuracoes.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('\n  print: ' + caminho);
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
