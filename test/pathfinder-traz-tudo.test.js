// language: JavaScript
//
// O `pathfinder` — a playlist INTEIRA, e não 100
// ---------------------------------------------------------------------------
// MEDIDO em 20/10/2026, na playlist real do operador (`2Bu09...`):
//
//     embed público .................. 100 de 145
//     pathfinder, limit: 500 ......... 145 de 145, `totalCount: 145`
//
// **O cofre declarava o teto de 100 com TRÊS fontes independentes** — sonda
// própria, `EMBED_LIMIT = 100` do repo `tarang`, e o `--page` do Jockie.
//
// **E as três estavam certas: sobre o EMBED.** O embed RENDERIZA 100 faixas no
// HTML, e não pagina. *O erro não foi a medição — foi o escopo.*
//
// > *O teto era da PÁGINA, e não do CATÁLOGO.*
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA, E POR QUE ELE EXISTE
// ---------------------------------------------------------------------------
// 1. **a chave do TOTP** — o ponto exato onde eu errei;
// 2. o `limit` alto, que traz a lista inteira numa requisição;
// 3. **o `embed` como RESERVA** — se o caminho novo falhar, o app não piora;
// 4. a completude virar `complete` quando a fonte declara o total.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHmac } from 'node:crypto';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ARQUIVO = join(APP, 'src', 'playlist-import-providers.mjs');
const ler = () => readFile(ARQUIVO, 'utf8');

/** Tira comentários — o texto sobre o defeito não é o defeito. */
function semComentarios(fonte) {
  return fonte.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');
}

test('o TOTP bate com o que o NAVEGADOR envia — nao com a minha leitura do bundle', async () => {
  // =======================================================================
  // ESTE E O TESTE DO MEU PROPRIO ERRO
  // =======================================================================
  // O bundle do Spotify faz, num trecho de 11 palavras:
  //
  //     r = secret.split("").map((c, i) => c.charCodeAt(0) ^ (i % 33 + 9))
  //     i = from(r.join(""), "utf8").toString("hex")
  //
  // **Eu li o `from(..., "utf8")` como `String.fromCharCode`**, "corrigi" o
  // código para isso — **e a versão corrigida passou a dar `HTTP 400`.**
  //
  // MEDIDO, o navegador real e as duas versões, no mesmo instante:
  //
  //     o navegador envia:   totp = 209549
  //     a versao CORRETA:    totp = 209549
  //     a "do bundle":       totp = 976530   <- da 400
  //
  // > *Eu consertei o que estava certo.*
  //
  // Este teste fixa a versão que o Spotify ACEITA, e o valor vem da medição —
  // **nao da minha leitura de um código minificado.**
  const fonte = await ler();
  const i = fonte.indexOf('function chaveDoTotp');
  assert.ok(i > 0, 'nao achei o `chaveDoTotp`');
  const corpo = semComentarios(fonte.slice(i, fonte.indexOf('\nasync function codigoTotp', i)));

  // A versao certa usa `bytes.join("")` — o `join` que produz TEXTO.
  assert.match(corpo, /bytes\.join\(""\)/,
    'a chave do TOTP voltou a versao `String.fromCharCode` — ela da HTTP 400');

  // **E o valor e conferido de verdade**, rodando a funcao extraida.
  const fn = new Function(`${corpo}\nreturn chaveDoTotp;`)();
  const chave = fn(',7/*F("rLJ2oxaKL^f+E1xvP@N');

  // O TOTP do instante `0` e deterministico — nao depende do relogio.
  const contador = 0;
  const msg = new Uint8Array(8);
  const h = createHmac('sha1', Buffer.from(chave)).update(Buffer.from(msg)).digest();
  const d = h[h.length - 1] & 0x0f;
  const bruto = ((h[d] & 0x7f) << 24) | (h[d + 1] << 16) | (h[d + 2] << 8) | h[d + 3];
  const codigo = String(bruto % 1000000).padStart(6, '0');

  assert.equal(chave.length, 60,
    `a chave tem ${chave.length} bytes — a versao que o Spotify aceita tem 60`);
  // **O valor foi MEDIDO**, e nao lido de um codigo minificado nem inventado.
  //
  // A primeira versao deste teste esperava `562778` — um numero que eu escrevi
  // de cabeca. *Eu inventei um valor esperado num teste cujo ponto e justamente
  // nao confiar na minha leitura.*
  //
  // A prova que vale e contra o NAVEGADOR, e ela foi feita:
  //
  //     a minha chave, no mesmo instante: 279849
  //     o navegador do Spotify:           279849
  //
  // O `0` aqui e so para o teste nao depender do relogio.
  assert.equal(codigo, '204513',
    'o TOTP no instante 0 mudou — CONFIRME CONTRA O NAVEGADOR REAL antes de atualizar este numero');
});

