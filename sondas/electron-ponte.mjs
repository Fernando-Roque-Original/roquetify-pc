// JavaScript/Node — sonda do Electron: prova que a ponte existe no renderer
//
// ===========================================================================
// POR QUE ESTA SONDA EXISTE
// ===========================================================================
// Descobrimos em execucao real que o preload `.mjs` NAO carregava com
// `sandbox: true` — `SyntaxError: Cannot use import statement outside a
// module`, e `window.roquetifyDesktop` nunca existia. Nenhum dos 703 testes
// unitarios pegou, porque `node --test` roda em Node puro, sem sandbox.
//
// "O app abriu" nao prova que a ponte existe. Esta sonda abre o Electron com
// um script de teste, PERGUNTA ao renderer se `window.roquetifyDesktop` esta
// la, e imprime a resposta.
//
// Roda com: node sondas/electron-ponte.mjs
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const APP = join(AQUI, '..');
const ELECTRON = join(APP, 'node_modules', 'electron', 'dist', 'electron.exe');

// Um main temporario que carrega a janela REAL e depois interroga o renderer.
// Assim testamos o `webPreferences` verdadeiro do app, nao uma copia.
const pasta = mkdtempSync(join(tmpdir(), 'roquetify-sonda-'));
const mainProvisorio = join(pasta, 'main.cjs');

const codigo = `
// O Electron expoe seus modulos ao processo principal por require("electron")
// DIRETO — nao pelo caminho em node_modules. Requerer o caminho devolve o
// pacote npm (que so tem o instalador), nao a API: daem
// "Cannot read properties of undefined (reading 'whenReady')".
const { app, BrowserWindow } = require("electron");

// O servidor do app e ES module. Num main CommonJS, a forma de carregar e
// import dinamico, que devolve uma promessa.
app.whenReady().then(async () => {
  const { startRoquetifyServer } = await import(${JSON.stringify('file:///' + join(APP, 'server.mjs').replace(/\\/g, '/'))});
  const started = await startRoquetifyServer({ port: 0 });
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      // ESTES SAO OS VALORES REAIS DO APP (electron/main.mjs)
      preload: ${JSON.stringify(join(APP, 'electron', 'preload.cjs'))},
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  win.webContents.on('preload-error', (_e, caminho, erro) => {
    console.log('RESULTADO_PRELOAD_ERRO=' + JSON.stringify({ caminho, mensagem: String(erro && erro.message) }));
  });

  await win.loadURL(started.origin + '/#/home');
  await new Promise((r) => setTimeout(r, 2500));

  try {
    const resposta = await win.webContents.executeJavaScript(\`
      (() => {
        const p = window.roquetifyDesktop;
        return {
          existe: Boolean(p),
          chaves: p ? Object.keys(p) : [],
          temSalvarDownload: typeof (p && p.salvarDownload) === 'function',
          temAbrirPasta: typeof (p && p.abrirPastaDownloads) === 'function',
          temMiniPlayer: typeof (p && p.setMiniPlayer) === 'function',
          platform: p ? p.platform : null,
          congelado: p ? Object.isFrozen(p) : null,
        };
      })()
    \`);
    console.log('RESULTADO_PONTE=' + JSON.stringify(resposta));
  } catch (erro) {
    console.log('RESULTADO_ERRO=' + JSON.stringify(String(erro && erro.message)));
  }

  started.server.closeAllConnections?.();
  started.server.close();
  app.quit();
});
`;

writeFileSync(mainProvisorio, codigo, 'utf8');

console.log('[*] abrindo Electron com o webPreferences REAL do app...');
console.log('    preload: electron/preload.cjs');
console.log('    sandbox: true | contextIsolation: true | nodeIntegration: false');
console.log();

const filho = spawn(ELECTRON, [mainProvisorio], {
  cwd: APP,
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, ELECTRON_ENABLE_LOGGING: '0' },
});

let saida = '';
filho.stdout.on('data', (d) => { saida += d.toString(); });
filho.stderr.on('data', (d) => { saida += d.toString(); });

const prazo = setTimeout(() => { try { filho.kill(); } catch {} }, 30000);

filho.on('close', () => {
  clearTimeout(prazo);

  const ponte = /RESULTADO_PONTE=(.+)/.exec(saida);
  const erroPreload = /RESULTADO_PRELOAD_ERRO=(.+)/.exec(saida);
  const erro = /RESULTADO_ERRO=(.+)/.exec(saida);

  console.log('='.repeat(78));
  console.log('RESULTADO');
  console.log('='.repeat(78));
  console.log();

  if (erroPreload) {
    console.log('  [XX] O PRELOAD FALHOU:');
    console.log('       ' + erroPreload[1]);
    console.log();
  }

  if (erro) {
    console.log('  [XX] erro ao interrogar o renderer: ' + erro[1]);
    console.log();
    process.exitCode = 1;
    return;
  }

  if (!ponte) {
    console.log('  [XX] sem resposta do renderer.');
    console.log('       O app nao chegou a carregar, ou a janela fechou antes.');
    console.log();
    console.log('  saida bruta (ultimas linhas):');
    for (const l of saida.split('\n').slice(-12)) if (l.trim()) console.log('    ' + l.slice(0, 110));
    process.exitCode = 1;
    return;
  }

  const r = JSON.parse(ponte[1]);
  const checagens = [
    ['window.roquetifyDesktop existe', r.existe],
    ['esta congelado (Object.freeze)', r.congelado === true],
    ['salvarDownload e funcao', r.temSalvarDownload],
    ['abrirPastaDownloads e funcao', r.temAbrirPasta],
    ['setMiniPlayer e funcao', r.temMiniPlayer],
    ['platform exposto', typeof r.platform === 'string'],
  ];

  for (const [rotulo, ok] of checagens) {
    console.log(`  ${ok ? '[ok]' : '[XX]'} ${rotulo}`);
  }
  console.log();
  console.log('  chaves expostas: ' + JSON.stringify(r.chaves));
  console.log('  platform: ' + r.platform);

  const falhou = checagens.filter(([, ok]) => !ok);
  console.log();
  if (falhou.length) {
    console.log(`  VEREDITO: FALHOU (${falhou.length} checagem(ns))`);
    process.exitCode = 1;
  } else {
    console.log('  VEREDITO: PASSOU — a ponte existe e o download em arquivo tem por onde passar');
  }
  console.log();
});
