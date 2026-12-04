// language: JavaScript — sonda do navegador: TECLADO reordena a fila?
//
// ===========================================================================
// POR QUE ESTA SONDA EXISTE
// ===========================================================================
// `test/fila-reordenavel.test.js` tem 36 testes e todos passam. Mas eles
// testam a MATEMATICA.
//
// Entre a matematica e o usuario existem coisas que teste unitario nao
// alcanca: a alca recebe foco? a seta chega no handler? o `preventDefault`
// impede a rolagem? o foco VAI JUNTO com a faixa? a lista re-renderiza?
//
// A sonda de arrastar ja provou o caminho do mouse. Esta prova o do teclado —
// que e o unico caminho de quem usa leitor de tela.
//
// Roda com: node sondas/fila-teclado-browser.mjs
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
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find((p) => existsSync(p));

if (!navegador) {
  console.log('[XX] nenhum Chrome/Edge encontrado. Sonda nao executada.');
  process.exitCode = 1;
} else {
  await main();
}

/**
 * O corpo fica numa funcao de proposito.
 *
 * No nivel do modulo nao existe `return` — e um `.mjs` com `await` de topo nao
 * pode abortar no meio. A primeira versao usava `return` dentro do `else` e
 * quebrava com `SyntaxError: Illegal return statement`, antes de medir nada.
 */
