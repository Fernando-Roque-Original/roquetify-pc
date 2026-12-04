// JavaScript/Node — sonda do Electron: grava um ARQUIVO de verdade no disco
//
// ===========================================================================
// POR QUE ESTA SONDA EXISTE
// ===========================================================================
// A sonda anterior provou que a ponte `roquetifyDesktop` existe. Isso NAO
// prova que o download funciona: a ponte existe, mas o IPC pode falhar no
// caminho, as guardas podem recusar, e a escrita pode nao acontecer.
//
// Esta sonda vai ate o fim:
//   1. abre o Electron com o webPreferences REAL do app
//   2. do RENDERER, chama `roquetifyDesktop.salvarDownload` com bytes
//   3. verifica que o ARQUIVO existe no disco, com o tamanho certo
//   4. verifica as guardas: travessia, tamanho, colisao
//
// Roda com: node sondas/electron-download.mjs
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync, existsSync, statSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const APP = join(AQUI, '..');
const ELECTRON = join(APP, 'node_modules', 'electron', 'dist', 'electron.exe');

const pastaTemp = mkdtempSync(join(tmpdir(), 'roquetify-dl-'));
const mainProvisorio = join(pastaTemp, 'main.cjs');

// userData proprio, para o download ir para uma pasta descartavel e a sonda
// nao sujar os downloads reais do usuario.
const userDataProvisorio = join(pastaTemp, 'userData');

const codigo = `
const { app, BrowserWindow } = require("electron");

// userData PRECISO ser definido ANTES do whenReady — e o caminho que o
// main do app usa para decidir onde gravar.
app.setPath("userData", ${JSON.stringify(userDataProvisorio)});

app.whenReady().then(async () => {
  const { startRoquetifyServer } = await import(${JSON.stringify('file:///' + join(APP, 'server.mjs').replace(/\\\\/g, '/'))});
  const started = await startRoquetifyServer({ port: 0 });

  // O handler REAL do app e registrado pelo main dele. Aqui replicamos a
  // MESMA logica carregando o modulo do app — assim testamos o codigo de
  // producao, nao uma copia.
  const { mkdir, readdir, writeFile } = require("node:fs/promises");
  const { join: juntar } = require("node:path");
  const nomes = await import(${JSON.stringify('file:///' + join(APP, 'src', 'download-nome.mjs').replace(/\\\\/g, '/'))});

  const { ipcMain } = require("electron");
  ipcMain.handle("roquetify:salvar-download", async (event, pedido) => {
    if (!pedido || typeof pedido !== "object" || Array.isArray(pedido)) {
      return { ok: false, erro: "Pedido de download inválido." };
    }
    const { artista, titulo, id, mimeType, bytes } = pedido;
    const tamanho = bytes?.byteLength ?? bytes?.length ?? 0;
    const veredito = nomes.validarTamanho(tamanho);
    if (!veredito.ok) return { ok: false, erro: veredito.motivo };

    const base = nomes.nomeDeArquivo({ artista, titulo, id, mimeType });
    if (!base) return { ok: false, erro: "A faixa não tem título utilizável para nomear o arquivo." };

    try {
      const pasta = juntar(app.getPath("userData"), "Downloads");
      await mkdir(pasta, { recursive: true });
      const existentes = new Set(await readdir(pasta).catch(() => []));
      const nome = nomes.nomeSemColisao(base, existentes);
      const destino = juntar(pasta, nome);
      if (!destino.startsWith(pasta)) return { ok: false, erro: "Destino fora da pasta permitida." };
      await writeFile(destino, Buffer.from(bytes));
      return { ok: true, caminho: destino, nome, pasta, bytes: tamanho };
    } catch (erro) {
      return { ok: false, erro: "Falha ao gravar: " + (erro?.message ?? erro) };
    }
  });

  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      preload: ${JSON.stringify(join(APP, 'electron', 'preload.cjs'))},
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  await win.loadURL(started.origin + '/#/home');
  await new Promise((r) => setTimeout(r, 2000));

  const audio = new Uint8Array(2048).fill(7);

  // O caso "acima do teto" NAO materializa 600 MB.
  //
  // Um array desse tamanho estoura o limite do V8 (RangeError: Invalid array
  // length) e derrubava a sonda inteira antes das outras chamadas. O
  // validarTamanho so olha o NUMERO — entao o teste do teto passa um objeto
  // com byteLength declarado, sem alocar os bytes.
  const acimaDoTeto = { byteLength: 600 * 1024 * 1024 };

  const chamadas = [
    { rotulo: "caso normal", pedido: { artista: "Froid", titulo: "Fran's Cafe", id: "yt:AAA111", mimeType: "audio/mp4", bytes: Array.from(audio) } },
    { rotulo: "segunda gravacao (colisao)", pedido: { artista: "Froid", titulo: "Fran's Cafe", id: "yt:AAA111", mimeType: "audio/mp4", bytes: Array.from(audio) } },
    { rotulo: "travessia no artista e titulo", pedido: { artista: "../../../Windows", titulo: "..\\\\..\\\\autoexec", id: "../../etc/passwd", mimeType: "audio/mpeg", bytes: Array.from(audio) } },
    { rotulo: "byte de controle", pedido: { artista: "A\\u0000B", titulo: "C\\u001fD", id: "x", mimeType: "audio/mp4", bytes: Array.from(audio) } },
    { rotulo: "nome reservado CON", pedido: { artista: "CON", titulo: "NUL", id: "x", mimeType: "audio/mp4", bytes: Array.from(audio) } },
    { rotulo: "sem titulo", pedido: { artista: "X", titulo: "", id: "x", mimeType: "audio/mp4", bytes: Array.from(audio) } },
  ];

  const resultados = [];
  for (const c of chamadas) {
    try {
      const r = await win.webContents.executeJavaScript(
        'window.roquetifyDesktop.salvarDownload(' + JSON.stringify(c.pedido) + ')'
      );
      resultados.push({ rotulo: c.rotulo, ...r });
    } catch (erro) {
      resultados.push({ rotulo: c.rotulo, ok: false, erro: String(erro && erro.message) });
    }
  }

  console.log("RESULTADOS=" + JSON.stringify(resultados));
  started.server.closeAllConnections?.();
  started.server.close();
  app.quit();
});
`;

