// language: JavaScript
//
// O DEEZER DIZ POR QUE NEGA — e o app nao estava ouvindo
// ---------------------------------------------------------------------------
// Investigacao fechada em 20/10/2026, no cofre:
//   `Deezer - o muro tem nome codigo e mensagem - investigacao FECHADA`
//
// O que foi medido contra o servico:
//
//   POST https://media.deezer.com/v1/get_url
//   -> HTTP 403
//      {"errors":[{"code":1002,
//        "message":"License token has no sufficient rights on requested media."}]}
//
// E, na sessao anonima:
//
//   USER.OPTIONS.hq        = false
//   USER.OPTIONS.web_hq    = false
//   USER.OPTIONS.mobile_hq = false
//   OFFER_NAME             = "Deezer Free"
//
// ---------------------------------------------------------------------------
// POR QUE ISTO IMPORTA PARA O ADR-003
// ---------------------------------------------------------------------------
// O ADR-003 exige faixa COMPLETA. O Deezer entra hoje so como catalogo, e o
// `resolveDeezerPreview` aceita a previa de 30 s como desfecho quando os
// caminhos completos falham.
//
// MEDIDO: isso acontece em ~1,1% das consultas (1 em ~89).
//
// O que faltava era uma forma de distinguir duas situacoes que hoje se
// confundem:
//
//   (a) "esta faixa nao existe em nenhuma fonte completa"   -> previa e o teto
//   (b) "existe, mas eu nao tenho direito de obte-la"       -> previa e derrota
//
// O codigo 1002 e a flag `hq` dao a resposta. Sao um sinal POSITIVO e
// ESPECIFICO: nao e ausencia de dado, e o servidor dizendo o motivo.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o 1002 e reconhecido como sinal proprio, nao como erro generico;
// 2. o reconhecimento NAO muda o desfecho do ADR-003: previa continua previa
//    e continua recusada por quem exige completa — o que muda e o MOTIVO
//    registrado, que antes era "nao achei";
// 3. o motivo aparece no log, para a proxima decisao ter dado;
// 4. nada disso inventa contorno: o app registra a negativa do servidor, nao
//    tenta forcar a saida.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const fonte = await readFile(new URL('../server.mjs', import.meta.url), 'utf8');

test('o codigo 1002 do Deezer e reconhecido como motivo proprio', () => {
  // Sem isto, a negativa de licenca vira "nao encontrei" — e as duas coisas
  // levam a decisoes opostas sobre o que fazer com a faixa.
  assert.match(fonte, /1002/,
    'server.mjs tem de reconhecer o codigo 1002 do licenciamento Deezer');

  assert.match(fonte, /direito|licen/i,
    'o reconhecimento tem de nomear o que o codigo significa');
});

test('a flag hq da sessao e lida, nao suposta', () => {
  // A sessao declara hq/web_hq/mobile_hq. Supor o direito em vez de ler e o
  // mesmo defeito de antes: concluir sobre dado que nao foi observado.
  assert.match(fonte, /hasHqAudioRight|OPTIONS\.hq|hq\b/,
    'server.mjs tem de considerar a flag de qualidade da sessao Deezer');
});

test('o motivo do rebaixamento e registrado para poder ser medido', () => {
  // O log e o que transforma uma decisao futura em decisao informada.
  const pos = fonte.search(/1002/);
  assert.ok(pos > 0, 'o tratamento do 1002 tem de existir');

  const bloco = fonte.slice(Math.max(0, pos - 2500), pos + 2500);
  assert.match(bloco, /console\.(warn|info|log)\(/,
    'o reconhecimento do 1002 tem de aparecer no log');
});

test('a previa NAO vira completa por causa do 1002', () => {
  // Guarda contra a leitura errada: reconhecer o motivo nao autoriza promover
  // a previa. O ADR-003 continua valendo igual.
  const pos = fonte.search(/1002/);
  const bloco = fonte.slice(Math.max(0, pos - 2500), pos + 2500);
  assert.doesNotMatch(bloco, /playbackScope\s*[:=]\s*["']full["']/,
    'o reconhecimento do 1002 nao pode marcar escopo full');
});
