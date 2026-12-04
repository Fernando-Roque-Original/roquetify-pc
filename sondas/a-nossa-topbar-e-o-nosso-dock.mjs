const lista = await fetch("http://127.0.0.1:9222/json/list").then((r) => r.json());
const alvo = lista.filter((t) => t.type === "page")[0];
if (!alvo) { console.log("  *** sem pagina (o app esta no ecra de ajuda?) ***"); process.exit(0); }
const ws = new WebSocket(alvo.webSocketDebuggerUrl);
await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });
let seq = 0; const pend = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.erro(new Error(JSON.stringify(m.error))) : p.ok(m.result); } };
const enviar = (method, params) => new Promise((ok, erro) => { const id = ++seq; pend.set(id, { ok, erro }); ws.send(JSON.stringify({ id, method, params: params || {} })); setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error("timeout")); } }, 30000); });
await enviar("Runtime.enable");
const r = await enviar("Runtime.evaluate", { expression: `(() => {
  const medir = (sel) => { const e = document.querySelector(sel); if (!e) return null;
    const b = e.getBoundingClientRect(); const c = getComputedStyle(e);
    return { w: Math.round(b.width), h: Math.round(b.height), padding: c.padding, display: c.display }; };
  return {
    janela: innerWidth + "x" + innerHeight,
    topbar: medir(".topbar"),
    nav: medir(".primary-nav"),
    dock: medir(".player-dock"),
    miniPlayer: medir(".now-playing"),
    cartao: medir(".result-card, article"),
    rota: location.hash,
  };
})()`, returnByValue: true });
console.log(JSON.stringify(r.result.value, null, 1));
ws.close();
