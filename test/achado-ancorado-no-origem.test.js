// language: JavaScript
//
// O ACHADO DE HOJE TEM DE ESTAR ANCORADO NO DOCUMENTO DE ORIGEM
// ---------------------------------------------------------------------------
// Hoje eu produzi tres achados sobre material que JA tinha documento no cofre:
//
//   1. a SBOX do AES esta em claro (`00554c16`) — elimina uma hipotese
//   2. os DEX do YouTube Music foram extraidos e os clientes comparados
//   3. a busca do IV testou TRES variantes, e nao "todas as ordens de bytes"
//
// **E os tres estavam apenas nos documentos NOVOS.** O documento de origem
// continuava dizendo o que dizia antes.
//
// ---------------------------------------------------------------------------
// POR QUE ISSO IMPORTA MAIS QUE PARECER
// ---------------------------------------------------------------------------
// O cofre tem 262 documentos, e ninguem le todos duas vezes. **Quem for ler o
// `Spotify Android offline` daqui a uma semana vai ler a versao que diz
// "todas as ordens de bytes"** — e vai concluir que a questao esta mais fechada
// do que esta.
//
// **Um achado que so existe no documento novo e um achado que o leitor do
// documento velho nao encontra.**
//
// > *Corrigir o documento de origem e o que faz o achado chegar a quem procura.*
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o documento do Spotify registra a SBOX em claro;
// 2. registra que a busca do IV testou TRES variantes (e nao "todas");
// 3. o documento da rodada 1e registra os DEX extraidos e a comparacao;
// 4. os documentos novos existem e sao linkados.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const COFRE = resolve(APP, '..', 'ROQUEFITY');
const ENG = join(COFRE, '02 - Engenharia');

/** Le um documento do cofre pelo fragmento do nome. */
async function docDoCofre(fragmento) {
  const nomes = await readdir(ENG);
  const achado = nomes.find((n) => n.includes(fragmento));
  assert.ok(achado, `documento com "${fragmento}" nao existe no cofre`);
  return readFile(join(ENG, achado), 'utf8');
}

test('o documento do Spotify registra a SBOX em claro', async () => {
  // O achado de hoje. Sem registro aqui, quem ler o documento de origem
  // conclui que a hipotese "o binario transforma as constantes" continua viva.
  const doc = await docDoCofre('Spotify Android offline');
  assert.match(doc, /00554c16|SBOX/i,
    'o documento do Spotify nao registra a SBOX em claro — o achado ficou so no documento novo');
});

test('o documento do Spotify diz TRES variantes — e cita o erro que corrigiu', async () => {
  // =======================================================================
  // PROIBIR A FRASE NAO SERVE — o documento DEVE cita-la
  // =======================================================================
  // A primeira versao deste teste fazia `assert.ok(!/todas as ordens/)`.
  // **E falhou — corretamente**, porque o documento **cita a frase** ao dizer
  // que a corrigiu:
  //
  //     "(Corrigido em 20/10/2026: a versao anterior dizia que fora buscado em
  //      *todas as ordens de bytes*, e o script OrbitIV.java testou tres.)"
  //
  // **Um documento que registra o proprio erro e melhor que um que o esconde.**
  // Proibir a frase puniria a documentacao honesta.
  //
  // A propriedade certa: a AFIRMACAO atual diz tres variantes, E a frase
  // antiga aparece **como citacao de correcao**.
  const doc = await docDoCofre('Spotify Android offline');

  assert.match(doc, /TRES variantes|três variantes/i,
    'o documento de origem nao corrigiu a descricao do metodo de busca');

  // A afirmacao antiga nao pode continuar como afirmacao: ela tem de estar
  // marcada como corrigida.
  const posCorrecao = doc.search(/Corrigido em 20\/10\/2026/i);
  assert.ok(posCorrecao > 0,
    'o documento cita a frase antiga sem dizer que ela foi corrigida');

  const posAntiga = doc.search(/todas as ordens de bytes/i);
  if (posAntiga > 0) {
    assert.ok(Math.abs(posAntiga - posCorrecao) < 300,
      'a frase antiga aparece LONGE da correcao — pode estar solta no documento como afirmacao');
  }
});

test('a rodada 1e registra os DEX extraidos e a comparacao', async () => {
  // A pendencia de 16/10 tinha o passo trivial por fazer. Agora esta feito,
  // e o documento que prometeu tem de dizer o que aconteceu.
  const doc = await docDoCofre('Implementacao rodada 1e');
  assert.match(doc, /20\/10\/2026/,
    'a rodada 1e nao registra a atualizacao de hoje');
  assert.match(doc, /ANDROID_VR/,
    'a rodada 1e nao registra a comparacao de clientes InnerTube');
});

test('os tres documentos novos existem', async () => {
  // O achado precisa de um lugar proprio — e de um nome que se encontre.
  const nomes = await readdir(ENG);
  for (const fragmento of [
    'A SBOX do AES esta em claro',
    'A busca do IV rodou',
    'A pendencia do YouTube Music',
    'O que o cofre JA respondeu',
  ]) {
    assert.ok(nomes.some((n) => n.includes(fragmento)),
      `falta o documento "${fragmento}"`);
  }
});

