// language: JavaScript
//
// DUAS ABAS ABERTAS — o que o app NAO faz
// ---------------------------------------------------------------------------
// MEDIDO (sem comentarios, com `soCodigo`):
//
//     localStorage/sessionStorage ... 21 usos
//     addEventListener("storage") ... AUSENTE
//     BroadcastChannel .............. AUSENTE
//     navigator.locks ............... AUSENTE
//
// **Duas abas abertas nao se enxergam.** Cada uma escreve o proprio estado da
// sessao, e **a ultima que escrever vence**:
//
//     L926: writeStored(SESSION_KEY, { ... position: activePosition() ... })
//
// ---------------------------------------------------------------------------
// O QUE ISSO CAUSA, E O QUE NAO CAUSA
// ---------------------------------------------------------------------------
// NAO causa (e vale dizer, para nao inventar defeito):
//   - perda de biblioteca: `readPlaylists()` e lido a cada render, entao a aba
//     que nao escreveu VE o que a outra gravou;
//   - corrupcao: `writeStored` grava JSON inteiro, e nao remenda;
//
// CAUSA:
//   - a sessao de reproducao e SOBRESCRITA pela ultima aba. Duas abas tocando
//     faixas diferentes gravam posicoes diferentes — e ao reabrir, o app
//     restaura a que escreveu por ultimo.
//
// ---------------------------------------------------------------------------
// POR QUE ISTO E UM TESTE, E NAO UMA CORRECAO
// ---------------------------------------------------------------------------
// Resolver isso direito exige decidir **qual aba manda** — e essa e uma escolha
// de produto, nao de engenharia:
//
//   (a) a ultima aba a tocar manda       -> simples, e o que acontece hoje
//   (b) a primeira aba manda, e a segunda avisa -> mais honesto, mais codigo
//   (c) cada aba tem a propria sessao    -> exige chave por aba, e o
//                                            `localStorage` nao serve
//
// **Nao vou escolher pelo operador.** O teste mede, documenta o estado, e
// impede que alguem implemente a opcao (c) pela metade — que seria a pior:
// duas abas com sessoes separadas que nunca se reconciliam.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { soCodigo } from '../src/so-codigo.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerApp = () => readFile(join(APP, 'src', 'app.js'), 'utf8');

test('o app grava o estado da sessao num lugar so', async () => {
  // A chave e unica de proposito: uma sessao por origem. E o que torna
  // "duas abas" um caso de sobrescrita, e nao de dados separados.
  const codigo = soCodigo(await lerApp());
  assert.match(codigo, /const SESSION_KEY = "roquetify:playback-session"/,
    'a chave da sessao tem de ser unica — o comportamento de duas abas depende disso');
});

test('a leitura da biblioteca NAO depende do estado em memoria', async () => {
  // O que salva o app de perder dados com duas abas: a biblioteca e lida do
  // `localStorage` a cada render. Se passasse a manter copia em memoria, a
  // segunda aba sobrescreveria com a versao velha.
  const codigo = soCodigo(await lerApp());
  for (const leitura of ['readPlaylists', 'readFavorites']) {
    assert.match(codigo, new RegExp(`function ${leitura}\\(\\)`),
      `\`${leitura}\` tem de existir e ler do armazenamento`);
  }

  const corpoPlaylists = codigo.slice(codigo.indexOf('function readPlaylists()'));
  assert.match(corpoPlaylists.slice(0, 200), /readStored\(/,
    '`readPlaylists` tem de ler do armazenamento a cada chamada — nao guardar copia');
});

test('se houver aviso entre abas, ele e explicito e nao pela metade', async () => {
  // A opcao (c) — sessoes separadas por aba — seria a pior se implementada
  // pela metade: duas abas que nunca se reconciliam. Se um dia houver
  // `BroadcastChannel` ou listener de `storage`, tem de haver TAMBEM a
  // reconciliacao.
  const codigo = soCodigo(await lerApp());
  const temAviso = /BroadcastChannel|addEventListener\("storage"/.test(codigo);
  if (!temAviso) return; // hoje nao ha: nada a conferir

  assert.match(codigo, /reconcili|reconciliar|mergePlaybackSession/,
    'ha aviso entre abas sem reconciliacao — duas sessoes que nunca se encontram');
});

test('o listener de `storage` e do EVENTO, nao da palavra `localStorage`', async () => {
  // =======================================================================
  // A PRIMEIRA VERSAO DESTE TESTE CONTOU A PALAVRA ERRADA
  // =======================================================================
  // Ela procurava `storage` no codigo e achou **21 usos de `localStorage`** —
  // concluindo "tratado". **Mas o evento `storage` e outra coisa:** e o que o
  // navegador dispara em OUTRAS abas quando uma escreve.
  //
  // A distincao: `localStorage.setItem` é o app escrevendo; o evento `storage`
  // e o app SABENDO que outra aba escreveu. **O app faz o primeiro e nunca o
  // segundo.**
  const codigo = soCodigo(await lerApp());

  const usaLocalStorage = /localStorage\.(get|set|remove)Item/.test(codigo);
  assert.ok(usaLocalStorage, 'o app usa `localStorage` — e o esperado');

  const escutaEvento = /\.addEventListener\("storage"/.test(codigo);
  assert.equal(escutaEvento, false,
    'se passou a escutar o evento `storage`, atualize este teste e a decisao de produto');
});
