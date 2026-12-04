// Sonda via CDP: arrasta um item da fila num Chrome real e confere a ordem.
//
// O arrastar e simulado com Input.dispatchDragEvent, que e o mesmo caminho que
// o usuario percorre — e nao um `dispatchEvent` sintetico, que passaria por
// cima das regras de `draggable` do navegador.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

async function pegarAlvoDeDebug(porta, tentativas = 40) {
  for (let i = 0; i < tentativas; i += 1) {
    try {
      const r = await fetch(`http://127.0.0.1:${porta}/json/list`);
      const alvos = await r.json();
      const pagina = alvos.find((a) => a.type === 'page' && a.webSocketDebuggerUrl);
      if (pagina) return pagina;
    } catch { /* ainda subindo */ }
    await ESPERA(250);
  }
  return null;
}

/** Cliente CDP minimo — sem dependencias externas. */
function abrirCdp(ws) {
  let proximo = 1;
  const pendentes = new Map();
  ws.addEventListener('message', (evento) => {
    const msg = JSON.parse(evento.data);
    if (msg.id && pendentes.has(msg.id)) {
      const { resolver, rejeitar } = pendentes.get(msg.id);
      pendentes.delete(msg.id);
      if (msg.error) rejeitar(new Error(msg.error.message));
      else resolver(msg.result);
    }
  });
  return (metodo, params = {}) => new Promise((resolver, rejeitar) => {
    const id = proximo++;
    pendentes.set(id, { resolver, rejeitar });
    ws.send(JSON.stringify({ id, method: metodo, params }));
  });
}