test('e o mapa da documentacao linka os quatro', async () => {
  // Um documento que ninguem linka e um documento que ninguem acha.
  const mapa = await readFile(join(COFRE, '00 - Inicio', 'Mapa da documentacao.md'), 'utf8');
  for (const fragmento of [
    'A SBOX do AES esta em claro',
    'A busca do IV rodou',
    'A pendencia do YouTube Music',
    'O que o cofre JA respondeu',
  ]) {
    assert.ok(mapa.includes(fragmento),
      `o mapa nao linka "${fragmento}" — o documento existe e nao se acha`);
  }
});

test('todo documento que PEDIA o P0 sem chaves registra que ele foi resolvido', async () => {
  // =======================================================================
  // A VARREDURA QUE FALTAVA
  // =======================================================================
  // O P0 "sem chaves obrigatorias" aparece em SEIS documentos de 18 e 19/10 —
  // entregas, pesquisa e planos. **Nenhum registrava que ele foi resolvido.**
  //
  // **Um leitor que abrir qualquer um deles conclui que o P0 continua aberto.**
  // E um P0 aberto por engano muda a prioridade de quem le.
  const { readdir } = await import('node:fs/promises');
  const COFRE = resolve(APP, '..', 'ROQUEFITY');
  const ENG = join(COFRE, '02 - Engenharia');

  const nomes = await readdir(ENG);
  const pedem = [];

  for (const nome of nomes) {
    if (!nome.endsWith('.md')) continue;
    // So os documentos de origem: de 18 e 19/10.
    if (!/2026-10-(18|19)/.test(nome)) continue;
    const texto = await readFile(join(ENG, nome), 'utf8');
    if (/sem chaves obrigat/i.test(texto)) pedem.push({ nome, texto });
  }

  assert.ok(pedem.length >= 4,
    `esperado ao menos 4 documentos de 18-19/10 falando do P0, achou ${pedem.length}`);

  const semAncora = pedem
    .filter(({ texto }) => !/P0 "sem chaves obrigatorias" foi RESOLVIDO/.test(texto))
    .map(({ nome }) => nome);

  assert.deepEqual(semAncora, [],
    `documento(s) que pedem o P0 e nao registram a resolucao:\n      ${semAncora.join('\n      ')}`);
});
test('os documentos VIVOS nao afirmam que o Electron usa port:0', async () => {
  // =======================================================================
  // DOCUMENTOS VIVOS: SEM DATA NO NOME, E SEMPRE ATUAIS
  // =======================================================================
  // `Como ligar o Roquetify`, `Arquitetura atual`, `Ambiente de
  // desenvolvimento` e `Mapa tecnico do projeto` **nao tem data no nome** —
  // ou seja, sao lidos como estado corrente.
  //
  // MEDIDO: os quatro diziam *"**ainda** port:0"*. **A palavra "ainda" e a
  // prova de que eles afirmam o presente, e nao descrevem historia.**
  //
  // E a origem estavel foi corrigida em 20/10/2026: porta fixa **41730** com
  // `requestSingleInstanceLock`.
  const { readdir } = await import('node:fs/promises');
  const COFRE = resolve(APP, '..', 'ROQUEFITY');
  const VIVOS = [
    'Como ligar o Roquetify.md',
    'Arquitetura atual.md',
    'Ambiente de desenvolvimento.md',
    'Mapa tecnico do projeto.md',
  ];

  const encontrados = [];
  for await (const pasta of [COFRE, join(COFRE, '00 - Inicio'), join(COFRE, '02 - Engenharia')]) {
    const nomes = await readdir(pasta).catch(() => []);
    for (const nome of nomes) {
      if (!VIVOS.includes(nome)) continue;
      const texto = await readFile(join(pasta, nome), 'utf8');
      encontrados.push({ nome, texto });
    }
  }

  assert.ok(encontrados.length >= 3,
    `esperado ao menos 3 dos 4 documentos vivos, achou ${encontrados.length}`);

  // Nenhum pode afirmar "ainda port:0" — a palavra "ainda" afirma o presente.
  const afirmam = encontrados
    .filter(({ texto }) => /ainda[^.\n]{0,40}port:?\s?0/i.test(texto))
    .map(({ nome }) => nome);

  assert.deepEqual(afirmam, [],
    `documento(s) vivos que afirmam "ainda port:0":\n      ${afirmam.join('\n      ')}`);

  // E os que citam a porta tem de citar a fixa.
  for (const { nome, texto } of encontrados) {
    if (/port:?\s?0/i.test(texto)) {
      assert.match(texto, /41730/,
        `${nome} cita \`port:0\` sem dizer que a porta passou a ser fixa (41730)`);
    }
  }
});
test('o guia de operacao abre com o estado CORRENTE, e nao com historico', async () => {
  // =======================================================================
  // O DOCUMENTO MAIS LIDO PELO OPERADOR
  // =======================================================================
  // `Como ligar o Roquetify` tem **20 secoes acumuladas** e terminava em
  // *"Atualizacao de operacao — 19/10/2026, v72"*.
  //
  // **Quem abre hoje comeca pela v70.** E o numero que ele le primeiro —
  // *623 testes* — esta errado por 756 testes.
  //
  // A correcao nao foi reescrever 20 secoes: foi por a secao corrente **no
  // topo**, onde ela e lida primeiro.
  const COFRE = resolve(APP, '..', 'ROQUEFITY');
  const guia = await readFile(
    join(COFRE, '00 - Inicio', 'Como ligar o Roquetify.md'), 'utf8');

  // A secao corrente existe e esta ANTES da primeira secao historica.
  const posCorrente = guia.indexOf('ESTADO CORRENTE');
  const posHistorica = guia.indexOf('## Entrega corrente — v70');
  assert.ok(posCorrente > 0, 'o guia nao tem a secao de estado corrente');
  assert.ok(posHistorica > 0, 'o guia mudou de estrutura — atualize este teste');
  assert.ok(posCorrente < posHistorica,
    'o estado corrente esta DEPOIS do historico — o leitor ve a v70 primeiro');

  // E ele diz o numero certo de testes.
  assert.match(guia, /1\.379|1379/,
    'o estado corrente nao diz o numero atual de testes');

  // E avisa sobre o artefato.
  assert.match(guia, /NÃO distribuir|NAO distribuir/i,
    'o guia nao avisa que o artefato e um rascunho');
});
test('nenhum documento vivo AFIRMA numero de testes desatualizado', async () => {
  // =======================================================================
  // A DISTINCAO: AFIRMAR vs CITAR COM ATRIBUICAO
  // =======================================================================
  // MEDIDO nos 98 documentos vivos: varios citam numeros antigos de testes.
  // **Mas nem todos estao errados:**
  //
  //   `Roadmap`      -> "[[Entrega - ... 2026-10-18]]: 498 testes"   ATRIBUIDO
  //   `ADR-004`      -> "Por que os 703 testes nao pegaram"          EPISODIO
  //   `Mapa tecnico` -> "Fotografia de 18/10/2026"                   DATADO
  //   `Ambiente`     -> "**Estado corrente: 596/596 testes**"        AFIRMACAO
  //   `Arquitetura`  -> "**498 testes Node aprovados**"              AFIRMACAO
  //
  // **Os dois ultimos afirmam o presente sem data — e estao errados.**
  //
  // O que este teste procura e a AFIRMACAO: um numero de testes perto de
  // "estado corrente" ou sem qualquer atribuicao por perto.
  const { readdir } = await import('node:fs/promises');
  const COFRE = resolve(APP, '..', 'ROQUEFITY');
  const ATUAL = 1380;

  const pastas = [join(COFRE, '02 - Engenharia'), join(COFRE, '01 - Produto')];
  const problemas = [];

  for (const pasta of pastas) {
    const nomes = await readdir(pasta).catch(() => []);
    for (const nome of nomes) {
      if (!nome.endsWith('.md')) continue;
      if (/20\d{2}-\d{2}-\d{2}/.test(nome)) continue; // so os vivos
      const texto = await readFile(join(pasta, nome), 'utf8');

      // =======================================================================
      // O NUMERO TEM DE VIR SEGUIDO DE "testes"
      // =======================================================================
      // A primeira versao usava `(\d{3,4})` — e **capturou o ANO** de
      // *"Estado corrente (20/10/2026: 1.380 testes)"*, acusando um documento
      // que esta certo.
      //
      // *Um padrao que aceita qualquer numero acha qualquer numero.*
      //
      // O que identifica um numero de testes e a palavra que vem depois dele.
      for (const m of texto.matchAll(/Estado corrente[^.\n]{0,80}?(\d[\d.]{2,5})\s*testes/gi)) {
        const n = Number(m[1].replace(/\./g, ''));
        if (n !== ATUAL && n > 100) {
          problemas.push(`${nome}: "Estado corrente ... ${n} testes"`);
        }
      }
    }
  }

  assert.deepEqual(problemas, [],
    `documento(s) vivo(s) afirmando estado corrente desatualizado:\n      ${problemas.join('\n      ')}`);
});

test('os numeros antigos SOBREVIVEM onde sao citados com atribuicao', async () => {
  // A reciproca: o teste acima nao pode virar uma cacada a todo numero antigo.
  // `Roadmap`, `ADR-004` e `Mapa tecnico` citam numeros velhos **e estao
  // certos** — cada um atribui a um momento.
  const COFRE = resolve(APP, '..', 'ROQUEFITY');

  const roadmap = await readFile(join(COFRE, '03 - Gestao', 'Roadmap.md'), 'utf8');
  assert.match(roadmap, /Entrega[^\n]*\d{3,4} testes/,
    'o Roadmap deixou de atribuir os numeros as entregas — se virou afirmacao, corrija');

  const adr = await readFile(
    join(COFRE, '04 - Decisoes', 'ADR-004 - Download em arquivo real vs cache.md'), 'utf8');
  assert.match(adr, /703 testes/,
    'o ADR-004 deixou de citar os 703 — eles descrevem um episodio, e devem ficar');
});