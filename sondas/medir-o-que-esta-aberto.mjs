#!/usr/bin/env node
// language: JavaScript
//
// A ULTIMA VALIDADE DE CADA NOTA DO COFRE
// ---------------------------------------------------------------------------
// Os relatorios de leitura do cofre marcaram como ABERTOS varios defeitos que
// ja estavam corrigidos no codigo:
//
//   - "equalizador nao ligado ao app.js"   -> esta ligado (app.js L22-23, UI, sw.js)
//   - "isTruncated() ignora partial"       -> playback-contract.mjs:41 cobre partial
//   - "206 sem Range quebra o download"    -> ja usa `parcial = Boolean(match)`
//
// Os tres vinham de NOTAS ANTIGAS. O codigo avancou; as notas nao ganharam
// carimbo de validade.
//
// Este script mede o CODIGO, nao a nota. E o resultado e a lista do que ainda
// esta realmente aberto.

import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// `URL.pathname` no Windows devolve `/C:/Users/...` — com barra na frente.
// `existsSync` recusa esse caminho, TODA leitura devolve null, e o relatorio
// sai com 10 FALSOS NEGATIVOS dizendo que o codigo nao tem o que ele tem.
//
// `fileURLToPath` faz a conversao certa. O defeito custou uma rodada: eu tinha
// VISTO o import do equalizador no app.js e o instrumento dizia que nao existia.
// E o erro nº 20 do cofre — o instrumento, nao o alvo.
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function ler(rel) {
  const p = path.join(APP, rel);
  if (!existsSync(p)) return null;
  return readFile(p, 'utf8');
}

// Sem isto, uma falha de caminho vira "o codigo nao tem" em vez de "nao li".
// Um instrumento que falha em silencio e indistinguivel de um resultado bom.
const LIDOS = [];
async function lerObrigatorio(rel) {
  const txt = await ler(rel);
  LIDOS.push({ rel, ok: txt !== null, bytes: txt?.length ?? 0 });
  return txt;
}

const resultados = [];
function checa(nome, cond, detalhe) {
  resultados.push({ nome, ok: cond, detalhe });
}

// --------------------------------------------------------------------------
// 1. Equalizador ligado
// --------------------------------------------------------------------------
const app = await lerObrigatorio('src/app.js');
const sw = await lerObrigatorio('sw.js');
const html = await lerObrigatorio('index.html');

checa('equalizador importado no app.js',
  /from "\.\/equalizador\.mjs/.test(app ?? ''),
  'app.js importa equalizador.mjs');

checa('equalizador tem painel na UI',
  /id="eq-panel"/.test(html ?? ''),
  'index.html tem #eq-panel');

checa('equalizador tem sliders por banda',
  /eqBandas\.replaceChildren/.test(app ?? ''),
  'app.js popula #eq-bandas');

checa('equalizador esta no SHELL do service worker',
  /equalizador\.mjs/.test(sw ?? ''),
  'sw.js precacheia o modulo');

// --------------------------------------------------------------------------
// 2. Contrato de playback cobre partial
// --------------------------------------------------------------------------
const contrato = await lerObrigatorio('src/playback-contract.mjs');

