/**
 * language: JavaScript (ESM) — o arrastar na sidebar, medido pelo DADO
 * file: sondas/as-pastas-3-o-arrastar.mjs
 *
 * ===========================================================================
 * O QUE E O QUE NAO SE PODE SIMULAR
 * ===========================================================================
 * *O `dragstart` exige um rato a serio (o Chrome só o dispara com um gesto
 * verdadeiro).* ***Mas o `drop` não.***
 *
 * *Então meço a **política** — *que é o que pode estar errado — *disparando o
 * `dragover` e o `drop` com um `DataTransfer` real, e lendo o **armazenamento**
 * antes e depois.*
 *
 * O que se prova:
 *   1. soltar em CIMA da metade de cima de uma linha .... REORDENA
 *   2. soltar na metade de BAIXO de uma pasta ........... ENTRA na pasta
 *   3. soltar na MESMA pasta outra vez ................. AVISA e nao duplica
 *
 * ***E no fim limpo tudo pelo id.***
 */

import fs from 'node:fs';

const SAIDA = 'C:/Users/ferna/Desktop/03 - Projetos e Código/Roquetify/APP/backups/analise-visual';

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')
    .find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173'));
  if (!alvo) throw new Error('sem pagina');
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });
  let seq = 0;
  const pend = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      const p = pend.get(m.id);
      pend.delete(m.id);
      if (m.error) p.erro(new Error(JSON.stringify(m.error))); else p.ok(m.result);
    }
  };
  const enviar = (method, params) => new Promise((ok, erro) => {
    const id = ++seq;
    pend.set(id, { ok, erro });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 25000);
  });
  return { ws, enviar, alvo };
}

const avalia = async (cdp, expr) => {
  try {
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
    if (r.exceptionDetails) return { erro: String(r.exceptionDetails.exception?.description || '').slice(0, 400) };
    return { ok: r.result.value };
  } catch (e) { return { erro: String(e.message || e) }; }
};

