import test from "node:test";
import assert from "node:assert/strict";
import { startRoquetifyServer } from "../server.mjs";

test("o servidor nunca entrega .env nem arquivos ocultos", async (t) => {
  const { server, origin } = await startRoquetifyServer({ port: 0 });
  t.after(() => new Promise((resolve) => server.close(resolve)));

  for (const path of ["/.env", "/.env.example", "/.git/config"]) {
    const response = await fetch(`${origin}${path}`);
    assert.equal(response.status, 404, `${path} nao pode ser publico`);
  }
});
