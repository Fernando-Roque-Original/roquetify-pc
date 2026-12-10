import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import {
  compararSemver,
  createAppUpdater,
  ehArquivoWebOtaPermitido,
  ehUrlAtualizacaoPermitida,
  extrairTarGzipParaMapa,
} from '../src/app-updater.mjs';

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function criarTarGzipFixture(entries) {
  const blocks = [];
  for (const [name, content] of entries) {
    const data = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
    const hdr = Buffer.alloc(512, 0);
    Buffer.from(name, 'utf8').copy(hdr, 0, 0, 100);
    Buffer.from('0000644\0', 'ascii').copy(hdr, 100);
    Buffer.from('0000000\0', 'ascii').copy(hdr, 108);
    Buffer.from('0000000\0', 'ascii').copy(hdr, 116);
    Buffer.from(data.length.toString(8).padStart(11, '0') + '\0', 'ascii').copy(hdr, 124);
    Buffer.from('00000000000\0', 'ascii').copy(hdr, 136);
    Buffer.from('        ', 'ascii').copy(hdr, 148);
    hdr[156] = '0'.charCodeAt(0);
    Buffer.from('ustar\0', 'ascii').copy(hdr, 257);
    Buffer.from('00', 'ascii').copy(hdr, 263);
    let sum = 0;
    for (let i = 0; i < 512; i += 1) sum += hdr[i];
    Buffer.from(sum.toString(8).padStart(6, '0') + '\0 ', 'ascii').copy(hdr, 148);
    blocks.push(hdr);
    blocks.push(data);
    const pad = (512 - (data.length % 512)) % 512;
    if (pad > 0) blocks.push(Buffer.alloc(pad, 0));
  }
  blocks.push(Buffer.alloc(1024, 0));
  return gzipSync(Buffer.concat(blocks));
}

test('Onda 16 App Updater: compararSemver, allowlist de URL GitHub e whitelist de arquivos OTA', () => {
  assert.equal(compararSemver('5.2.0', '5.1.0'), 1);
  assert.equal(compararSemver('v5.1.0', '5.1.0'), 0);
  assert.equal(compararSemver('5.0.9', '5.1.0'), -1);

  assert.equal(ehUrlAtualizacaoPermitida('https://api.github.com/repos/Fernando-Roque-Original/roquetify-pc/releases/latest', 'roquetify-pc'), true);
  assert.equal(ehUrlAtualizacaoPermitida('https://codeload.github.com/Fernando-Roque-Original/roquetify-pc/tar.gz/refs/heads/main', 'roquetify-pc'), true);
  assert.equal(ehUrlAtualizacaoPermitida('https://objects.githubusercontent.com/github-production-release-asset/123', 'roquetify-pc'), true);
  assert.equal(ehUrlAtualizacaoPermitida('http://api.github.com/repos/Fernando-Roque-Original/roquetify-pc/releases/latest', 'roquetify-pc'), false);
  assert.equal(ehUrlAtualizacaoPermitida('https://api.github.com/repos/outro-dono/roquetify-pc/releases/latest', 'roquetify-pc'), false);
  assert.equal(ehUrlAtualizacaoPermitida('https://evil.example.com/update.exe', 'roquetify-pc'), false);

  assert.equal(ehArquivoWebOtaPermitido('index.html'), true);
  assert.equal(ehArquivoWebOtaPermitido('src/app.js'), true);
  assert.equal(ehArquivoWebOtaPermitido('src/theme.css'), true);
  assert.equal(ehArquivoWebOtaPermitido('styles.css'), false);
  assert.equal(ehArquivoWebOtaPermitido('../secret.txt'), false);
  assert.equal(ehArquivoWebOtaPermitido('electron/main.mjs'), false);
  assert.equal(ehArquivoWebOtaPermitido('.env'), false);
});

