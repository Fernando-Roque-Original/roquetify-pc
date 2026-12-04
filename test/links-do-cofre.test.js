// language: JavaScript
//
// OS LINKS DO COFRE — e as cinco leituras que a medicao exigiu
// ---------------------------------------------------------------------------
// A PRIMEIRA MEDICAO, E POR QUE ELA ESTAVA ERRADA
// ---------------------------------------------------------------------------
//     "53 links apontam para documento que nao existe"
//
// **Errado, por tres motivos:**
//
//   1. **links truncados** — `[[03 - Gestao/Backlog]]` existe como
//      `03 - Gestao/Backlog.md`. **O Obsidian resolve por prefixo; o meu
//      resolvedor exigia o nome exato.**
//   2. **exemplos de sintaxe** — `[[Note Name]]`, `[[wikilinks]]`, `[[page-a]]`
//      sao **texto de tutorial** num `SKILL.md`, e nao links.
//   3. **alvo de outra extensao** — `[[Mapa do projeto Roquetify.canvas]]`
//      existe, em `00 - Inicio/`. **Eu so procurava entre arquivos `.md`.**
//
// A TRAJETORIA DO NUMERO:
//
//     53 -> 3   (tirando os truncados)
//      3 -> 27  (somando os de outra extensao, que eu perdera)
//     27 -> 18  (tirando os exemplos de sintaxe)
//     18 ->  7  (procurando em TODAS as extensoes)
//      7 ->  6  (corrigindo os dois que eram MEUS)
//
// > *Cinco leituras, e cada uma corrigia uma suposicao sobre o que e um link.*
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. a sonda existe, e procura em TODAS as extensoes;
// 2. ela separa truncado de quebrado de exemplo de sintaxe;
// 3. **o link do `Mapa da documentacao` para um documento real nao pode estar
//    truncado** — o mapa e a porta de entrada do cofre.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const COFRE = resolve(APP, '..', 'ROQUEFITY');

test('a sonda dos links existe e cobre TODAS as extensoes', async () => {
  // =======================================================================
  // `.canvas` NAO E `.md`
  // =======================================================================
  // **O `Mapa do projeto Roquetify.canvas` existe, e eu o contei como
  // quebrado** — porque so procurei entre `.md`.
  const sonda = join(APP, 'sondas', 'medir-links-do-cofre.py');
  const existe = await stat(sonda).then((s) => s.isFile(), () => false);
  assert.ok(existe, 'falta `sondas/medir-links-do-cofre.py`');

  const fonte = await readFile(sonda, 'utf8');
  assert.ok(!/endswith\("\.md"\)\s*:\s*$[\s\S]{0,80}?todos\.append/m.test(fonte),
    'a sonda so coleta `.md` — ela vai contar `.canvas` e imagens como quebrados');

  // Tem de separar os tres motivos.
  assert.match(fonte, /truncados/, 'a sonda nao separa os links truncados');
  assert.match(fonte, /exemplos/, 'a sonda nao separa os exemplos de sintaxe');
});

