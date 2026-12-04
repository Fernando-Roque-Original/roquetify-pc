// ===========================================================================
// SONDA — roda a medicao de WebCrypto num Chrome REAL, via CDP
// ===========================================================================
// Sem Playwright e sem puppeteer: so `node:http` para servir e `node:net` +
// WebSocket cru para falar CDP. O motivo de nao instalar nada: **o numero que
// interessa e do navegador do usuario**, e adicionar uma dependencia de
// automacao nao muda esse numero — so muda quem o mediu.
//
// O Chrome e subido com `--user-data-dir` proprio (nao toca no perfil do
// operador) e com `--headless=new`, que roda o motor V8 completo.
//
// Uso: node sondas/cifra-medicao/rodar-webcrypto.mjs
// ===========================================================================
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { connect } from "node:net";
import { randomBytes, createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join, extname } from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";

const AQUI = dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.REA_BROWSER_EXECUTABLE
  || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const MIMES = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".js": "text/javascript; charset=utf-8" };

// ---------------------------------------------------------------------------
// 1. Servidor estatico minimo, so para dar uma origem segura (localhost)
// ---------------------------------------------------------------------------
const servidor = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const alvo = join(AQUI, decodeURIComponent(url.pathname.replace(/^\/+/, "")) || "webcrypto.html");
    if (!alvo.startsWith(AQUI)) { res.writeHead(403).end("fora"); return; }
    const corpo = await readFile(alvo);
    res.writeHead(200, { "content-type": MIMES[extname(alvo)] ?? "application/octet-stream" });
    res.end(corpo);
  } catch (e) {
    res.writeHead(404).end(String(e?.message));
  }
});
await new Promise((r) => servidor.listen(0, "127.0.0.1", r));
const PORTA = servidor.address().port;
const URL_ALVO = `http://127.0.0.1:${PORTA}/webcrypto.html`;
console.log(`[sonda] servidor em ${URL_ALVO}`);

// ---------------------------------------------------------------------------
// 2. Chrome com porta de depuracao
// ---------------------------------------------------------------------------
const PORTA_CDP = 9333 + Math.floor(Math.random() * 200);
const perfil = await mkdtemp(join(tmpdir(), "roquetify-cifra-"));
const chrome = spawn(CHROME, [
  "--headless=new",
  `--remote-debugging-port=${PORTA_CDP}`,
  `--user-data-dir=${perfil}`,
  "--no-first-run", "--no-default-browser-check", "--disable-extensions",
  "--disable-background-networking", "--disable-sync",
  "--js-flags=--expose-gc",
  URL_ALVO,
], { stdio: ["ignore", "pipe", "pipe"] });

let logChrome = "";
chrome.stderr.on("data", (b) => { logChrome += b.toString(); });