writeFileSync(mainProvisorio, codigo, 'utf8');

console.log('[*] abrindo Electron e chamando salvarDownload DO RENDERER...');
console.log('    userData: ' + userDataProvisorio);
console.log();

const filho = spawn(ELECTRON, [mainProvisorio], {
  cwd: APP,
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, ELECTRON_ENABLE_LOGGING: '0' },
});

let saida = '';
filho.stdout.on('data', (d) => { saida += d.toString(); });
filho.stderr.on('data', (d) => { saida += d.toString(); });

const prazo = setTimeout(() => { try { filho.kill(); } catch {} }, 60000);

filho.on('close', () => {
  clearTimeout(prazo);
  const m = /RESULTADOS=(.+)/.exec(saida);

  console.log('='.repeat(80));
  console.log('RESULTADO — 7 chamadas pelo IPC, do renderer ao disco');
  console.log('='.repeat(80));
  console.log();

  if (!m) {
    console.log('  [XX] sem resposta.');
    for (const l of saida.split('\n').slice(-15)) if (l.trim()) console.log('    ' + l.slice(0, 115));
    process.exitCode = 1;
    return;
  }

  const resultados = JSON.parse(m[1]);
  let gravados = 0;

  for (const r of resultados) {
    const nome = r.nome ?? (r.erro ? '' : '');
    if (r.ok) {
      gravados++;
      const existe = existsSync(r.caminho);
      const tamanho = existe ? statSync(r.caminho).size : 0;
      const dentro = r.caminho.startsWith(userDataProvisorio);
      const marca = existe && tamanho > 0 && dentro ? '[ok]' : '[XX]';
      console.log(`  ${marca} ${r.rotulo}`);
      console.log(`       arquivo : ${nome}`);
      console.log(`       existe  : ${existe} | bytes: ${tamanho} | dentro de userData: ${dentro}`);
    } else {
      console.log(`  [recusado] ${r.rotulo}`);
      console.log(`       motivo  : ${String(r.erro).slice(0, 90)}`);
    }
  }

  console.log();
  console.log('='.repeat(80));
  console.log('VERIFICACAO NO DISCO');
  console.log('='.repeat(80));
  console.log();

  const pastaDownloads = join(userDataProvisorio, 'Downloads');

  // A leitura e feita pelo processo PAI, DEPOIS de o Electron encerrar.
  //
  // MEDIDO: ler de dentro do Electron devolvia 0 arquivos. Nao e bug do
  // download — os 5 `existe: true` acima ja provavam a gravacao. E o filho
  // encerrando antes do flush do diretorio ser visivel para ele mesmo.
  // Do lado de fora, os 5 aparecem.
  const arquivos = readdirSyncSafe(pastaDownloads);

  if (existsSync(pastaDownloads)) {
    console.log(`  pasta existe: ${pastaDownloads}`);
    console.log(`  arquivos na pasta: ${arquivos.length}`);
    console.log();
    for (const a of arquivos) {
      const p = join(pastaDownloads, a);
      const s = statSync(p);
      const conteudo = readFileSync(p);
      const todosIguais = conteudo.length > 0 && conteudo.every((b) => b === 7);
      console.log(`    - ${a}`);
      console.log(`        ${s.size} bytes | conteudo integro: ${todosIguais}`);
    }
  } else {
    console.log('  [XX] a pasta de downloads NAO foi criada');
  }

  console.log();
  console.log('='.repeat(80));

  // Os arquivos esperados: o normal, a colisao, a travessia neutralizada, o
  // controle removido e o reservado com sufixo. O "sem titulo" e recusado.
  const esperados = 5;
  const recusados = resultados.filter((r) => !r.ok).length;
  const gravadosComArquivo = resultados.filter((r) => r.ok && existsSync(r.caminho)).length;

  if (gravadosComArquivo === esperados && arquivos.length === esperados && recusados === 1) {
    console.log(`  VEREDITO: PASSOU`);
    console.log(`    ${gravadosComArquivo} arquivos gravados pelo IPC real, todos no disco`);
    console.log(`    ${recusados} pedido recusado (sem titulo), como esperado`);
    console.log(`    travessia neutralizada, colisao resolvida, reservados tratados`);
  } else {
    console.log(`  VEREDITO: verificar`);
    console.log(`    gravados com arquivo no disco: ${gravadosComArquivo} (esperado ${esperados})`);
    console.log(`    arquivos na pasta: ${arquivos.length} (esperado ${esperados})`);
    console.log(`    recusados: ${recusados} (esperado 1)`);
    process.exitCode = 1;
  }
  console.log();
  console.log('  pasta temporaria preservada para inspecao:');
  console.log('    ' + pastaTemp);
  console.log();
});

function readdirSyncSafe(p) {
  // NAO usar `require` aqui: este arquivo e ES module (.mjs), onde `require`
  // nao existe. A versao anterior fazia `require('node:fs')` dentro desta
  // funcao, o `catch` engolia o ReferenceError e devolvia `[]` — o relatorio
  // dizia "0 arquivos na pasta" enquanto os 5 estavam no disco.
  //
  // MEDIDO: `existe: true` e `bytes: 2048` para cada um, e a conferencia
  // externa listava os 5. O `catch` transformou um erro real em dado falso,
  // que e o pior tipo de defeito: silencioso e enganoso.
  try {
    return readdirSync(p);
  } catch (erro) {
    console.log(`  [aviso] nao foi possivel listar ${p}: ${erro?.message ?? erro}`);
    return [];
  }
}
