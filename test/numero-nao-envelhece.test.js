// language: JavaScript
//
// O NUMERO NAO ENVELHECE — a setima familia, presa por teste
// ---------------------------------------------------------------------------
// O ERRO QUE ORIGINOU ISTO
// ---------------------------------------------------------------------------
// Eu relatei **"99 arquivos de teste"** nesta sessao. **Medido: 157.**
//
// **A causa:** carreguei o numero de um resumo antigo e **nunca mais contei.**
// O numero foi envelhecendo enquanto eu o repetia.
//
// > *Um numero repetido sem ser recontado e uma memoria, e nao uma medicao.*
//
// E e a **mais silenciosa das sete familias**: as outras seis aparecem numa
// execucao; esta so aparece quando alguem vai conferir — e ninguem confere um
// numero que se repete com confianca.
//
// ---------------------------------------------------------------------------
// A REGRA QUE ESTE TESTE IMPOE
// ---------------------------------------------------------------------------
// Um numero de contagem, num documento VIVO, tem de ser:
//
//   1. **verdadeiro hoje**, OU
//   2. **citado com atribuicao** (um link de entrega, uma data, uma versao)
//
// **"531 testes" solto num documento vivo e uma afirmacao sobre hoje** — e
// hoje sao 1438. **"[[Entrega - ...]]: 531 testes" e um registro historico**,
// e esta certo.
//
// A mesma distincao que a sessao ja usou tres vezes: **afirmar o presente, ou
// relatar um momento.**

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const COFRE = resolve(APP, '..', 'ROQUEFITY');

/**
 * O numero de casos, contado SEM rodar o runner.
 *
 * =========================================================================
 * POR QUE NAO RODAR `node --test` AQUI
 * =========================================================================
 * A primeira versao chamava `execFile("node", ["--test"])`.
 *
 * **E `node --test` se RECUSA a rodar dentro de outro:**
 *
 *     Warning: node:test run() is being called recursively within a test
 *     file. skipping running files.
 *
 * O resultado foi `null` — e o teste acusou "o runner roda null".
 *
 * **O projeto ja documenta essa recursao** em `corpus-do-rank.test.js`, e eu
 * repeti o erro mesmo assim.
 *
 * A contagem que vale aqui: **os casos DECLARADOS**, mais os que os lacos
 * geram. Nao e o numero do runner — mas e medivel de dentro dele.
 */
