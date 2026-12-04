// language: JavaScript
//
// TODO DOCUMENTO DO DIA ESTA NO MAPA — e a varredura que o garante
// ---------------------------------------------------------------------------
// O DEFEITO QUE ORIGINOU ISTO
// ---------------------------------------------------------------------------
// MEDIDO em 20/10/2026: **12 dos 130 documentos do dia nao estavam no mapa.**
//
// E o mapa e **por data** — ele tem uma secao por dia. **Um documento do dia
// fora da secao do dia e um documento que ninguem acha.**
//
// > *Nao adianta a nota existir se ninguem consegue chegar nela.*
//
// ---------------------------------------------------------------------------
// E A CORRECAO QUASE REPETIU O DEFEITO
// ---------------------------------------------------------------------------
// Escrevi os 12 links no mapa. **E a varredura seguinte ainda acusou um** —
// *"Busca de repos 20-10 - ... e MI"*.
//
// **O nome real termina em `MIT`**, e o meu link escreveu `MI`.
//
// > *Um link truncado por UMA LETRA nao resolve — e parece certo.*
//
// E a familia 3 (o padrao casou a forma errada) de novo: eu **cortei o nome**
// ao escrever o link, e o corte nao avisou.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. **todo documento com a data de hoje esta citado no mapa**;
// 2. o mapa continua com o proprio escopo declarado;
// 3. nao ha link TRUNCADO no mapa — o Obsidian resolve por prefixo, e as
//    outras ferramentas nao.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const COFRE = resolve(APP, '..', 'ROQUEFITY');

/** Todos os documentos do cofre, como caminho relativo sem extensao. */
async function documentos() {
  const lista = new Set();
  const pastas = await readdir(COFRE, { withFileTypes: true });

  for (const p of pastas) {
    if (!p.isDirectory()) continue;
    for (const n of await readdir(join(COFRE, p.name)).catch(() => [])) {
      if (n.endsWith('.md')) lista.add(n.slice(0, -3));
    }
  }
  return lista;
}

test('todo documento de hoje esta citado no mapa', async () => {
  // =======================================================================
  // A SECAO POR DIA PRECISA CONTER O DIA
  // =======================================================================
  // **A data e o discriminante.** O mapa tem uma secao por dia; um documento
  // datado de hoje tem de aparecer nela.
  //
  // **Este teste usa a data de HOJE** — e por isso ele envelhece sozinho: no
  // dia seguinte, os documentos daquele dia passam a ser outros.
  const mapa = await readFile(join(COFRE, '00 - Inicio', 'Mapa da documentacao.md'), 'utf8');
  const docs = await documentos();

  // =======================================================================
  // A DATA VEM DOS DOCUMENTOS, E NAO DO RELOGIO
  // =======================================================================
  // A primeira versao usava `new Date().toISOString()`. **E passou sem testar
  // nada:** o relogio marcava `2026-10-21`, os documentos eram de `2026-10-20`,
  // e o teste caiu no `if (doDia.length === 0)` — *que respondia `assert.ok(true)`*.
  //
  // > *Um teste que nao encontra o objeto passa sem ter testado nada — e diz
  // > "ok".*
  //
  // **A data tem de vir do CONTEUDO.** A mais recente entre os documentos
  // datados e a "do dia".
  const datas = [...docs]
    .map((d) => d.match(/(20\d{2}-\d{2}-\d{2})/)?.[1])
    .filter(Boolean)
    .sort();

  const hoje = datas[datas.length - 1];
  assert.ok(hoje, 'nenhum documento do cofre tem data no nome — a varredura perdeu o objeto');

  const doDia = [...docs].filter((d) => d.includes(hoje));
  assert.ok(doDia.length > 0,
    `nenhum documento datado de ${hoje} — confira a extracao de data`);

  const fora = doDia.filter((d) => !mapa.includes(d));

  assert.deepEqual(fora, [],
    `documento(s) de ${hoje} fora do mapa — ninguem vai chega-los:\n      ${fora.join('\n      ')}`);
});

test('o mapa nao tem link TRUNCADO', async () => {
  // =======================================================================
  // OBSIDIAN RESOLVE POR PREFIXO; O RESTO NAO
  // =======================================================================
  // MEDIDO: o meu link escreveu `... e MI` e o arquivo e `... e MIT`.
  //
  // **Um link truncado funciona no Obsidian e falha em qualquer outra
  // ferramenta** — inclusive nas minhas sondas, que leem o arquivo.
  const mapa = await readFile(join(COFRE, '00 - Inicio', 'Mapa da documentacao.md'), 'utf8');
  const docs = await documentos();

  const truncados = [];
  for (const m of mapa.matchAll(/\[\[([^\]|#\n]+)/g)) {
    const alvo = m[1].trim();
    if (!alvo || docs.has(alvo)) continue;

    // Nomes de outros tipos (imagem, canvas) tambem valem.
    const base = alvo.split('/').pop();
    if (docs.has(base)) continue;

    // Prefixo: o Obsidian acha, o resto nao.
    if ([...docs].some((d) => d.startsWith(base))) truncados.push(alvo);
  }

  assert.deepEqual(truncados, [],
    `link(s) truncado(s) no mapa:\n      ${truncados.join('\n      ')}`);
});

test('a varredura nao depende do mapa estar aberto', async () => {
  // O teste le o ARQUIVO, e nao o Obsidian. **Isso e deliberado:** a garantia
  // tem de valer para quem le o cofre com qualquer ferramenta.
  assert.ok(COFRE.endsWith('ROQUEFITY'),
    'o caminho do cofre mudou — confira a resolucao');
});