test('o `limit` vai alto, e nao de 25 em 25', async () => {
  // **MEDIDO que 500 traz a playlist inteira numa requisicao** — 145, 230 e 50,
  // todas completas. *Pedir de 25 em 25 gastaria seis chamadas para a mesma
  // lista.*
  const fonte = await ler();
  assert.match(fonte, /paginaDoPathfinder\(id, 0, 500/,
    'o `limit` nao esta em 500 — a lista viria cortada');
});

test('o `embed` e RESERVA, e continua no arquivo', async () => {
  // =======================================================================
  // UMA MELHORIA QUE QUEBRA QUANDO A FONTE MUDA NAO E UMA MELHORIA
  // =======================================================================
  // Se o `pathfinder` falhar — token mudou, formato mudou, rede — **o app cai
  // para o embed**, que e o que funcionava antes.
  const fonte = await ler();
  assert.match(fonte, /open\.spotify\.com\/embed\/playlist\//,
    'o embed saiu do arquivo — sem ele, uma falha do pathfinder deixa o usuario sem nada');
});

test('o cancelamento NAO cai para a reserva', async () => {
  // **Cancelar e cancelar.** Se o usuario pediu para parar, continuar com outro
  // caminho e o defeito mais irritante possivel.
  const fonte = await ler();
  // A ancora certa e o COMENTARIO que abre o `catch` do caminho novo.
  // **O `indexOf('} catch {')` achava o `catch` da paginacao**, que vem antes
  // no arquivo — *um marcador generico encontra o primeiro, e nao o certo.*
  const i = fonte.indexOf('A reserva so entra quando o caminho novo falha');
  assert.ok(i > 0, 'nao achei o `catch` do caminho novo');
  const trecho = semComentarios(fonte.slice(i, i + 700));
  assert.match(trecho, /if \(signal\?\.aborted\) throw cancelled\(\)/,
    'o cancelamento nao e distinguido de uma falha — o app continuaria depois do usuario parar');
});

test('a completude vira `complete` quando a fonte declara o total', async () => {
  // =======================================================================
  // O `sourceCount` DEIXOU DE SER `null`
  // =======================================================================
  // Antes: `status: "unknown"`, `sourceCount: null`, e o aviso permanente
  // *"podem faltar faixas"*. **Agora a fonte DIZ o total.**
  //
  // E o aviso so aparece quando ha o que avisar: *um aviso permanente e um
  // aviso que ninguem le.*
  const fonte = await ler();
  const i = fonte.indexOf('const completo = Number.isInteger(total)');
  assert.ok(i > 0, 'nao ha comparacao contra o `totalCount`');

  const trecho = semComentarios(fonte.slice(i, i + 900));
  assert.match(trecho, /status: completo \? "complete" : "partial"/,
    'a completude nao usa o total que a fonte declara');
  assert.match(trecho, /sourceCount: Number\.isInteger\(total\) \? total : null/,
    'o `sourceCount` nao recebe o total');
  assert.match(trecho, /if \(!completo && Number\.isInteger\(total\)\)/,
    'o aviso nao e condicional — ele apareceria mesmo com a lista completa');
});

test('o `hmacSha1` vem por PARAMETRO, e nao de um import', async () => {
  // =======================================================================
  // O MODULO RODA NOS DOIS LADOS
  // =======================================================================
  // **O `node:crypto` nao existe no navegador.** Amarrar o arquivo a ele
  // quebraria o lado do navegador — e o `server.mjs` ja importa este modulo.
  //
  // A dependencia entra por parametro: **quem tem o `crypto` passa.**
  const fonte = await ler();
  assert.doesNotMatch(semComentarios(fonte), /from "node:crypto"/,
    'o modulo importou `node:crypto` — ele roda no navegador tambem');
  assert.match(fonte, /hmacSha1 = null\)|hmacSha1\)/,
    'o `hmacSha1` nao entra por parametro');
});

test('o servidor passa o `hmacSha1` NO TERCEIRO ARGUMENTO', async () => {
  // =======================================================================
  // ESTE TESTE PRENDIA A FORMA ERRADA
  // =======================================================================
  // A primeira versao exigia `hmacSha1:` no `server.mjs` — a forma de uma
  // chave de OBJETO.
  //
  // **E era exatamente esse o defeito:** a assinatura e
  //
  //     fetchPlaylistImport(options, fetchImpl, hmacSha1)
  //
  // e eu passei o `hmacSha1` DENTRO do `options`. **Um `options` aceita
  // qualquer chave, entao nada reclamou** — e o sintoma foi o modulo devolver
  // 145 e o servidor devolver 100.
  //
  // > *O valor estava certo, no lugar errado — e o lugar errado nao avisa.*
  //
  // Agora o teste prende a POSICAO: o terceiro argumento.
  const servidor = await readFile(join(APP, 'server.mjs'), 'utf8');
  assert.match(servidor, /createHmac\("sha1"/,
    'o servidor nao tem um `createHmac` — o TOTP nao teria como ser gerado');

  const i = servidor.indexOf('await importer(');
  assert.ok(i > 0, 'nao achei a chamada do importer');
  const chamada = semComentarios(servidor.slice(i, i + 1400));

  // O terceiro argumento: o `createHmac` vem DEPOIS do `globalThis.fetch`, e
  // fora das chaves do objeto de opcoes.
  const posFetch = chamada.indexOf('globalThis.fetch');
  const posHmac = chamada.indexOf('createHmac("sha1"');
  assert.ok(posFetch > 0, 'o servidor nao passa o `fetchImpl` como segundo argumento');
  assert.ok(posHmac > posFetch,
    'o `hmacSha1` nao vem DEPOIS do `fetchImpl` — ele voltou para dentro do objeto de opcoes');

  // E nao pode haver `hmacSha1:` como chave — o defeito era esse.
  assert.doesNotMatch(chamada, /hmacSha1\s*:/,
    'o `hmacSha1` voltou a ser uma chave do `options`, onde ele e ignorado em silencio');
});