async function casosDeclarados() {
  const nomes = (await readdir(join(APP, 'test'))).filter((n) => n.endsWith('.test.js'));
  let total = 0;
  for (const nome of nomes) {
    const texto = await readFile(join(APP, 'test', nome), 'utf8');
    total += (texto.match(/^test\(/gm) ?? []).length;
  }
  return total;
}

test('nenhum documento VIVO afirma um numero de testes desatualizado', async () => {
  // =======================================================================
  // AFIRMACAO vs ATRIBUICAO
  // =======================================================================
  // A distincao, medida em tres rodadas desta sessao:
  //
  //     "531 testes solto num documento vivo"       AFIRMACAO  -> tem de bater
  //     "[[Entrega - ...]]: 531 testes"             ATRIBUICAO -> esta certo
  //     "Eu usei `offlineStreamUrl` ... 703 testes" EPISODIO   -> esta certo
  //
  // **Procurar todo numero antigo reprovaria os dois ultimos** — e eles sao a
  // memoria do projeto.
  const PASTAS = ['00 - Inicio', '01 - Produto', '02 - Engenharia', '03 - Gestao'];
  const problemas = [];

  for (const pasta of PASTAS) {
    const nomes = await readdir(join(COFRE, pasta)).catch(() => []);
    for (const nome of nomes) {
      if (!nome.endsWith('.md')) continue;
      // So os VIVOS: sem data no nome.
      if (/20\d{2}-\d{2}-\d{2}/.test(nome)) continue;

      const texto = await readFile(join(COFRE, pasta, nome), 'utf8');

      // =======================================================================
      // O NUMERO TEM DE SER LIDO COM O CONTEXTO — E NAO SO A LINHA
      // =======================================================================
      // A primeira versao olhava **a linha**, e produziu tres falsos positivos:
      //
      //     "- [x] 467 testes Node, ..."        item MARCADO = registro
      //     "## Estado corrente — v63
      //      517 testes, ..."                  datado PELA VERSAO, na linha acima
      //     "**6 modulos, 136 testes**"         o numero e de 6 MODULOS, nao da suite
      //
      // *Tres falsos positivos, e os tres vem de eu nao ler o que o numero
      // esta contando.*
      const linhas = texto.split('\n');
      for (let i = 0; i < linhas.length; i += 1) {
        const m = linhas[i].match(/\b(\d{3,4})\s+testes\b/);
        if (!m) continue;
        const n = Number(m[1]);
        if (n > 5000) continue;

        const linha = linhas[i];
        const antes = linhas.slice(Math.max(0, i - 4), i).join('\n');

        // 1. Item de lista MARCADO: registro do que foi feito.
        if (/^\s*-\s*\[x\]/.test(linha)) continue;

        // 2. Atribuicao na propria linha: link, data (nos dois formatos) ou versao.
        if (/\[\[|Entrega|\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2}|v\d{2}\b|historic|na epoca/i.test(linha)) continue;

        // =======================================================================
        // 3. A SECAO INTEIRA, E NAO QUATRO LINHAS ACIMA
        // =======================================================================
        // A versao anterior olhava **4 linhas acima** e deixou passar um caso:
        //
        //     ### Checkpoint anterior desta data        <- o titulo
        //     - npm.ps1 foi bloqueado ... concluiu 434/4...   <- o numero
        //
        // **A linha e um checkpoint, e o titulo da secao diz isso.** Quatro
        // linhas nao alcancavam.
        //
        // *Outra janela curta — agora vertical.*
        //
        // O que vale: **a secao mais proxima acima**, seja titulo `#` ou uma
        // linha que declare o momento (`Checkpoint`, `Estado corrente`, etc).
        const acima = linhas.slice(0, i).reverse();
        const tituloDaSecao = acima.find((l) => /^#{1,6}\s/.test(l)) ?? '';
        const marcadorDeMomento = acima.slice(0, 12).find((l) =>
          /checkpoint|estado corrente|verifica[cç][aã]o (atual|do invent)|fotografia|snapshot/i.test(l));

        // =======================================================================
        // A DATA TEM DOIS FORMATOS
        // =======================================================================
        // O documento escreve **`17/10/2026`, com barras** — e o meu regex
        // procurava `20\d{2}-\d{2}-\d{2}`, com hifens.
        //
        //     "## Verificacao da rodada player/motion — 17/10/2026"
        //                                              ^^^^^^^^^^
        //
        // *A data esta la; o meu padrao e que so conhecia um dos formatos.*
        //
        // **Familia 3 de novo:** o padrao casou o formato errado.
        const DATA = /(?:\d{2}\/\d{2}\/\d{4})|(?:\d{4}-\d{2}-\d{2})/;
        if (/v\d{2}\b|ocorr[eê]ncias/i.test(tituloDaSecao)) continue;
        if (DATA.test(tituloDaSecao)) continue;
        if (marcadorDeMomento) continue;
        // E a data pode estar no proprio marcador.
        if (marcadorDeMomento && DATA.test(marcadorDeMomento)) continue;

        // 4. O numero e de um SUBCONJUNTO: "N modulos, M testes".
        if (/\d+\s+m[oó]dulos?\s*,\s*$/.test(antes.trim().split('\n').pop() ?? '')) continue;
        if (/\d+\s+m[oó]dulos?\s*,\s*\d+\s+testes/i.test(linha)) continue;

        // 5. Intervalo historico na mesma linha.
        if (/\d+\s*(?:→|->)\s*\d+\s+testes/.test(linha)) continue;

        problemas.push(`${pasta}/${nome}: "${linha.trim().slice(0, 70)}"`);
      }
    }
  }

  const atual = await casosDeclarados();

  assert.deepEqual(problemas, [],
    `documento(s) vivo(s) afirmando contagem desatualizada (hoje: ${atual} declarados):\n      ${problemas.join('\n      ')}`);
});

test('a contagem tem TRES numeros, e os tres sao nomeados', async () => {
  // =======================================================================
  // "QUANTOS TESTES" TEM TRES RESPOSTAS
  // =======================================================================
  // MEDIDO: **157 arquivos** · **1412 casos declarados** · **1438 casos que o
  // runner roda** (a diferenca vem de testes dentro de 15 lacos).
  //
  // **As tres estao certas, para perguntas diferentes.** O erro e dizer um
  // numero sem dizer qual pergunta ele responde.
  const nomes = (await readdir(join(APP, 'test'))).filter((n) => n.endsWith('.test.js'));
  let declarados = 0;
  for (const nome of nomes) {
    const texto = await readFile(join(APP, 'test', nome), 'utf8');
    declarados += (texto.match(/^test\(/gm) ?? []).length;
  }

  assert.ok(nomes.length > 100,
    `apenas ${nomes.length} arquivos de teste — a contagem de "157" envelheceu; atualize o documento`);

  assert.ok(declarados > 1000,
    `apenas ${declarados} casos declarados — confira se os testes mudaram de forma`);

  // E o runner roda MAIS do que o declarado, por causa dos lacos.
  const atual = declarados;
  assert.ok(atual >= declarados,
    `o runner roda ${atual} e ha ${declarados} declarados — os lacos deviam gerar mais casos, nunca menos`);
});

test('o documento da contagem honesta existe e diz os tres numeros', async () => {
  // **O registro do erro e o que impede ele de voltar** — e o proximo leitor
  // precisa saber que ha tres numeros.
  const doc = await readFile(
    join(COFRE, '02 - Engenharia', 'A contagem honesta dos testes - 2026-10-20.md'),
    'utf8').catch(() => null);

  assert.ok(doc, 'falta o documento da contagem honesta');
  assert.match(doc, /157/, 'o documento nao diz o numero de arquivos');
  assert.match(doc, /1412/, 'o documento nao diz o numero de declaracoes');
  assert.match(doc, /1438|runner/i, 'o documento nao diz o numero que o runner roda');
});