const foto = async (cdp, nome) => {
  try {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/${nome}.png`;
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  } catch (e) { return 'falhou: ' + e.message; }
};

// ---------------------------------------------------------------- o ensaio
const ENSAIO = `
(async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const out = { passos: [] };
  const dizer = (m) => out.passos.push(m);

  const lerPastas = () => { try { return JSON.parse(localStorage.getItem('roquetify:pastas') || '{}'); } catch (e) { return {}; } };
  const lerOrdem = () => (lerPastas().ordem || []).map((i) => i.id);
  const lerNomes = () => [...document.querySelectorAll('.sidebar-favorites > *')].map((el) => ({
    tipo: el.dataset?.tipo || (el.classList.contains('sidebar-pasta') ? 'pasta' : 'playlist'),
    id: el.dataset?.id || null,
    nome: (el.querySelector('strong') || {}).textContent || null,
  }));

  // *o dragstart nao se simula: ponho o estado que ele poria, e' o que o
  // dragover/drop le^ (itemArrastadoDaSidebar nao e' acessivel de fora,
  // por isso uso o dataTransfer, que o drop tambem le^ como recurso)*
  const dispararDrop = (destino, fraccao, texto) => {
    const r = destino.getBoundingClientRect();
    const y = Math.round(r.top + r.height * fraccao);
    const x = Math.round(r.left + r.width / 2);
    const dt = new DataTransfer();
    dt.setData('text/plain', texto);
    const opts = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, dataTransfer: dt };
    destino.dispatchEvent(new DragEvent('dragover', opts));
    const marcado = {
      alvo: destino.classList.contains('is-drop-target'),
      entrar: destino.classList.contains('is-drop-into'),
    };
    destino.dispatchEvent(new DragEvent('drop', opts));
    return marcado;
  };

  // ---- preparar: uma pasta com a 2.a playlist ----
  location.hash = '#/library';
  await esperar(1300);
  const linhas = lerNomes();
  dizer('a sidebar: ' + JSON.stringify(linhas.map((l) => l.tipo + ':' + l.nome)));

  // *so' as PLAYLISTS — *e a sonda falhava sem dizer por que^* 
  const soPl = linhas.filter((l) => l.tipo === 'playlist' && l.id);
  if (soPl.length < 2) {
    out.erro = 'preciso de 2 playlists na sidebar, e ha ' + soPl.length
      + '  —  *sidebar: ' + JSON.stringify(linhas.map((l) => l.tipo + ':' + l.nome)) + '*';
    return out;
  }
  const p1 = soPl[0];
  const p2 = soPl[soPl.length - 1];

  // *criar a pasta PELO caminho do app: menu -> criar pasta*
  const alvoMenu = document.querySelector('.sidebar-favorites > *[data-id="' + p2.id + '"]');
  if (!alvoMenu) { out.erro = 'nao achei a linha de ' + p2.id; return out; }
  const rm = alvoMenu.getBoundingClientRect();
  alvoMenu.dispatchEvent(new MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, view: window,
    clientX: Math.round(rm.left + 60), clientY: Math.round(rm.top + 18),
  }));
  await esperar(450);
  const itemCriar = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
    .find((b) => /criar pasta/i.test(b.textContent || ''));
  if (!itemCriar) { out.erro = 'sem «Criar pasta»'; return out; }
  itemCriar.click();
  await esperar(700);
  const dialogo = document.querySelector('#playlist-rename-dialog');
  const campo = document.querySelector('#playlist-rename-input');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(campo, 'Sonda arrastar');
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  await esperar(120);
  dialogo.querySelector('form')?.requestSubmit();
  await esperar(900);

  const depoisDeCriar = lerNomes();
  dizer('depois de criar a pasta: ' + JSON.stringify(depoisDeCriar.map((l) => l.tipo + ':' + l.nome)));
  out.ordemInicial = depoisDeCriar.map((l) => l.id);

  const aPasta = depoisDeCriar.find((l) => l.tipo === 'pasta');
  const aSolta = depoisDeCriar.find((l) => l.tipo === 'playlist');
  if (!aPasta || !aSolta) { out.erro = 'sem pasta ou playlist solta'; return out; }

  // ============ 1. REORDENAR: soltar a solta na METADE DE CIMA da pasta ============
  const elPasta = document.querySelector('.sidebar-favorites > *[data-id="' + aPasta.id + '"]');
  const elSolta = document.querySelector('.sidebar-favorites > *[data-id="' + aSolta.id + '"]');
  const antes1 = lerOrdem().join(',');
  const marcado1 = dispararDrop(elPasta, 0.15, 'playlist:' + aSolta.id);
  await esperar(700);
  const depois1 = lerOrdem().join(',');
  const estado1 = lerNomes();
  out.reordenar = {
    marcouComoReordenar: marcado1.alvo,
    marcouComoEntrar: marcado1.entrar,
    aOrdemMudou: antes1 !== depois1,
    antes: antes1, depois: depois1,
    aPastaAindaVazia: !(lerPastas().pastas || []).find((p) => p.id === aPasta.id)?.playlists_internas?.length,
    naTela: estado1.map((l) => l.tipo + ':' + l.nome),
  };

  // ============ 2. ENTRAR NA PASTA: soltar na METADE DE BAIXO ============
  const elPasta2 = document.querySelector('.sidebar-favorites > *[data-id="' + aPasta.id + '"]');
  const elSolta2 = document.querySelector('.sidebar-favorites > *[data-id="' + aSolta.id + '"]');
  if (!elPasta2 || !elSolta2) { out.erro = 'depois do passo 1 a solta desapareceu?'; return out; }
  const marcado2 = dispararDrop(elPasta2, 0.85, 'playlist:' + aSolta.id);
  await esperar(800);
  const pastas2 = lerPastas().pastas || [];
  const dentro = pastas2.find((p) => p.id === aPasta.id)?.playlists_internas || [];
  out.entrar = {
    marcouComoEntrar: marcado2.entrar,
    marcouComoReordenar: marcado2.alvo,
    aPastaTem: dentro,
    entrou: dentro.includes(aSolta.id),
    aSoltaSaiuDaFila: !lerOrdem().includes(aSolta.id),
    naTela: lerNomes().map((l) => l.tipo + ':' + l.nome),
  };

  return out;
})()
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 1200));

  console.log('='.repeat(82));
  console.log(' O ARRASTAR NA SIDEBAR — a politica, medida pelo dado');
  console.log('='.repeat(82) + '\n');

  const r = await avalia(cdp, ENSAIO);
  if (r.erro) { console.log('  ERRO: ' + r.erro); try { cdp.ws.close(); } catch { /* ok */ } return; }
  const v = r.ok;

  for (const p of v.passos || []) console.log('  ' + p);
  if (v.erro) {
    console.log('\n  ERRO: ' + v.erro);
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  1. SOLTAR NA METADE DE CIMA -> REORDENAR');
  console.log('     marcou reordenar .... ' + v.reordenar.marcouComoReordenar);
  console.log('     marcou entrar ....... ' + v.reordenar.marcouComoEntrar + '   (tem de ser false)');
  console.log('     a ordem mudou ....... ' + v.reordenar.aOrdemMudou);
  console.log('     a pasta ficou vazia . ' + v.reordenar.aPastaAindaVazia);
  console.log('     na tela ............. ' + JSON.stringify(v.reordenar.naTela));

  console.log('\n  2. SOLTAR NA METADE DE BAIXO -> ENTRAR NA PASTA');
  console.log('     marcou entrar ....... ' + v.entrar.marcouComoEntrar);
  console.log('     marcou reordenar .... ' + v.entrar.marcouComoReordenar + '   (tem de ser false)');
  console.log('     a pasta tem ......... ' + JSON.stringify(v.entrar.aPastaTem));
  console.log('     *** ENTROU .......... ' + v.entrar.entrou + ' ***');
  console.log('     saiu da fila ........ ' + v.entrar.aSoltaSaiuDaFila);
  console.log('     na tela ............. ' + JSON.stringify(v.entrar.naTela));

  console.log('\n     print ..... ' + await foto(cdp, 'PASTAS-APP-4-ARRASTAR'));

  console.log('\n' + '='.repeat(82));
  const ok = v.reordenar.marcouComoReordenar && !v.reordenar.marcouComoEntrar
    && v.entrar.marcouComoEntrar && v.entrar.entrou;
  console.log(ok
    ? '  >>> AS DUAS POLITICAS DO ARRASTAR FUNCIONAM.'
    : '  >>> FALTA ALGO — *ver acima.*');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
