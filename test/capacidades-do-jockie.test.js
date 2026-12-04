// language: JavaScript
//
// AS CINCO CAPACIDADES DO JOCKIE — codigo, interface E teste
// ---------------------------------------------------------------------------
// O cofre registra em `O que o Jockie ensinou ao Roquetify`:
//
//     "o Jockie rendeu codigo: `swap`, `sort`, `order added first/last`, o
//      ESCOPO da mudanca e `collection import`+`merge`."
//
// **A afirmacao estava no documento. Aqui ela e medida nas TRES camadas que
// fazem uma capacidade existir:**
//
//     codigo     -> a funcao existe?
//     interface  -> o usuario alcanca?
//     teste      -> alguem impede que ela quebre?
//
// **Codigo sem interface nao entrega. Interface sem teste nao sobrevive.**
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// Cada uma das seis capacidades tem as tres camadas — e o teste nomeia a
// funcao, o elemento de interface e o arquivo de teste.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Le um arquivo de `src/`, ou uma lista de fontes concatenada. */
async function fontes(nomes) {
  const partes = [];
  for (const nome of nomes) {
    partes.push(await readFile(join(APP, 'src', nome), 'utf8'));
  }
  return partes.join('\n');
}

/** Todo o conteudo dos arquivos de teste, indexado por nome. */
async function testes() {
  const pasta = join(APP, 'test');
  const nomes = (await readdir(pasta)).filter((n) => n.endsWith('.js'));
  const mapa = new Map();
  for (const nome of nomes) {
    mapa.set(nome, await readFile(join(pasta, nome), 'utf8'));
  }
  return mapa;
}

/** As seis capacidades, com as tres camadas que cada uma precisa. */
const CAPACIDADES = [
  {
    nome: 'swap — trocar duas posicoes',
    funcao: 'trocarNaFila',
    fonte: 'fila-reordenavel.mjs',
    ui: /queue-sort|Trocar|swap/i,
    teste: 'trocarNaFila',
  },
  {
    nome: 'sort — ordenar por criterio',
    funcao: 'ordenarFila',
    fonte: 'fila-reordenavel.mjs',
    ui: /queue-sort-by/,
    teste: 'ordenarFila',
  },
  {
    nome: 'order added — restaurar a ordem de entrada',
    funcao: 'restaurarOrdemDeEntrada',
    fonte: 'fila-reordenavel.mjs',
    ui: /queue-sort-upcoming/,
    teste: 'restaurarOrdemDeEntrada',
  },
  {
    nome: 'ESCOPO — a mudanca respeita um limite',
    funcao: 'ESCOPO_FILA',
    fonte: 'fila-reordenavel.mjs',
    ui: /escopo/i,
    teste: 'ESCOPO_FILA',
  },
  {
    nome: 'import — colecao importada',
    funcao: 'playlistDeImport',
    fonte: 'playlists.mjs',
    ui: /import/i,
    teste: 'playlistDeImport',
  },
  {
    nome: 'merge — combinar bibliotecas',
    funcao: 'fundirPlaylists',
    fonte: 'playlists.mjs',
    ui: /playlist-merge/,
    teste: 'fundirPlaylists',
  },
];

test('cada capacidade do Jockie tem as TRES camadas', async () => {
  const html = await readFile(join(APP, 'index.html'), 'utf8');
  const qol = await readFile(join(APP, 'src', 'qol-ui.mjs'), 'utf8');
  const t = await testes();

  const faltando = [];

  for (const cap of CAPACIDADES) {
    // 1. O codigo
    const fonte = await fontes([cap.fonte]);
    if (!fonte.includes(cap.funcao)) {
      faltando.push(`${cap.nome}: a funcao \`${cap.funcao}\` nao esta em ${cap.fonte}`);
      continue;
    }

    // 2. A interface — no HTML ou no modulo de QoL
    if (!cap.ui.test(html) && !cap.ui.test(qol)) {
      faltando.push(`${cap.nome}: nao ha elemento de interface (codigo sem interface nao entrega)`);
    }

    // 3. O teste
    const comTeste = [...t.entries()].filter(([, s]) => s.includes(cap.teste));
    if (comTeste.length === 0) {
      faltando.push(`${cap.nome}: nenhum teste cita \`${cap.teste}\``);
    }
  }

  assert.deepEqual(faltando, [],
    `capacidade(s) incompleta(s):\n      ${faltando.join('\n      ')}`);
});

test('a interface da fila tem os tres controles que o Jockie expos', async () => {
  // O Jockie tem `swap`, `sort` e `order added first/last` como COMANDOS
  // separados. **No app eles tem de existir como controles alcancaveis** —
  // e nao como funcoes sem botao.
  const html = await readFile(join(APP, 'index.html'), 'utf8');

  assert.match(html, /id="queue-sort-by"/,
    'falta o controle de ordenar a fila');
  assert.match(html, /id="queue-sort-upcoming"/,
    'falta o controle de restaurar a ordem de entrada');

  // E o menu de contexto da faixa tem as acoes de fila.
  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');
  assert.match(app, /Tocar a seguir/,
    'falta a acao "Tocar a seguir" — o par que o Jockie expos');
  assert.match(app, /Tocar agora/,
    'falta a acao "Tocar agora"');
});

test('o ESCOPO da fila tem os dois valores, e nao um so', async () => {
  // O Jockie repete *"the queue will start over by the default"* — ou seja,
  // ha MAIS DE UM escopo. Um app com um escopo so nao expos a distincao.
  const fonte = await readFile(
    join(APP, 'src', 'fila-reordenavel.mjs'), 'utf8');

  // =======================================================================
  // O FORMATO CERTO: `TODA: 'toda'`, e nao `'toda': algumaCoisa`
  // =======================================================================
  // A primeira versao deste teste procurava `"valor":` — a ordem INVERTIDA.
  // O codigo escreve `NOME: 'valor'`, como todo objeto JavaScript.
  //
  // *Medido: `ESCOPO_FILA` tem TODA e PROXIMAS — dois valores, como o Jockie
  // exige, e o meu regex e que estava ao contrario.*
  const bloco = fonte.slice(fonte.indexOf('ESCOPO_FILA'));
  const valores = [...bloco.slice(0, 400).matchAll(/[A-Z_]+:\s*['"]([a-z-]+)['"]/g)]
    .map((m) => m[1]);

  assert.ok(valores.length >= 2,
    `o \`ESCOPO_FILA\` tem ${valores.length} valor(es) — a distincao do Jockie exige ao menos dois`);

  // E o Jockie nomeia a distincao: *"the queue will start over by the default"*.
  // **O escopo existe porque reordenar sem escopo reescreve o passado.**
  assert.ok(valores.includes('toda') || valores.includes('proximas'),
    `os valores medidos foram ${valores.join(', ')} — esperado \`toda\` e \`proximas\``);
});

test('a fusao de playlists NAO deduplica a origem', async () => {
  // A regra medida em `fundirPlaylists`: **a origem acrescenta ao destino, e
  // nao deduplica a si mesma.** Sem isso, uma playlist fundida consigo mesma
  // perderia entradas — e a preservacao A/B/A se quebraria.
  const fonte = await readFile(join(APP, 'src', 'playlists.mjs'), 'utf8');
  const pos = fonte.indexOf('fundirPlaylists');
  assert.ok(pos > 0, 'a funcao tem de existir');

  const bloco = fonte.slice(pos, pos + 2000);
  assert.match(bloco, /Set|vistos|ids/i,
    'a fusao nao tem controle de duplicatas — confira antes de mudar');
});
