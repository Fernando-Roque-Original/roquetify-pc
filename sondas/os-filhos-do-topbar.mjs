const lista = await fetch("http://127.0.0.1:9222/json/list").then((r) => r.json());
const alvo = lista.filter((t) => t.type === "page")[0];
const ws = new WebSocket(alvo.webSocketDebuggerUrl);
await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });
let seq = 0; const pend = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.erro(new Error(JSON.stringify(m.error))) : p.ok(m.result); } };
const enviar = (method, params) => new Promise((ok, erro) => { const id = ++seq; pend.set(id, { ok, erro }); ws.send(JSON.stringify({ id, method, params: params || {} })); setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error("timeout")); } }, 30000); });
await enviar("Runtime.enable");
const r = await enviar("Runtime.evaluate", { expression: `(() => {
  const tu = document.querySelector(".topbar");
  const nome = (e) => e.id ? "#" + e.id : (typeof e.className === "string" && e.className ? "." + e.className.split(" ")[0] : e.tagName.toLowerCase());
  const filhos = [...tu.children].map((e) => {
    const b = e.getBoundingClientRect(); const c = getComputedStyle(e);
    return { el: nome(e), top: Math.round(b.top), left: Math.round(b.left), w: Math.round(b.width), h: Math.round(b.height),
             display: c.display, visivel: b.width > 1 && b.height > 1 && c.display !== "none" };
  });
  // *e os netos dos .topbar-actions*
  const acoes = document.querySelector(".topbar-actions");
  const netos = acoes ? [...acoes.children].map((e) => {
    const b = e.getBoundingClientRect(); const c = getComputedStyle(e);
    return { el: nome(e), w: Math.round(b.width), h: Math.round(b.height), display: c.display, hidden: e.hidden, disabled: e.disabled === true };
  }) : [];
  const b2 = tu.getBoundingClientRect();
  return { topbar: { h: Math.round(b2.height), padding: getComputedStyle(tu).padding, gap: getComputedStyle(tu).gap },
           filhos, netos };
})()`, returnByValue: true });
console.log(JSON.stringify(r.result.value, null, 1));
ws.close();