async function esperarCDP() {
  for (let i = 0; i < 120; i += 1) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORTA_CDP}/json/version`);
      if (r.ok) return await r.json();
    } catch { /* ainda subindo */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`CDP nao subiu em 30 s. stderr do chrome:\n${logChrome.slice(-2000)}`);
}
const versao = await esperarCDP();
console.log(`[sonda] ${versao.Browser}  CDP ${PORTA_CDP}`);

// ---------------------------------------------------------------------------
// 3. Cliente WebSocket CRU — sem dependencia
// ---------------------------------------------------------------------------
function abrirWS(url) {
  const u = new URL(url);
  const sock = connect(Number(u.port), u.hostname);
  const chave = randomBytes(16).toString("base64");
  return new Promise((resolve, reject) => {
    // -------------------------------------------------------------------
    // DOIS buffers, de proposito
    // -------------------------------------------------------------------
    // `cru`  : o fluxo de bytes como ELE CHEGOU. O handshake e lido daqui.
    // `buf`  : so os bytes DEPOIS do handshake — os frames.
    //
    // A v1 usava um buffer unico para as duas coisas. Como os handlers de
    // `data` sao inscritos em momentos diferentes, o parser de frames comecava
    // a consumir o buffer ANTES de o handshake ser recortado — e a sonda lia o
    // FIM do handshake antes do INICIO. Separar os dois elimina a ambiguidade
    // em vez de depender da ordem de inscricao.
    const cru = [];
    let buf = Buffer.alloc(0);
    let handshakePronto = false;
    let resolvido = false;
    const pendentes = new Map();
    let proximoId = 1;
    const eventos = [];

    const api = {
      eventos,
      enviar(metodo, params = {}) {
        const id = proximoId++;
        const payload = Buffer.from(JSON.stringify({ id, method: metodo, params }));
        const mascara = randomBytes(4);
        const cab = [];
        cab.push(0x81);
        if (payload.length < 126) cab.push(0x80 | payload.length);
        else if (payload.length < 65536) { cab.push(0x80 | 126); cab.push(payload.length >> 8, payload.length & 0xff); }
        else { cab.push(0x80 | 127); const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(payload.length)); cab.push(...b); }
        const mascarado = Buffer.from(payload);
        for (let i = 0; i < mascarado.length; i += 1) mascarado[i] ^= mascara[i % 4];
        sock.write(Buffer.concat([Buffer.from(cab), mascara, mascarado]));
        return new Promise((res, rej) => pendentes.set(id, { res, rej }));
      },
      fechar() { try { sock.destroy(); } catch { /* ok */ } },
    };

    function consumir() {
      while (true) {
        if (buf.length < 2) return;
        const b1 = buf[1];
        const opcode = buf[0] & 0x0f;
        let len = b1 & 0x7f;
        let off = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
        else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        if (buf.length < off + len) return;
        const dados = buf.subarray(off, off + len);
        buf = buf.subarray(off + len);
        if (opcode === 0x8) { api.fechar(); return; }
        if (opcode === 0x9) { sock.write(Buffer.from([0x8a, 0x80, 0, 0, 0, 0])); continue; }
        if (opcode !== 0x1) continue;
        try {
          const msg = JSON.parse(dados.toString("utf8"));
          if (msg.id && pendentes.has(msg.id)) {
            const p = pendentes.get(msg.id);
            pendentes.delete(msg.id);
            msg.error ? p.rej(new Error(JSON.stringify(msg.error))) : p.res(msg.result);
          } else if (msg.method) eventos.push(msg);
        } catch { /* frame parcial de outro tipo */ }
      }
    }

    // ---------------------------------------------------------------------
    // UM unico handler de `data`, e ele faz a transicao handshake -> frames
    // ---------------------------------------------------------------------
    // Ordem de chegada preservada. O handshake e recortado UMA vez; dali em
    // diante todo byte vai para `buf`, que so contem frames.
    const FIM = String.fromCharCode(13, 10, 13, 10);
    sock.on("data", (d) => {
      cru.push(Buffer.from(d));
      if (!handshakePronto) {
        const inteiro = Buffer.concat(cru);
        const fim = inteiro.indexOf(FIM);
        if (fim < 0) return;                         // handshake ainda incompleto
        const linhaStatus = inteiro.toString("latin1").split(FIM.slice(0, 2))[0];
        if (!/^HTTP\/1\.1 101\b/.test(linhaStatus)) {
          reject(new Error(`status inesperado: ${JSON.stringify(linhaStatus)}`));
          return;
        }
        handshakePronto = true;
        buf = Buffer.from(inteiro.subarray(fim + 4)); // sobra pode ja ter frames
      } else {
        buf = Buffer.concat([buf, d]);
      }
      consumir();
      if (handshakePronto && !resolvido) { resolvido = true; resolve(api); }
    });
    sock.on("error", (e) => { if (!handshakePronto) reject(e); });
    sock.on("connect", () => {
      sock.write(
        `GET ${u.pathname} HTTP/1.1\r\nHost: ${u.hostname}:${u.port}\r\nUpgrade: websocket\r\n` +
        `Connection: Upgrade\r\nSec-WebSocket-Key: ${chave}\r\nSec-WebSocket-Version: 13\r\n\r\n`
      );
    });
  });
}

// ---------------------------------------------------------------------------
// 4. Acha o alvo e executa
// ---------------------------------------------------------------------------
let alvos = [];
for (let i = 0; i < 60; i += 1) {
  alvos = await (await fetch(`http://127.0.0.1:${PORTA_CDP}/json/list`)).json();
  if (alvos.some((t) => t.type === "page" && t.url.startsWith("http://127.0.0.1"))) break;
  await new Promise((r) => setTimeout(r, 250));
}
const alvo = alvos.find((t) => t.type === "page" && t.url.startsWith("http://127.0.0.1"));
if (!alvo) throw new Error(`nenhum alvo de pagina. Alvos: ${JSON.stringify(alvos.map((t) => [t.type, t.url]))}`);
console.log(`[sonda] alvo: ${alvo.url}`);

const ws = await abrirWS(alvo.webSocketDebuggerUrl);
await ws.enviar("Runtime.enable");

// Espera a medicao terminar, lendo a flag global.
let saida = "";
let ok = null;
for (let i = 0; i < 240; i += 1) {
  const r = await ws.enviar("Runtime.evaluate", {
    expression: "JSON.stringify({ok: globalThis.__CIFRA_OK__ ?? null, txt: globalThis.__CIFRA_MEDICAO__ ?? document.getElementById('saida')?.textContent ?? ''})",
    returnByValue: true,
  });
  const v = JSON.parse(r.result.value);
  saida = v.txt ?? "";
  ok = v.ok;
  if (ok !== null) break;
  await new Promise((r2) => setTimeout(r2, 500));
}

// Numeros estruturados, para o relatorio citar sem copiar texto de tela.
const estruturado = await ws.enviar("Runtime.evaluate", {
  expression: "JSON.stringify({ heap: performance.memory ? {used: performance.memory.usedJSHeapSize, total: performance.memory.totalJSHeapSize} : null, ua: navigator.userAgent, secure: isSecureContext, cores: navigator.hardwareConcurrency, deviceMemGB: navigator.deviceMemory ?? null })",
  returnByValue: true,
});

console.log("\n" + "=".repeat(96));
console.log("SAIDA DA MEDICAO NO CHROME REAL");
console.log("=".repeat(96));
console.log(saida);
console.log("\n" + "-".repeat(96));
console.log("CONTEXTO DO NAVEGADOR");
console.log("-".repeat(96));
console.log(JSON.stringify(JSON.parse(estruturado.result.value), null, 2));

const sha = createHash("sha256").update(saida).digest("hex");
console.log(`\n[done] ok=${ok}  sha256 da saida=${sha}`);

ws.fechar();
chrome.kill();
servidor.close();
await rm(perfil, { recursive: true, force: true }).catch(() => {});
process.exit(ok ? 0 : 2);
