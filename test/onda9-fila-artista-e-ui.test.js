import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  ehProvavelUploaderHandle,
  extrairArtistaETituloEmbutidos,
} from "../src/fila-inteligente.mjs";
import { createQueueContinuation } from "../src/queue-continuation.mjs";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("Onda 9: extrairArtistaETituloEmbutidos recupera Filipe Ret de reupload numerado do Exército do RAP", () => {
  assert.equal(ehProvavelUploaderHandle("Exército do RAP"), true);
  assert.equal(ehProvavelUploaderHandle("Central do Funk"), true);
  assert.equal(ehProvavelUploaderHandle("Filipe Ret"), false);
  assert.equal(ehProvavelUploaderHandle("O Rappa"), false);
  assert.equal(ehProvavelUploaderHandle("Charlie Brown Jr."), false);
  assert.equal(ehProvavelUploaderHandle("Tihuana"), false);
  assert.equal(ehProvavelUploaderHandle("Gabriel o Pensador"), false);

  const res = extrairArtistaETituloEmbutidos(
    "07 - Filipe Ret - Libertários Não Morrem (Official Video)",
    "Exército do RAP"
  );
  assert.equal(res.artistaExtraido, "Filipe Ret");
  assert.equal(res.tituloExtraido, "Libertários Não Morrem");

  const oficial = extrairArtistaETituloEmbutidos("Libertários Não Morrem (Ao Vivo)", "Filipe Ret");
  assert.equal(oficial.artistaExtraido, "");
  assert.equal(oficial.tituloExtraido, "Libertários Não Morrem (Ao Vivo)");
});

test("Onda 9: createQueueContinuation usa fetchSameArtist quando fornecido para continuar mesmo artista de reuploads", async () => {
  let applied = null;
  let searchCalled = false;
  const cont = createQueueContinuation({
    search: async () => {
      searchCalled = true;
      return { items: [] };
    },
    fetchSameArtist: async () => ({
      items: [
        { id: "ret-1", name: "Invicto", creator: "Filipe Ret", streamUrl: "resolve:ret-1", type: "tracks" },
      ],
    }),
    apply: async (item) => {
      applied = item;
    },
  });

  const ok = await cont.start(
    { id: "seed-1", name: "07 - Filipe Ret - Libertários Não Morrem", creator: "Exército do RAP" },
    []
  );
  assert.equal(ok, true);
  assert.equal(searchCalled, false);
  assert.equal(applied?.id, "ret-1");
  assert.equal(applied?.creator, "Filipe Ret");
});

test("Onda 9: #queue-clear usa SVG limpo 18x18 (stroke) e sem o subpath deformado", async () => {
  const html = await readFile(join(APP, "index.html"), "utf8");
  const match = html.match(/<button id="queue-clear"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(match, "#queue-clear precisa existir no index.html");
  assert.match(match[1], /width="18"\s+height="18"/);
  assert.match(match[1], /fill="none"\s+stroke="currentColor"/);
  assert.ok(!match[1].includes("l3.5 3.5"), "subpath auto-intersectante antigo não pode voltar");
});

test("Onda 9: iniciarFilaContextualParaFaixa e toggle #queue-autoplay enviam sameArtist e atualizam fila ao vivo", async () => {
  const appJs = await readFile(join(APP, "src", "app.js"), "utf8");
  assert.match(appJs, /sameArtist",\s*"1"/);
  assert.match(appJs, /atualizarFilaContextualAoAlternarModo/);
  assert.match(appJs, /_autoContextual:\s*true/);
  const srv = await readFile(join(APP, "server.mjs"), "utf8");
  assert.match(srv, /extrairArtistaETituloEmbutidos/);
  assert.match(srv, /url\.searchParams\.get\("sameArtist"\)/);
});