test('Onda 16 App Updater: check(), applyOta(), resolveOtaStaticFile(), resetOta() e downloadBinary()', async () => {
  const dirTmp = await mkdtemp(join(tmpdir(), 'roquetify-upd-test-'));
  try {
    const htmlGrande = `<!doctype html><html><body>${'x'.repeat(1400)}<!-- OTA_NOVO --></body></html>`;
    const appGrande = `// app atualizado\n${'const a = 1;\n'.repeat(120)}`;
    const gzFixture = criarTarGzipFixture([
      ['roquetify-pc-main/index.html', htmlGrande],
      ['roquetify-pc-main/src/app.js', appGrande],
      ['roquetify-pc-main/styles.css', '/* nunca deve ser extraido */'],
      ['roquetify-pc-main/../../escape.txt', 'malicioso'],
      ['roquetify-pc-main/electron/main.mjs', 'nao-extrair'],
    ]);

    const mapa = extrairTarGzipParaMapa(gzFixture);
    assert.equal(mapa.has('index.html'), true);
    assert.equal(mapa.has('src/app.js'), true);
    assert.equal(mapa.has('styles.css'), false);
    assert.equal(mapa.has('electron/main.mjs'), false);

    const fakeExe = Buffer.alloc(600 * 1024, 0x90);
    fakeExe[0] = 0x4d; // 'M'
    fakeExe[1] = 0x5a; // 'Z'

    const mockFetch = async (url) => {
      const u = String(url);
      if (u.endsWith('/releases/latest')) {
        return new Response(JSON.stringify({
          tag_name: 'v5.2.0',
          name: 'Roquetify 5.2.0',
          body: 'Nova versao com atualizador',
          published_at: '2026-12-11T12:00:00Z',
          html_url: 'https://github.com/Fernando-Roque-Original/roquetify-pc/releases/tag/v5.2.0',
          assets: [{
            name: 'Roquetify-5.2.0.exe',
            size: fakeExe.length,
            browser_download_url: 'https://github.com/Fernando-Roque-Original/roquetify-pc/releases/download/v5.2.0/Roquetify-5.2.0.exe',
          }],
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (u.endsWith('/commits/main')) {
        return new Response(JSON.stringify({
          sha: 'abcdef1234567890abcdef1234567890abcdef12',
          html_url: 'https://github.com/Fernando-Roque-Original/roquetify-pc/commit/abcdef1',
          commit: {
            message: 'Atualizacao de teste\ndetalhes',
            committer: { date: '2026-12-11T12:05:00Z' },
          },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (u.includes('/tar.gz/refs/heads/main')) {
        return new Response(gzFixture, { status: 200, headers: { 'content-type': 'application/gzip' } });
      }
      if (u.endsWith('/Roquetify-5.2.0.exe')) {
        return new Response(fakeExe, { status: 200, headers: { 'content-type': 'application/octet-stream' } });
      }
      return new Response('not found', { status: 404 });
    };

    const updater = createAppUpdater({
      dataDir: dirTmp,
      currentVersion: '5.1.0',
      builtAt: '2026-12-10T10:00:00Z',
      fetchImpl: mockFetch,
    });

    const chk1 = await updater.check();
    assert.equal(chk1.ok, true);
    assert.equal(chk1.updateAvailable, true);
    assert.equal(chk1.hasBinaryUpdate, true);
    assert.equal(chk1.hasOtaUpdate, true);
    assert.equal(chk1.release.version, '5.2.0');
    assert.equal(chk1.latestCommit.shortSha, 'abcdef1');

    const applied = await updater.applyOta();
    assert.equal(applied.ok, true);
    assert.equal(applied.appliedCommit, 'abcdef1');
    assert.equal(applied.filesUpdated, 2);

    const otaIndex = updater.resolveOtaStaticFile('index.html');
    assert.ok(otaIndex && (await readFile(otaIndex, 'utf8')).includes('OTA_NOVO'));
    assert.equal(updater.resolveOtaStaticFile('styles.css'), null);

    // Apos OTA no mesmo SHA, hasOtaUpdate passa a false
    const chk2 = await updater.check();
    assert.equal(chk2.otaApplied, true);
    assert.equal(chk2.hasOtaUpdate, false);

    // Download binario .exe valida MZ e grava latest-downloaded.json
    const bin = await updater.downloadBinary();
    assert.equal(bin.ok, true);
    assert.equal(bin.bytes, fakeExe.length);
    assert.ok(updater.getLastDownloadedBinaryPath()?.endsWith('Roquetify-5.2.0.exe'));

    // Reset OTA limpa a sobreposicao
    const reset = updater.resetOta();
    assert.equal(reset.otaApplied, false);
    assert.equal(updater.resolveOtaStaticFile('index.html'), null);
  } finally {
    await rm(dirTmp, { recursive: true, force: true });
  }
});

test('Onda 16 App Updater: check() funciona sem erro quando GitHub Releases retorna 404', async () => {
  const dirTmp = await mkdtemp(join(tmpdir(), 'roquetify-upd-norel-'));
  try {
    const updater = createAppUpdater({
      dataDir: dirTmp,
      currentVersion: '5.1.0',
      builtAt: '2026-12-10T19:00:00Z',
      fetchImpl: async (url) => {
        if (String(url).endsWith('/releases/latest')) return new Response('Not Found', { status: 404 });
        return new Response(JSON.stringify({
          sha: '1111222333444555666777888999aaabbbcccddd',
          commit: { message: 'Mesma versao', committer: { date: '2026-12-10T18:55:00Z' } },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      },
    });
    const chk = await updater.check();
    assert.equal(chk.ok, true);
    assert.equal(chk.release, null);
    assert.equal(chk.updateAvailable, false);
    assert.equal(chk.hasBinaryUpdate, false);
    assert.equal(chk.hasOtaUpdate, false);
  } finally {
    await rm(dirTmp, { recursive: true, force: true });
  }
});

test('Onda 16 App Updater: modo android-normal (libnode) baixa .apk PK e grava updates/Roquetify-Update.apk', async () => {
  const dirBase = await mkdtemp(join(tmpdir(), 'roquetify-upd-android-'));
  const dirUpdater = join(dirBase, 'roquetify-updater');
  try {
    const fakeApk = Buffer.alloc(600 * 1024, 0x00);
    fakeApk[0] = 0x50; // 'P'
    fakeApk[1] = 0x4b; // 'K'
    fakeApk[2] = 0x03;
    fakeApk[3] = 0x04;

    const updater = createAppUpdater({
      dataDir: dirUpdater,
      edition: 'android-normal',
      repoSlug: 'roquetify-normal-celular',
      currentVersion: '5.1.0',
      builtAt: '2026-12-10T10:00:00Z',
      fetchImpl: async (url) => {
        const u = String(url);
        if (u.endsWith('/releases/latest')) {
          return new Response(JSON.stringify({
            tag_name: 'v5.2.0',
            name: 'Roquetify Normal 5.2.0',
            assets: [{
              name: 'Roquetify-Normal-5.2.0-arm64.apk',
              size: fakeApk.length,
              browser_download_url: 'https://github.com/Fernando-Roque-Original/roquetify-normal-celular/releases/download/v5.2.0/Roquetify-Normal-5.2.0-arm64.apk',
            }],
          }), { status: 200, headers: { 'content-type': 'application/json' } });
        }
        if (u.endsWith('/Roquetify-Normal-5.2.0-arm64.apk')) {
          return new Response(fakeApk, { status: 200, headers: { 'content-type': 'application/vnd.android.package-archive' } });
        }
        return new Response('not found', { status: 404 });
      },
    });

    const bin = await updater.downloadBinary();
    assert.equal(bin.ok, true);
    assert.equal(bin.bytes, fakeApk.length);
    const providerApk = await readFile(join(dirBase, 'updates', 'Roquetify-Update.apk'));
    assert.equal(providerApk.length, fakeApk.length);
    assert.equal(providerApk[0], 0x50);
    assert.equal(providerApk[1], 0x4b);
  } finally {
    await rm(dirBase, { recursive: true, force: true });
  }
});

test('Onda 16 App Updater: UI de Configurações e cache-buster ?v=198 sincronizados', async () => {
  const html = await readFile(resolve(APP_ROOT, 'index.html'), 'utf8');
  const sw = await readFile(resolve(APP_ROOT, 'sw.js'), 'utf8');
  const app = await readFile(resolve(APP_ROOT, 'src/app.js'), 'utf8');

  assert.ok(html.includes('id="config-verificar-atualizacoes"'));
  assert.ok(html.includes('id="app-update-apply-ota"'));
  assert.ok(html.includes('id="app-update-download-binary"'));
  const htmlAppVer = html.match(/\.\/src\/app\.js\?v=(\d+)/)?.[1];
  const swAppVer = sw.match(/\.\/src\/app\.js\?v=(\d+)/)?.[1];
  assert.ok(htmlAppVer && Number(htmlAppVer) >= 198);
  assert.equal(swAppVer, htmlAppVer);
  assert.ok(app.includes('/api/app-update/check'));
  assert.ok(app.includes('instalarAtualizacaoApk'));
});