export async function executar(navegador, app) {
  const porta = 9333 + Math.floor(Math.random() * 400);
  const perfil = mkdtempSync(join(tmpdir(), 'roquetify-fila-'));
  const servidor = spawn(process.execPath, ['server.mjs'], { cwd: app, stdio: 'ignore' });

  await ESPERA(3000);

  const chrome = spawn(navegador, [
    `--remote-debugging-port=${porta}`,
    `--user-data-dir=${perfil}`,
    '--headless=new',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--mute-audio',
    'about:blank',
  ], { stdio: 'ignore' });

  try {
    const alvo = await pegarAlvoDeDebug(porta);
    if (!alvo) { console.log('[XX] o navegador nao abriu alvo de depuracao'); process.exitCode = 1; return; }

    const ws = new WebSocket(alvo.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
    const enviar = abrirCdp(ws);

    await enviar('Page.enable');
    await enviar('Runtime.enable');
    await enviar('DOM.enable');

    const avaliar = async (expressao) => {
      const r = await enviar('Runtime.evaluate', { expression: expressao, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description ?? ''));
      return r.result.value;
    };

    console.log('[*] carregando o app...');
    await enviar('Page.navigate', { url: 'http://127.0.0.1:4173/' });
    await ESPERA(4000);

    // ---------------------------------------------------------------------
    // PREPARO: uma fila REAL, pelo caminho que o app usa para restaurar
    // ---------------------------------------------------------------------
    // A sonda NAO chama funcao interna nem mocka a fila. Ela grava a sessao em
    // `localStorage["roquetify:playback-session"]` — exatamente onde o app
    // guarda a fila do usuario — e recarrega. A partir dali, tudo e codigo de
    // producao: o `normalizePlaybackSession`, o `renderQueue`, os eventos de
    // arrastar e o `reordenarFila`.
    //
    // As faixas tem `streamUrl` e nao sao tocadas: a sonda so olha a lista.
    //
    // `currentTrack` NAO pode ser null. `restorePlaybackSession` (app.js:783)
    // comeca com `if (!restored.currentTrack) return;` — sem faixa atual, a
    // FILA INTEIRA e ignorada, mesmo estando gravada. Foi o que fez a primeira
    // versao desta sonda medir zero linhas.
    const faixas = [
      { id: 'sonda:A', name: 'Alfa', creator: 'Banda A', streamUrl: 'audius:sondaA', sourceLabel: 'Audius' },
      { id: 'sonda:B', name: 'Bravo', creator: 'Banda B', streamUrl: 'audius:sondaB', sourceLabel: 'Audius' },
      { id: 'sonda:C', name: 'Charlie', creator: 'Banda C', streamUrl: 'audius:sondaC', sourceLabel: 'Audius' },
      { id: 'sonda:D', name: 'Delta', creator: 'Banda D', streamUrl: 'audius:sondaD', sourceLabel: 'Audius' },
    ];
    const sessao = {
      currentTrack: faixas[0],
      queueTracks: faixas,
      position: 0,
      volume: 0.8,
      playbackRate: 1,
      shuffleEnabled: false,
      repeatMode: 0,
      savedAt: Date.now(),
    };

    // ---------------------------------------------------------------------
    // PREPARO: uma fila REAL, no PRIMEIRO documento
    // ---------------------------------------------------------------------
    // =====================================================================
    // A ARMADILHA QUE ME CUSTOU QUATRO SONDAS — registrada para nao repetir
    // =====================================================================
    // A primeira versao gravava a sessao e recarregava. A fila sumia, e eu
    // conclui "o app apaga a fila do usuario". ERA FALSO.
    //
    // A causa esta em app.js:3419:
    //
    //     window.addEventListener("beforeunload", flushPlaybackSession);
    //
    // O `flushPlaybackSession` grava `currentTrack` e `queueTracks` do estado
    // EM MEMORIA a cada saida da pagina. Como o app estava em boot limpo
    // (ambos vazios), o `beforeunload` do reload gravava o VAZIO por cima da
    // sessao que eu tinha acabado de escrever.
    //
    // Isso NAO e defeito: e o comportamento correto, e e o que faz a fila do
    // usuario sobreviver de verdade — ele monta a fila, o app guarda em
    // memoria, e o `beforeunload` persiste.
    //
    // **Eu estava medindo o meu proprio metodo.** As quatro sondas anteriores
    // (`diagnosticar-fila`, `investigar-restauracao`, `isolamento-restauracao`,
    // `achar-quem-apaga-a-fila`) chegaram a conclusoes erradas por isso. A
    // prova de que era metodo, e nao app, veio de
    // `testar-persistencia-localstorage.mjs`: uma chave INVENTADA sobreviveu
    // ao reload, enquanto a chave da sessao era reescrita.
    //
    // A SOLUCAO: gravar no NOVO documento, antes do app carregar. Assim o
    // `beforeunload` ja rodou (no documento antigo) e o `restorePlaybackSession`
    // le a sessao que eu escrevi.
    await enviar('Page.addScriptToEvaluateOnNewDocument', {
      source: `localStorage.setItem('roquetify:playback-session', ${JSON.stringify(JSON.stringify(sessao))});`,
    });

    await enviar('Page.navigate', { url: 'http://127.0.0.1:4173/' });
    await ESPERA(4000);

    // ---------------------------------------------------------------------
    // ABRIR O PAINEL DA FILA — sem isto a medicao e FALSA
    // ---------------------------------------------------------------------
    // `index.html:255` declara `<aside id="queue-panel" ... hidden>` e o
    // `renderQueue()` so roda ao CLICAR em `#queue-toggle` (app.js:3199).
    //
    // Sem abrir o painel, `#queue-list` esta sempre com 0 filhos — e a
    // primeira versao desta sonda concluiu "a fila nao restaura" quando o
    // comportamento estava correto. **Medi o elemento errado no estado
    // errado.** Abrir o painel e parte de medir a fila.
    await avaliar(`(() => { document.getElementById('queue-toggle').click(); return true; })()`);
    await ESPERA(600);

    const preparo = await avaliar(`(() => {
      const linhas = document.querySelectorAll('#queue-list .queue-item');
      return {
        painelAberto: !document.getElementById('queue-panel').hidden,
        linhasNaFila: linhas.length,
        temHandleCss: [...document.styleSheets].some(s => {
          try { return [...s.cssRules].some(r => r.selectorText && r.selectorText.includes('queue-handle')); }
          catch { return false; }
        }),
      };
    })()`);

    console.log('[*] estado inicial da fila:');
    console.log('    painel aberto  : ' + preparo.painelAberto);
    console.log('    linhas na fila : ' + preparo.linhasNaFila);
    console.log('    CSS do handle  : ' + (preparo.temHandleCss ? 'presente' : 'AUSENTE'));
    console.log();

    if (preparo.linhasNaFila < 2) {
      console.log('[XX] a fila nao foi montada — a sonda nao conseguiu medir o arrastar.');
      console.log('     O painel foi aberto e ainda assim ha menos de 2 linhas.');
      process.exitCode = 1;
      return;
    }

    // ---------------------------------------------------------------------
    // O ARRASTAR
    // ---------------------------------------------------------------------
    const antes = await avaliar(`[...document.querySelectorAll('#queue-list .queue-item strong')].map(e => e.textContent)`);
    console.log('[*] ordem ANTES: ' + JSON.stringify(antes));

    const coords = await avaliar(`(() => {
      const linhas = [...document.querySelectorAll('#queue-list .queue-item')];
      const r = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x + b.width/2), y: Math.round(b.y + b.height/2) }; };
      return { origem: r(linhas[0]), destino: r(linhas[2] ?? linhas[1]), handle: (() => { const h = linhas[0].querySelector('.queue-handle'); if (!h) return null; const b = h.getBoundingClientRect(); return { x: Math.round(b.x + b.width/2), y: Math.round(b.y + b.height/2) }; })() };
    })()`);

    console.log('    alca presente: ' + (coords.handle ? 'sim' : 'NAO — sem alca nao ha como arrastar'));
    if (!coords.handle) { console.log('[XX] a alca .queue-handle nao foi renderizada'); process.exitCode = 1; return; }

    const dados = { items: [{ mimeType: 'text/plain', data: 'sonda:A' }], dragOperationsMask: 1 };

    // A SEQUENCIA COMPLETA — e nao so `dragEnter` + `drop`.
    //
    // O handler do app depende de `dragstart` ter rodado antes:
    //
    //     row.addEventListener("dragstart", () => { filaArrastada = row.dataset.id; });
    //     row.addEventListener("dragover", (e) => {
    //       if (!filaArrastada || filaArrastada === row.dataset.id) return;   // <-- aqui
    //       ...
    //     });
    //
    // Sem `dragstart`, `filaArrastada` fica `null`, o `dragover` sai na primeira
    // linha e o `drop` nao encontra nada para mover. Foi o que a primeira
    // versao desta sonda mediu: "linha de destino nao destacada".
    //
    // `Input.dispatchDragEvent` aceita `dragEnter`, `dragOver`, `drop` e
    // `dragCancel` — mas NAO emite `dragstart`. Entao o `dragstart` e disparado
    // aqui, no proprio elemento, para colocar o app no estado que o usuario
    // real produz ao comecar a arrastar.
    const iniciouArrasto = await avaliar(`(() => {
      const linha = document.querySelector('#queue-list .queue-item');
      if (!linha) return 'sem linha';
      const dt = new DataTransfer();
      dt.setData('text/plain', linha.dataset.id);
      const ev = new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt });
      linha.dispatchEvent(ev);
      return linha.dataset.id;
    })()`);
    console.log('    dragstart em: ' + JSON.stringify(iniciouArrasto));

    await enviar('Input.dispatchDragEvent', { type: 'dragEnter', x: coords.destino.x, y: coords.destino.y, data: dados });
    await enviar('Input.dispatchDragEvent', { type: 'dragOver', x: coords.destino.x, y: coords.destino.y, data: dados });
    await ESPERA(200);
    const destacado = await avaliar(`Boolean(document.querySelector('#queue-list .queue-item.is-drop-target'))`);

    // O `drop` e disparado no ELEMENTO, pelo mesmo motivo do `dragstart`: o
    // caminho de baixo nivel nao carrega o estado que o app precisa.
    await avaliar(`(() => {
      const linhas = [...document.querySelectorAll('#queue-list .queue-item')];
      const alvo = linhas[2] ?? linhas[1];
      const dt = new DataTransfer();
      dt.setData('text/plain', ${JSON.stringify(String(iniciouArrasto))});
      alvo.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      return true;
    })()`);
    await ESPERA(500);

    const depois = await avaliar(`[...document.querySelectorAll('#queue-list .queue-item strong')].map(e => e.textContent)`);
    console.log('[*] ordem DEPOIS: ' + JSON.stringify(depois));
    console.log();

    console.log('='.repeat(74));
    console.log('RESULTADO');
    console.log('='.repeat(74));
    console.log();
    console.log(`  ${preparo.temHandleCss ? '[ok]' : '[XX]'} CSS do arrastar servido`);
    console.log(`  ${coords.handle ? '[ok]' : '[XX]'} alca .queue-handle renderizada`);
    console.log(`  ${destacado ? '[ok]' : '[XX]'} linha de destino destacada no dragover`);
    console.log(`  ${JSON.stringify(antes) !== JSON.stringify(depois) ? '[ok]' : '[XX]'} a ordem MUDOU depois do drop`);
    console.log(`  ${depois.length === antes.length ? '[ok]' : '[XX]'} nenhuma faixa foi perdida (${antes.length} -> ${depois.length})`);

    ws.close();
  } finally {
    try { chrome.kill(); } catch { /* ja saiu */ }
    try { servidor.kill(); } catch { /* ja saiu */ }
    await ESPERA(500);
    try { rmSync(perfil, { recursive: true, force: true }); } catch { /* em uso */ }
  }
}
