import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRoquetifyServer } from "../server.mjs";

async function isolatedServer(t) {
  const moduleUrl = new URL("../server.mjs", import.meta.url).href;
  const code = `import { startRoquetifyServer } from ${JSON.stringify(moduleUrl)};
    const { origin } = await startRoquetifyServer({ port: 0 });
    console.log(origin);`;
  const child = spawn(process.execPath, ["--input-type=module", "--eval", code], { stdio: ["ignore", "pipe", "pipe"] });
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  const origin = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Servidor isolado não iniciou.")), 5000);
    child.once("error", (error) => { clearTimeout(timer); reject(error); });
    child.once("exit", () => { clearTimeout(timer); reject(new Error(`Servidor isolado encerrou antes de iniciar: ${stderr}`)); });
    child.stdout.once("data", (chunk) => { clearTimeout(timer); resolve(String(chunk).trim()); });
  });
  return { origin, diagnostics: () => stderr };
}

for (const path of ["/api/music-stream/%", "/api/music-radio/%E0%A4%A"]) {
  test(`URL malformada ${path} retorna 400 e mantém o processo vivo`, async (t) => {
    const { origin, diagnostics } = await isolatedServer(t);
    const result = await fetch(origin + path, { signal: AbortSignal.timeout(2000) }).catch(() => null);
    assert.ok(result, `URL malformada derrubou a conexão/processo: ${diagnostics()}`);
    assert.equal(result.status, 400);
    assert.equal((await fetch(origin + "/index.html")).status, 200);
  });
}

test("erro de transporte com code genérico não reflete credencial na resposta HTTP", async (t) => {
  const secret = "fixture-sensitive-token";
  const server = createRoquetifyServer({ playlistImporter: async () => {
    throw Object.assign(new Error(`request https://example.invalid/?key=${secret} failed`), { code: "ECONNRESET" });
  } });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const result = await fetch(`http://127.0.0.1:${server.address().port}/api/playlist-import`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ provider: "deezer", id: "123" })
  });
  assert.equal(result.status, 502);
  assert.equal((await result.text()).includes(secret), false);
});
