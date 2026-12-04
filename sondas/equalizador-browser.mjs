// language: JavaScript â€” sonda do navegador: o EQUALIZADOR funciona sem MUDAR o som?
//
// ===========================================================================
// AS TRES COISAS QUE PRECISAM SER PROVADAS
// ===========================================================================
// A cadeia do EQ foi projetada em volta de um risco: `createMediaElementSource`
// faz o audio sair pela AudioContext, e um grafo sem destino significa SILENCIO
// sem erro e sem aviso.
//
// Os 17 testes unitarios provam a TOPOLOGIA (o ultimo filtro esta ligado ao
// destino). Esta sonda prova o COMPORTAMENTO no navegador:
//
//   1. o audio CONTINUA SAINDO com o EQ ligado?
//   2. mexer numa banda REALMENTE altera a saida?
//   3. desligar VOLTA ao som original?
//
// A medicao e feita com AnalyserNode: le o espectro do audio que esta sendo
// reproduzido, antes e depois. Nao e "o codigo parece certo" â€” e o numero que
// sai do grafo.
//
// Roda com: node sondas/equalizador-browser.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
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

async function main() {
  const porta = 9955;
  const perfil = mkdtempSync(join(tmpdir(), 'roquetify-eq-'));

  // =========================================================================
  // O RUÃDO Ã‰ GERADO DENTRO DO NAVEGADOR â€” e isto Ã© uma decisÃ£o, nÃ£o preguiÃ§a
  // =========================================================================
  // A primeira versÃ£o gravava um WAV em `sondas/` e apontava o `<audio>` para
  // ele. Falhou com:
  //
  //     NotSupportedError: Failed to load because no supported source was found
  //
  // A causa nÃ£o era o WAV: o servidor tem uma lista FECHADA de arquivos
  // pÃºblicos (`server.mjs:3022`), e `/sondas/...` nÃ£o estÃ¡ nela.
  //
  // **E estÃ¡ certo assim.** Afrouxar a lista para a sonda funcionar seria
  // expor a pasta de diagnÃ³stico pela rede â€” trocar seguranÃ§a por conveniÃªncia
  // de teste. Gerar o buffer com `AudioBuffer` no prÃ³prio navegador nÃ£o toca
  // em permissÃ£o nenhuma, e ainda elimina o arquivo temporÃ¡rio.
  //
  // RuÃ­do branco de propÃ³sito: tem energia em TODAS as bandas, entÃ£o mexer em
  // qualquer uma delas muda o espectro. Uma senoide pura sÃ³ reagiria a uma
  // banda, e as outras nove pareceriam quebradas.

  const servidor = spawn(process.execPath, ['server.mjs'], { cwd: APP, stdio: 'ignore' });
  await ESPERA(3000);

  const chrome = spawn(navegador, [
    `--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`,
    '--headless=new', '--no-first-run', '--disable-gpu',
    // `--mute-audio` NAO e usado: o AnalyserNode le o grafo, nao a placa de
    // som, mas o Chrome pode suspender o renderizador sem saida. `--autoplay-policy`
    // permite o play() sem interacao do usuario.
    '--autoplay-policy=no-user-gesture-required',
    'about:blank',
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
    await ESPERA(4000);

    // -----------------------------------------------------------------------
    // A MEDICAO
    // -----------------------------------------------------------------------
    // Instala um AnalyserNode DEPOIS do ultimo filtro do EQ, toca o ruido, e
    // le o espectro em tres estados: EQ plano, EQ com graves realcados, EQ
    // desligado.
    //
    // Se o grafo estiver quebrado (sem destino), o espectro fica em silencio
    // nos tres â€” e a sonda acusa.
    // O codigo do navegador vive em `equalizador-medicao.js` e e LIDO,
    // nao interpolado num template literal. Ver o cabecalho daquele arquivo:
    // escapar crases como \` dentro de um template literal NAO funciona —
    // produz uma crase literal e fecha a string.
    const codigoDeMedicao = readFileSync(join(AQUI, "equalizador-medicao.js"), "utf8");
    const medicao = await avaliar(codigoDeMedicao);

    console.log();
    console.log('='.repeat(78));
    console.log('MEDICAO DO ESPECTRO (AnalyserNode, ruido branco)');
    console.log('='.repeat(78));
    console.log();

    if (medicao?.__erro) {
      console.log('  [XX] erro na medicao: ' + String(medicao.__erro).slice(0, 200));
      process.exitCode = 1;
      return;
    }

    // =======================================================================
    // A PROVA USA A SOMA DA REGIAO GRAVE, NAO O PIQUE
    // =======================================================================
    // A versao anterior julgava pelo PIQUE das 16 primeiras bins. Medido, isso
    // deu +12 dB -> 183 e -12 dB -> 177 contra plano 189 — **os dois extremos
    // do MESMO lado do plano**, que foi lido como "a sonda mede errado".
    //
    // O defeito era da MEDIDA. Com fftSize 2048 a 48 kHz, cada bin cobre
    // 23,44 Hz:
    //
    //     banda  31 Hz -> bin 1,3
    //     banda  62 Hz -> bin 2,6
    //     banda 125 Hz -> bin 5,3
    //
    // O ganho se espalha pelos bins 0..8 e **o bin do maximo MIGRA** conforme o
    // ganho sobe: o lowshelf de 31 Hz levanta a bin 1, os sinos de 62/125 Hz
    // levantam 2..5. Comparar o maximo entre estados compara picos de bins
    // DIFERENTES.
    //
    // A soma das bins 0..8 nao tem esse problema: se a energia migra de bin, a
    // soma continua refletindo o ganho total aplicado.
    //
    // A escala continua valendo para interpretar: `getByteFrequencyData` mapeia
    // -100..-30 dBFS em 0..255, ou seja **0,27 dB por nivel**. Doze dB valem
    // ~44 niveis POR BIN; somados por 9 bins, a soma tem folga muito maior.
    const linha = (rotulo, m) => console.log(
      `  ${rotulo.padEnd(34)} soma=${String(m.grave).padStart(5)}  pico=${String(m.picoGrave).padStart(4)} (bin ${String(m.binDoPico).padStart(2)})  agudos=${String(m.agudos).padStart(4)}`
    );
    linha('EQ plano (ganho 0)', medicao.plano);
    linha('EQ com graves +12 dB', medicao.realcado);
    linha('EQ com graves -12 dB', medicao.atenuado);
    linha('EQ plano DE NOVO (prova)', medicao.planoRepetido);
    linha('sem EQ (caminho original)', medicao.semEQ);

    // A distribuicao por bin, que mostra ONDE a energia esta em cada estado.
    // E o diagnostico que denuncia o deslocamento do pico.
    console.log();
    console.log('  DISTRIBUICAO POR BIN (bins 0..8, ~0 a 211 Hz)');
    for (const [rotulo, m] of [['plano', medicao.plano], ['+12 dB', medicao.realcado], ['-12 dB', medicao.atenuado], ['sem EQ', medicao.semEQ]]) {
      console.log(`    ${rotulo.padEnd(10)} ${m.porBin.map(v => String(v).padStart(4)).join('')}`);
    }

    console.log();
    console.log('='.repeat(78));
    console.log('VEREDITO');
    console.log('='.repeat(78));
    console.log();

    const temSom = medicao.plano.grave > 0 || medicao.semEQ.grave > 0;
    // 12 dB valem ~44 niveis por bin na escala do AnalyserNode. Somados por 9
    // bins, o esperado passa de 200; exigir 60 e conservador e ainda esta muito
    // acima do ruido de medicao.
    const realcou = medicao.realcado.grave - medicao.plano.grave >= 60;
    const atenuou = medicao.plano.grave - medicao.atenuado.grave >= 60;
    // A PROVA DO GRAFO LIMPO: o mesmo estado medido em pontos distantes da
    // sequencia. Se houvesse acumulo, a repeticao divergiria — foi assim que
    // o defeito antigo apareceu (111 -> 151).
    const semAcumulo = Math.abs(medicao.planoRepetido.grave - medicao.plano.grave) <= 20;
    const voltou = Math.abs(medicao.semEQ.grave - medicao.plano.grave) <= 40;

    const difRealce = medicao.realcado.grave - medicao.plano.grave;
    const difAtenuacao = medicao.plano.grave - medicao.atenuado.grave;

    console.log(`  ${temSom ? '[ok]' : '[XX]'} o audio SAI com o EQ na cadeia (soma=${medicao.plano.grave})`);
    console.log(`  ${realcou ? '[ok]' : '[XX]'} +12 dB AUMENTA a regiao grave em ${difRealce} pontos`);
    console.log(`  ${atenuou ? '[ok]' : '[XX]'} -12 dB DIMINUI a regiao grave em ${difAtenuacao} pontos`);
    console.log(`  ${semAcumulo ? '[ok]' : '[XX]'} grafo LIMPO: repetir o plano da o mesmo valor (${medicao.plano.grave} vs ${medicao.planoRepetido.grave})`);
    console.log(`  ${voltou ? '[ok]' : '[XX]'} sem EQ da o MESMO que o plano (${medicao.semEQ.grave} vs ${medicao.plano.grave})`);

    const falhas = [!temSom, !realcou, !atenuou, !semAcumulo, !voltou].filter(Boolean).length;
    console.log();
    console.log(falhas === 0
      ? '  VEREDITO: PASSOU — o EQ altera a saida com a magnitude esperada, o grafo esta limpo, e o audio continua saindo'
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
