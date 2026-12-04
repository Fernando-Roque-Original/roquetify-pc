// Diagnostico: a diferenca de 4 pontos entre plano e +12 dB e o FILTRO sendo
// discreto, ou a MEDICAO perdendo sensibilidade?
//
// ===========================================================================
// A MEDICAO QUE LEVANTOU A DUVIDA
// ===========================================================================
// Com o grafo corrigido (sem acumulo), a sonda deu:
//
//     EQ plano (ganho 0)      graves = 171
//     EQ com graves +12 dB    graves = 175    <- so 4 pontos de diferenca
//     EQ com graves -12 dB    graves = 165    <- 6 pontos
//
// 12 dB de ganho nos graves deveria mudar muito mais que 2,3%.
//
// ===========================================================================
// TRES HIPOTESES, e como distinguir
// ===========================================================================
// H1 — A ESCALA DE BYTE COMPRIME.
//   `getByteFrequencyData` mapeia dBFS para 0..255 com `minDecibels` (-100) e
//   `maxDecibels` (-30) por padrao. Isso da 70 dB em 255 niveis: ~3,6 niveis
//   por dB. Entao 12 dB deveriam dar ~43 pontos, nao 4.
//   Se for isso, mexer em `minDecibels`/`maxDecibels` muda a leitura.
//
// H2 — O GANHO DO FILTRO NAO ESTA CHEGANDO.
//   Se o `lowshelf` em 31 Hz nao pega a faixa medida (as primeiras 40 bins vao
//   ate ~860 Hz), o ganho fica no extremo do espectro e nao aparece na media.
//   Teste: medir bandas ALEATORIAS em vez de media, e ver o pico.
//
// H3 — O RUÍDO JA ESTA NO TETO DO FILTRO.
//   Ruido branco tem energia igual por Hz. Um shelf de +12 dB em 31 Hz
//   levanta SO aquela regiao — e 31 Hz e uma fracao minuscula da banda de 40
//   bins (31 a ~860 Hz). A media dilui.
//
// ESTE SCRIPT MEDE A RESPOSTA EM CADA BIN, nao a media. Se o filtro funciona,
// o pico tem de aparecer nas bins de baixa frequencia e valer muitos pontos.
//
// Roda com: node sondas/diagnosticar-sensibilidade-eq.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const APP = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const navegador = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
].find((p) => existsSync(p));

if (!navegador) {
  console.log('[XX] nenhum Chrome encontrado.');
  process.exitCode = 1;
} else {
  await main();
}

async function main() {
  const porta = 9977;
  const perfil = mkdtempSync(join(tmpdir(), 'roquetify-sens-'));
  const servidor = spawn(process.execPath, ['server.mjs'], { cwd: APP, stdio: 'ignore' });
  await ESPERA(3000);

  const chrome = spawn(navegador, [
    `--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`,
    '--headless=new', '--no-first-run', '--disable-gpu',
    '--autoplay-policy=no-user-gesture-required', 'about:blank',
  ], { stdio: 'ignore' });

  try {
    let alvo;
    for (let i = 0; i < 40 && !alvo; i += 1) {
      try {
        const lista = await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json();
        alvo = lista.find((a) => a.type === 'page' && a.webSocketDebuggerUrl);
      } catch { /* subindo */ }
      if (!alvo) await ESPERA(250);
    }

    const ws = new WebSocket(alvo.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });

    let id = 1;
    const pend = new Map();
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pend.has(m.id)) {
        const { res, rej } = pend.get(m.id); pend.delete(m.id);
        m.error ? rej(new Error(m.error.message)) : res(m.result);
      }
    });
    const enviar = (method, params = {}) => new Promise((res, rej) => {
      const i = id++; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params }));
    });

    await enviar('Runtime.enable');
    await enviar('Page.enable');
    const avaliar = async (expr) => {
      const r = await enviar('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) return { __erro: r.exceptionDetails.exception?.description ?? r.exceptionDetails.text };
      return r.result.value;
    };

    console.log('[*] abrindo o app...');
    await enviar('Page.navigate', { url: 'http://127.0.0.1:4173/' });
    await ESPERA(3500);

    const codigo = await (await import('node:fs/promises')).readFile(join(AQUI, 'diagnosticar-sensibilidade-eq.js'), 'utf8');
    const r = await avaliar(codigo);

    if (r?.__erro) {
      console.log('[XX] erro: ' + String(r.__erro).slice(0, 200));
      process.exitCode = 1;
      return;
    }

    console.log();
    console.log('='.repeat(78));
    console.log('SENSIBILIDADE DO ANALISADOR — bin a bin');
    console.log('='.repeat(78));
    console.log();

    console.log('  configuracao padrao: minDecibels=' + r.config.min + '  maxDecibels=' + r.config.max);
    console.log('  -> ' + r.config.dBfsPorNivel + ' dB por nivel de byte');
    console.log('  -> 12 dB deveriam valer ~' + Math.round(12 / r.config.dBfsPorNivel) + ' pontos');
    console.log();

    console.log('  bin  ~Hz     plano  +12dB  dif   -12dB  dif');
    console.log('  ' + '-'.repeat(52));
    for (const linha of r.porBin) {
      console.log(
        `  ${String(linha.bin).padStart(3)}  ${String(linha.hz).padStart(5)}  ` +
        `${String(linha.plano).padStart(5)}  ${String(linha.realcado).padStart(5)}  ` +
        `${String(linha.difRealcado >= 0 ? '+' : '') + linha.difRealcado}`.padStart(5) + '  ' +
        `${String(linha.atenuado).padStart(5)}  ` +
        `${String(linha.difAtenuado >= 0 ? '+' : '') + linha.difAtenuado}`.padStart(5)
      );
    }

    console.log();
    console.log('  PICO em +12 dB: bin ' + r.pico.bin + ' (~' + r.pico.hz + ' Hz)  ' +
      r.pico.plano + ' -> ' + r.pico.realcado + '  (' + (r.pico.dif >= 0 ? '+' : '') + r.pico.dif + ')');

    console.log();
    console.log('='.repeat(78));
    console.log('VEREDITO');
    console.log('='.repeat(78));
    console.log();

    const difGrande = Math.abs(r.pico.dif) >= 8;
    console.log(`  ${difGrande ? '[ok]' : '[XX]'} o ganho APARECE em alguma bin (pico de ${r.pico.dif} pontos)`);
    if (!difGrande) {
      console.log();
      console.log('  O ganho NAO aparece nem no pico. Investigar:');
      console.log('    - o tipo de filtro (lowshelf em 31 Hz pode nao pegar a banda medida)');
      console.log('    - se Q/frequencia dos filtros estao sendo aplicados');
      console.log('    - se o ganho e aplicado ANTES de a cadeia entrar na mangueira');
    } else {
      console.log();
      console.log('  O filtro funciona. A MEDIA de 40 bins diluia o efeito porque');
      console.log('  31 Hz e uma fracao minima daquela banda — o ganho esta concentrado');
      console.log('  no extremo grave, e a media espalha por bins que nao foram afetadas.');
    }
    console.log();

    ws.close();
  } finally {
    try { chrome.kill(); } catch {}
    try { servidor.kill(); } catch {}
    await ESPERA(400);
    try { rmSync(perfil, { recursive: true, force: true }); } catch {}
  }
}