async function main() {
  const porta = 9911;
  const perfil = mkdtempSync(join(tmpdir(), 'roquetify-teclado-'));
  const servidor = spawn(process.execPath, ['server.mjs'], { cwd: APP, stdio: 'ignore' });
  await ESPERA(3000);

  const chrome = spawn(navegador, [
    `--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`,
    '--headless=new', '--no-first-run', '--disable-gpu', '--mute-audio', 'about:blank',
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

    // A fila e montada pelo caminho REAL: a sessao gravada e restaurada pelo
    // app. Gravar no NOVO documento evita o `beforeunload` do documento antigo
    // sobrescrever — armadilha que custou quatro sondas na rodada do arrastar.
    const faixas = [
      { id: 'sonda:A', name: 'Alfa', creator: 'Banda A', streamUrl: 'audius:sondaA' },
      { id: 'sonda:B', name: 'Bravo', creator: 'Banda B', streamUrl: 'audius:sondaB' },
      { id: 'sonda:C', name: 'Charlie', creator: 'Banda C', streamUrl: 'audius:sondaC' },
    ];
    const sessao = {
      currentTrack: faixas[0], queueTracks: faixas,
      position: 0, volume: 0.8, playbackRate: 1,
      shuffleEnabled: false, repeatMode: 0, savedAt: Date.now(),
    };

    await enviar('Page.addScriptToEvaluateOnNewDocument', {
      source: `localStorage.setItem('roquetify:playback-session', ${JSON.stringify(JSON.stringify(sessao))});`,
    });

    console.log('[*] carregando o app com uma fila de 3 faixas...');
    await enviar('Page.navigate', { url: 'http://127.0.0.1:4173/' });
    await ESPERA(4000);

    // Abre o painel: `renderQueue()` so roda ao clicar no botao da fila.
    await avaliar(`document.getElementById('queue-toggle').click()`);
    await ESPERA(600);

    const antes = await avaliar(`[...document.querySelectorAll('#queue-list .queue-item strong')].map(e => e.textContent)`);
    console.log('[*] ordem ANTES: ' + JSON.stringify(antes));

    // A alca e focavel e tem as instrucoes para leitor de tela?
    const acessibilidade = await avaliar([
      '(function () {',
      '  var h = document.querySelector("#queue-list .queue-handle");',
      '  if (!h) return { existe: false };',
      '  return {',
      '    existe: true,',
      '    focavel: h.tabIndex >= 0,',
      '    papel: h.getAttribute("role"),',
      '    rotulo: h.getAttribute("aria-label"),',
      '    titulo: h.getAttribute("title"),',
      '  };',
      '})()',
    ].join('\n'));

    console.log('    alca focavel : ' + acessibilidade.focavel);
    console.log('    papel        : ' + acessibilidade.papel);
    console.log('    rotulo       : ' + JSON.stringify(String(acessibilidade.rotulo ?? '').slice(0, 80)));
    console.log();

    if (!acessibilidade.existe || !acessibilidade.focavel) {
      console.log('[XX] a alca nao existe ou nao e focavel — o teclado nao tem por onde entrar');
      process.exitCode = 1;
      return;
    }

    // Foca a TERCEIRA faixa e aperta seta para cima.
    await avaliar(`document.querySelectorAll('#queue-list .queue-handle')[2].focus()`);
    const focadoAntes = await avaliar(`document.activeElement.getAttribute('aria-label')`);

    // A tecla e enviada pelo CDP, nao por `dispatchEvent` sintetico: assim o
    // caminho e o mesmo do usuario, incluindo o `preventDefault`.
    const tecla = async (key) => {
      const codigo = key === 'ArrowUp' ? 'ArrowUp' : 'ArrowDown';
      const vk = key === 'ArrowUp' ? 38 : 40;
      await enviar('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: codigo, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
      await enviar('Input.dispatchKeyEvent', { type: 'keyUp', key, code: codigo, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    };

    await tecla('ArrowUp');
    await ESPERA(500);

    const depois = await avaliar(`[...document.querySelectorAll('#queue-list .queue-item strong')].map(e => e.textContent)`);
    const focadoDepois = await avaliar(`document.activeElement.getAttribute('aria-label')`);
    const rolagem = await avaliar(`document.getElementById('queue-list').scrollTop`);

    console.log('[*] ordem DEPOIS: ' + JSON.stringify(depois));
    console.log();

    // Segunda seta: o foco foi junto? Se nao foi, esta segunda seta moveria
    // OUTRA faixa — que e o defeito que o `destino` existe para evitar.
    await tecla('ArrowUp');
    await ESPERA(500);
    const terceira = await avaliar(`[...document.querySelectorAll('#queue-list .queue-item strong')].map(e => e.textContent)`);
    console.log('[*] apos 2a seta : ' + JSON.stringify(terceira));

    // Borda: no topo, a seta nao pode mover nem perder o foco.
    const antesDaBorda = await avaliar(`[...document.querySelectorAll('#queue-list .queue-item strong')].map(e => e.textContent)`);
    await tecla('ArrowUp');
    await ESPERA(400);
    const depoisDaBorda = await avaliar(`[...document.querySelectorAll('#queue-list .queue-item strong')].map(e => e.textContent)`);
    const focoNaBorda = await avaliar(`document.activeElement.getAttribute('aria-label')`);

    console.log();
    console.log('='.repeat(76));
    console.log('RESULTADO');
    console.log('='.repeat(76));
    console.log();

    const mudouUma = JSON.stringify(antes) !== JSON.stringify(depois);
    const focoAcompanhou = String(focadoDepois) !== String(focadoAntes);
    const subiuDeNovo = JSON.stringify(depois) !== JSON.stringify(terceira);
    const parouNaBorda = JSON.stringify(antesDaBorda) === JSON.stringify(depoisDaBorda);

    console.log(`  ${acessibilidade.focavel ? '[ok]' : '[XX]'} a alca recebe foco (tabIndex >= 0)`);
    console.log(`  ${acessibilidade.papel === 'button' ? '[ok]' : '[XX]'} papel e "button" para leitor de tela`);
    console.log(`  ${acessibilidade.rotulo ? '[ok]' : '[XX]'} aria-label descreve a acao`);
    console.log(`  ${mudouUma ? '[ok]' : '[XX]'} a seta para cima MOVEU a faixa`);
    console.log(`  ${focoAcompanhou ? '[ok]' : '[XX]'} o foco FOI JUNTO com a faixa`);
    console.log(`  ${subiuDeNovo ? '[ok]' : '[XX]'} a segunda seta continuou movendo a MESMA faixa`);
    console.log(`  ${parouNaBorda ? '[ok]' : '[XX]'} no topo, a seta nao faz nada`);
    console.log(`  ${rolagem === 0 ? '[ok]' : '[aviso]'} a lista nao rolou durante o movimento (scrollTop=${rolagem})`);

    const falhas = [!acessibilidade.focavel, acessibilidade.papel !== 'button', !acessibilidade.rotulo,
      !mudouUma, !focoAcompanhou, !subiuDeNovo, !parouNaBorda].filter(Boolean).length;

    console.log();
    console.log(falhas === 0
      ? '  VEREDITO: PASSOU — reordenacao por teclado funcionando de ponta a ponta'
      : `  VEREDITO: FALHOU em ${falhas} verificacao(oes)`);
    if (falhas) process.exitCode = 1;
    console.log();

    ws.close();
  } finally {
    try { chrome.kill(); } catch {}
    try { servidor.kill(); } catch {}
    await ESPERA(400);
    try { rmSync(perfil, { recursive: true, force: true }); } catch {}
  }
}
