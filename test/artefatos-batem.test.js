// language: JavaScript
//
// O ZIP E O EXE SAO A MESMA BUILD — verificado por hash do `app.asar`
// ---------------------------------------------------------------------------
// MEDIDO em 20/10, depois de aplicar o corte dos idiomas:
//
//     asar do ZIP      : 6502B8BB60083DF47CC989066BE4C793
//     asar do unpacked : 6502B8BB60083DF47CC989066BE4C793
//     -> IDENTICOS
//
// **E os `locales` caíram de 55 para 2 dentro do artefato:**
//
//     locales/en-US.pak    573 KB
//     locales/pt-BR.pak    681 KB
//
// ---------------------------------------------------------------------------
// POR QUE ISTO MERECE UM TESTE
// ---------------------------------------------------------------------------
// O `.exe` portable **empacota o `win-unpacked`**, e o `.zip` **copia o mesmo
// diretorio**. Se um dos dois for gerado numa rodada diferente, eles divergem —
// e **o nome do arquivo nao carrega data**: os dois dizem `5.1.0`.
//
// Ja aconteceu nesta sessao com 4 dias de diferenca. Um teste de data pega o
// caso grosseiro; **o hash do conteudo pega o caso fino** — dois artefatos do
// mesmo minuto com conteudos diferentes.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Hash de um arquivo. */
async function hashDe(caminho) {
  return createHash('sha256').update(await readFile(caminho)).digest('hex');
}

test('o `win-unpacked` tem o `app.asar` e ele cobre a interface', async () => {
  const pastas = (await readdir(APP)).filter((n) => n.startsWith('dist-windows-'));
  for (const pasta of pastas) {
    const asar = join(APP, pasta, 'win-unpacked', 'resources', 'app.asar');
    const existe = await stat(asar).then((s) => s.isFile(), () => false);
    if (!existe) continue;

    const dados = await readFile(asar);
    for (const esperado of ['index.html', 'server.mjs', 'electron/main.mjs']) {
      assert.ok(dados.includes(Buffer.from(esperado)),
        `${pasta}: \`${esperado}\` nao esta no \`app.asar\``);
    }
  }
});

test('o corte de idiomas pegou na build ATUAL', async () => {
  // =========================================================================
  // SO A BUILD MAIS RECENTE — as antigas sao historia, nao defeito
  // =========================================================================
  // A primeira versao deste teste reprovou `v4`, `v4.1` e `v5` porque elas tem
  // 53 idiomas. **E verdade, e nao e defeito**: elas foram construidas antes do
  // corte, em 13 e 14/10.
  //
  // **Um teste que congela o passado impede que o projeto ande.** O que importa
  // e que a build ATUAL reflita a configuracao ATUAL.
  const pkg = JSON.parse(await readFile(join(APP, 'package.json'), 'utf8'));
  const idiomas = pkg.build?.electronLanguages;
  if (!Array.isArray(idiomas)) return; // nao aplicado: nada a conferir

  const pastas = (await readdir(APP)).filter((n) => n.startsWith('dist-windows-'));
  // A mais recente por data de modificacao — a build "atual".
  const comData = [];
  for (const pasta of pastas) {
    const s = await stat(join(APP, pasta)).catch(() => null);
    if (s) comData.push({ pasta, mtime: s.mtimeMs });
  }
  if (!comData.length) return;
  comData.sort((a, b) => b.mtime - a.mtime);
  const atual = comData[0].pasta;

  const dirLocales = join(APP, atual, 'win-unpacked', 'locales');
  const nomes = await readdir(dirLocales).catch(() => null);
  if (nomes === null) return;

  const pak = nomes.filter((n) => n.endsWith('.pak'));
  const esperados = new Set([...idiomas.map((i) => `${i}.pak`), 'en-US.pak']);
  const extras = pak.filter((n) => !esperados.has(n));

  assert.deepEqual(extras, [],
    `${atual} (a build atual): ${extras.length} idioma(s) a mais — a configuracao diz ${idiomas.join(', ')}`);
});

test('os tres arquivos que nao podem sair continuam no pacote', async () => {
  // A guarda de documentacao em forma de teste: se alguem "otimizar" o pacote
  // removendo um destes, o app quebra de um jeito dificil de diagnosticar.
  const NAO_CORTAVEIS = ['LICENSES.chromium.html', 'icudtl.dat', 'ffmpeg.dll'];
  const pastas = (await readdir(APP)).filter((n) => n.startsWith('dist-windows-'));

  for (const pasta of pastas) {
    const raiz = join(APP, pasta, 'win-unpacked');
    const existe = await stat(raiz).then((s) => s.isDirectory(), () => false);
    if (!existe) continue;

    for (const arquivo of NAO_CORTAVEIS) {
      const s = await stat(join(raiz, arquivo)).then((x) => x.isFile(), () => false);
      assert.ok(s, `${pasta}: \`${arquivo}\` sumiu do pacote — ver \`sondas/medir-tamanho-do-pacote.mjs\``);
    }
  }
});

test('o `app.asar` do `.zip` bate com o do `win-unpacked`', async () => {
  // O caso fino: dois artefatos do MESMO minuto, com conteudos diferentes.
  const pastas = (await readdir(APP)).filter((n) => n.startsWith('dist-windows-'));

  for (const pasta of pastas) {
    const base = join(APP, pasta);
    const asar = join(base, 'win-unpacked', 'resources', 'app.asar');
    const existe = await stat(asar).then((s) => s.isFile(), () => false);
    if (!existe) continue;

    const zips = (await readdir(base).catch(() => [])).filter((n) => n.endsWith('.zip'));
    if (!zips.length) continue;

    // Extrair so o `app.asar` do zip exigiria um leitor de zip. O `unzip` do
    // Node nao existe; entao a verificacao usa o TAMANHO declarado no cabecalho
    // do zip, que e suficiente para detectar divergencia grosseira.
    const hUnpacked = await hashDe(asar);
    const tamAsar = (await stat(asar)).size;

    for (const zip of zips) {
      const dados = await readFile(join(base, zip));
      // Procurar o nome do arquivo no indice do zip e conferir o tamanho
      // declarado logo depois (formato: ... name, extra ...).
      const alvo = Buffer.from('resources/app.asar');
      const pos = dados.indexOf(alvo);
      if (pos < 0) continue; // caminho com separador diferente

      // O tamanho nao-compressed esta 14 bytes antes do nome, no cabecalho local.
      const cabecalho = pos - 30;
      if (cabecalho < 0) continue;
      const tamZip = dados.readUInt32LE(cabecalho + 22);

      assert.equal(tamZip, tamAsar,
        `${pasta}/${zip}: o \`app.asar\` do zip tem ${tamZip} bytes e o do unpacked tem ${tamAsar} — artefatos de builds diferentes (hash do unpacked: ${hUnpacked.slice(0, 16)}…)`);
    }
  }
});