checa('isPartialPlayback cobre scope partial',
  /scope\s*===\s*["']partial["']/.test(contrato ?? ''),
  'playback-contract.mjs testa "partial"');

checa('isPartialPlayback cobre truncatedAt > 0',
  /truncatedAt\s*>\s*0/.test(contrato ?? ''),
  'playback-contract.mjs testa truncatedAt');

checa('o app usa isPartialPlayback no isTruncated',
  /isTruncated[\s\S]{0,120}isPartialPlayback/.test(app ?? ''),
  'app.js liga isTruncated ao contrato');

// --------------------------------------------------------------------------
// 3. O 206 usa o Range do pedido, nao o tamanho
// --------------------------------------------------------------------------
const server = await lerObrigatorio('server.mjs');

checa('o 206 decide pelo Range do pedido',
  /parcial\s*=\s*Boolean\(match\)/.test(server ?? ''),
  'server.mjs: parcial = Boolean(match)');

checa('o 206 nao decide pelo tamanho',
  // A verificacao anterior procurava a STRING antiga e encontrava o comentario
  // que EXPLICA a correcao — falso positivo do instrumento, nao do codigo.
  // Aqui se procura a CONSTRUCAO, que e o que importa.
  !/writeHead\([^;]{0,200}status:\s*[a-zA-Z_$][\w$]*\s*>\s*0\s*\?\s*206/.test(server ?? ''),
  'nao ha mais decisao de 206 pelo tamanho do arquivo');

// --------------------------------------------------------------------------
// 4. O tratamento do 1002 do Deezer (feito hoje)
// --------------------------------------------------------------------------
checa('o codigo 1002 do Deezer e reconhecido',
  /DEEZER_SEM_DIRETO\s*=\s*1002/.test(server ?? ''),
  'server.mjs nomeia o codigo');

checa('a negativa do Deezer e registrada',
  /registrarSemDireitoDeezer/.test(server ?? ''),
  'server.mjs registra o motivo');

// --------------------------------------------------------------------------
// 5. O que AINDA esta aberto (para medir, nao para supor)
// --------------------------------------------------------------------------
const abertos = [];

// (a) ordenar a fila por criterio — o `sort` do Jockie
// Medir CAPACIDADE, nao o nome que eu escolhi para a funcao. Procurar por
// `ordenarPor` era um instrumento fragil: ele reprovava o modulo por eu ter
// chamado a funcao de `ordenarFila`.
const fila = await lerObrigatorio('src/fila-reordenavel.mjs');
const temOrdenar = /export function ordenarFila/.test(fila ?? '');
if (!temOrdenar) {
  abertos.push({
    item: 'ordenar a fila por criterio (titulo/autor/duracao)',
    onde: 'src/fila-reordenavel.mjs',
    origem: 'Jockie: `sort <tipo>` e `order` com `added first`/`added last`',
    nota: 'o Roquetify ja REORDENA (arrastar/teclado); nao ORDENA por criterio'
  });
}

// (b) swap entre duas faixas
const temSwap = /export function trocarNaFila/.test(fila ?? '');
if (!temSwap) {
  abertos.push({
    item: 'trocar duas faixas de posicao',
    onde: 'src/fila-reordenavel.mjs',
    origem: 'Jockie: `swap <track 1> <track 2>`',
    nota: 'mover existe; trocar duas de uma vez nao'
  });
}

// (c) mover com escopo (afetar so o que ainda vai tocar)
const temEscopo = /export function aplicarComEscopo/.test(fila ?? '') &&
  /ESCOPO_FILA/.test(fila ?? '');
if (!temEscopo) {
  abertos.push({
    item: 'escopo da mudanca (fila inteira vs so o que vai tocar)',
    onde: 'src/fila-reordenavel.mjs',
    origem: 'Jockie: `<start over>` e `--upcoming` em quase todo comando de fila',
    nota: 'hoje reordenar afeta tudo'
  });
}

// (d) ordem de entrada
const temOrdemEntrada = /export function restaurarOrdemDeEntrada/.test(fila ?? '');
if (!temOrdemEntrada) {
  abertos.push({
    item: 'voltar a ordem de entrada (added first / added last)',
    onde: 'src/fila-reordenavel.mjs',
    origem: 'Jockie: `order` com `added first` e `added last`',
    nota: 'nao existe'
  });
}

// (d) importar colecao de ARQUIVO como entidade propria
const imp = await lerObrigatorio('src/playlist-import.mjs');
const imp2 = await lerObrigatorio('src/playlists.mjs');
const temColecao = /export function playlistDeImport/.test(imp2 ?? '');
if (!temColecao) {
  abertos.push({
    item: 'colecao local (importar de arquivo e guardar como entidade)',
    onde: 'src/playlist-import.mjs',
    origem: 'Jockie: `collection import <url|anexo>` guarda como dado proprio',
    nota: 'o import ja le arquivo; o que falta e guardar como COLECAO fundivel'
  });
}

// (e) fundir duas colecoes
const temMerge = /export function fundirPlaylists/.test(imp2 ?? '');
if (!temMerge) {
  abertos.push({
    item: 'fundir duas colecoes',
    onde: 'src/playlist-import.mjs',
    origem: 'Jockie: `collectionmerge` — apaga a primeira e concatena na segunda',
    nota: 'nao existe'
  });
}

// --------------------------------------------------------------------------
console.log('--- ARQUIVOS LIDOS (prova de que o instrumento enxergou) ---');
for (const l of LIDOS) {
  const estado = l.ok ? ' ok  ' : 'NAO LIDO';
  const bytes = l.ok ? `${l.bytes} bytes` : 'arquivo ausente ou caminho errado';
  console.log(`  [${estado}] ${l.rel.padEnd(32)} ${bytes}`);
}
console.log();
console.log('='.repeat(76));
console.log('O QUE ESTA REALMENTE ABERTO — medido no CODIGO, nao na nota');
console.log('='.repeat(76));
console.log();

let ok = 0;
for (const r of resultados) {
  if (r.ok) ok += 1;
  console.log(`  [${r.ok ? ' ok ' : 'FALHA'}] ${r.nome}`);
  console.log(`         ${r.detalhe}`);
}

console.log();
console.log(`  ${ok}/${resultados.length} verificacoes passam`);
console.log();

console.log('='.repeat(76));
console.log(`AINDA ABERTO: ${abertos.length} item(ns)`);
console.log('='.repeat(76));
for (const a of abertos) {
  console.log();
  console.log(`  ▸ ${a.item}`);
  console.log(`    onde   : ${a.onde}`);
  console.log(`    origem : ${a.origem}`);
  console.log(`    nota   : ${a.nota}`);
}
console.log();