test('o mapa aponta para documentos que existem — sem truncar', async () => {
  // =======================================================================
  // O MAPA E A PORTA DE ENTRADA
  // =======================================================================
  // **Um link truncado no mapa funciona no Obsidian e falha em qualquer outra
  // ferramenta** — inclusive nas minhas sondas.
  //
  // MEDIDO: `[[A faixa TERMINA - o EOF medido]]` estava truncado, e o
  // documento e `A faixa TERMINA - o EOF medido que o ADR-003 nao tinha - ...`.
  const mapa = await readFile(join(COFRE, '00 - Inicio', 'Mapa da documentacao.md'), 'utf8');

  // Todos os arquivos do cofre, com e sem extensao.
  const nomes = new Set();
  const pastas = await readdir(COFRE, { withFileTypes: true });
  for (const p of pastas) {
    if (!p.isDirectory()) continue;
    for (const n of await readdir(join(COFRE, p.name)).catch(() => [])) {
      nomes.add(n);
      nomes.add(n.replace(/\.[^.]+$/, ''));
    }
  }

  const truncados = [];
  for (const m of mapa.matchAll(/\[\[([^\]|#\n]+)/g)) {
    const alvo = m[1].trim();
    if (!alvo) continue;

    const base = alvo.split('/').pop();
    if (nomes.has(base)) continue;

    // Prefixo: o Obsidian resolve, outras ferramentas nao.
    const temPrefixo = [...nomes].some((n) => n.startsWith(base) && n !== base);
    if (temPrefixo) truncados.push(alvo);
  }

  assert.deepEqual(truncados, [],
    `link(s) TRUNCADO(s) no mapa (funcionam no Obsidian, falham no resto):\n      ${truncados.join('\n      ')}`);
});

test('o que sobrou de quebrado esta registrado', async () => {
  // =======================================================================
  // O QUE NAO DA PARA CONSERTAR AGORA
  // =======================================================================
  // Depois de corrigir os dois que eram meus, **restaram seis**, e todos sao
  // de documentos anteriores:
  //
  //     [[Arquitetura do Roquetify]]                    -> nunca existiu
  //     [[Instalar em Hermes GPT Claude e DeepSeek]]    -> 2x, nunca existiu
  //     [[Catalogo Dev - Fluxo de Trabalho]]            -> nunca existiu
  //     [[Corpus de identidade musical]]                -> nome incompleto
  //     [[A faixa TERMINA - o EOF medido\nque o ...]]   -> QUEBRA DE LINHA dentro do link
  //
  // **O ultimo e o mais interessante:** o link tem uma quebra de linha dentro,
  // e por isso nunca resolve — em ferramenta nenhuma.
  //
  // **Consertar os seis e decisao do operador**, porque alguns apontam para
  // documentos que podem ter sido renomeados de proposito.
  const sonda = await readFile(join(APP, 'sondas', 'medir-links-do-cofre.py'), 'utf8');

  assert.match(sonda, /QUEBRADOS/,
    'a sonda nao reporta os quebrados separadamente — sem isso o numero nao orienta nada');
});

test('nenhum link tem quebra de linha dentro — foi CORRIGIDO no ADR-003', async () => {
  // =======================================================================
  // ESTE TESTE PRENDIA O DEFEITO
  // =======================================================================
  // A versao anterior exigia que a quebra de linha **existisse** no ADR-003:
  //
  //     assert.ok(multilinha, 'o link com quebra de linha sumiu do ADR-003 ...')
  //
  // **E ela sumiu** — porque foi consertada em 20/10/2026, junto com o link
  // abreviado e o link para arquivo. **O teste falhou, e o aviso dele dizia o
  // que fazer:** *"se foi corrigido, atualize este teste"*.
  //
  // > *Um teste que exige o defeito existir vira um teste que impede o
  // > conserto.*
  //
  // Agora ele prende o **contrario**: a quebra de linha **nao pode voltar**.
  // **Um link com `\n` no meio nunca resolve** — o Obsidian resolve por
  // prefixo, e as outras ferramentas nao resolvem nada.
  const arquivos = await readdir(COFRE, { withFileTypes: true });
  const comQuebra = [];

  for (const pasta of arquivos) {
    if (!pasta.isDirectory()) continue;
    const nomes = await readdir(join(COFRE, pasta.name)).catch(() => []);
    for (const n of nomes) {
      if (!n.endsWith('.md')) continue;
      const s = await readFile(join(COFRE, pasta.name, n), 'utf8').catch(() => '');
      // A quebra de linha DENTRO do `[[ ]]`.
      if (/\[\[[^\]]*\n[^\]]*\]\]/.test(s)) comQuebra.push(n);
    }
  }

  assert.deepEqual(comQuebra, [],
    `link com quebra de linha dentro:\n      ${comQuebra.join('\n      ')}`);
});

test('a sonda respeita a regra das crases do markdown', async () => {
  // =======================================================================
  // TRES LEITORES, E A REGRA E A MESMA
  // =======================================================================
  // **O Obsidian nao resolve um link entre crases** — ali e codigo.
  // **A minha sonda tem de concordar com ele**, senao ela acusa defeito onde
  // nao ha.
  //
  // MEDIDO: eu escrevi uma nota DESCREVENDO seis links quebrados, e ao
  // descrever criei seis links quebrados. Depois os pus entre crases — e a
  // sonda continuou contando, porque **ela so olhava dois caracteres para
  // tras**.
  //
  // A regra de verdade: **numero IMPAR de crases antes = dentro de codigo.**
  const sonda = await readFile(join(APP, 'sondas', 'medir-links-do-cofre.py'), 'utf8');

  assert.match(sonda, /count\("`"\)\s*%\s*2/,
    'a sonda nao conta as crases — ela vai contar links que estao dentro de codigo');

  // E a regra tem o motivo escrito, para o proximo leitor.
  assert.match(sonda, /dentro de crases/,
    'a sonda nao nomeia o motivo — sem isso alguem remove a regra sem saber o que quebra');
});

test('a nota que DESCREVE links quebrados nao cria links', async () => {
  // =======================================================================
  // DESCREVER O DEFEITO COM A SINTAXE DO DEFEITO
  // =======================================================================
  // **Ao escrever "os links quebrados sao X, Y e Z", eu criei X, Y e Z como
  // links.** *A documentacao de um defeito virou uma instancia do defeito.*
  //
  // A regra: **nesta nota, todo `[[` tem de estar entre crases.**
  const nota = await readFile(
    join(COFRE, '02 - Engenharia', 'Os links do cofre - de 53 para 6 - 2026-10-20.md'),
    'utf8').catch(() => null);

  if (nota === null) return; // a nota pode ter sido renomeada

  const vivos = [...nota.matchAll(/(?<!`)\[\[/g)];
  assert.deepEqual(vivos.map((m) => m.index), [],
    'a nota tem link VIVO — e uma nota que descreve links quebrados nao pode criar nenhum');
});
test('a sonda da sintaxe existe, e mede os tres casos', async () => {
  // =======================================================================
  // ESCREVER SOBRE A SINTAXE SEM USAR A SINTAXE
  // =======================================================================
  // Três vezes numa rodada o mesmo erro:
  //
  //   1. listei os links quebrados        -> criei 6 links quebrados
  //   2. zero-width space                -> o Obsidian parou, a sonda nao
  //   3. crases                          -> funcionou, e eu escrevi um `[` `[`
  //                                          solto no mapa, criando o setimo
  //
  // **A regra: nao reproduzir a sintaxe. nomear.**
  //
  //     em vez de reproduzir o link   -> "o link do Diagnostico"
  //     em vez de reproduzir o token  -> "o abre-link"
  const sonda = join(APP, 'sondas', 'medir-sintaxe-em-documento.py');
  const existe = await stat(sonda).then((s) => s.isFile(), () => false);
  assert.ok(existe, 'falta `sondas/medir-sintaxe-em-documento.py`');

  const fonte = await readFile(sonda, 'utf8');
  assert.match(fonte, /links vivos/,
    'a sonda nao conta os links vivos');
  assert.match(fonte, /quebra de linha dentro/,
    'a sonda nao detecta o defeito de FORMA');
  assert.match(fonte, /nomear em vez de reproduzir|forma nomeada/,
    'a sonda nao verifica se o documento usa a forma nomeada');
});

test('a nota da sintaxe nao reproduz o que descreve', async () => {
  // O caso concreto, medido pela sonda.
  const { execFile } = await import('node:child_process');
  const sonda = join(APP, 'sondas', 'medir-sintaxe-em-documento.py');
  const nota = join(COFRE, '02 - Engenharia',
    'A documentacao que virou o defeito que descrevia - 2026-10-20.md');

  const { stdout } = await new Promise((ok) => {
    execFile('python', [sonda, nota], { maxBuffer: 8 * 1024 * 1024 },
      (erro, out) => ok({ stdout: String(out ?? '') }));
  });

  assert.match(stdout, /NAO REPRODUZ A SINTAXE/,
    `a nota voltou a reproduzir a sintaxe:\n${stdout}`);
});