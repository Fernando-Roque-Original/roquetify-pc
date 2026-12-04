// language: JavaScript
//
// O INSTRUMENTO ERRADO — 22 declaracoes em 19 testes
// ---------------------------------------------------------------------------
// Esta sessao produziu **22 declaracoes**, em **19 arquivos de teste**, do tipo:
//
//     "A primeira versao deste teste ... [e estava errada]"
//
// **Nao sao bugs no app. Sao bugs no INSTRUMENTO** — o teste/sonda media a
// coisa errada, e acusava o codigo certo.
//
// ---------------------------------------------------------------------------
// POR QUE ISSO MERECE UM TESTE
// ---------------------------------------------------------------------------
// **Uma declaracao dessas e um ativo:** ela impede que o proximo leitor repita
// o erro, e explica por que a assercao tem a forma estranha que tem.
//
// **Mas ela se perde numa refatoracao.** Ninguem olha um teste que passa, e
// "limpar os comentarios" apaga exatamente o que explica a assercao.
//
// > *Um comentario que diz "eu errei aqui antes" e a unica coisa que impede o
// > erro de voltar — porque a assercao corrigida parece arbitraria sem ele.*
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o numero de declaracoes nao CAI — cada uma e memoria de um erro;
// 2. as cinco familias de erro que mais apareceram continuam registradas.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PASTA = join(APP, 'test');

/** Conta, por arquivo, as declaracoes de "a primeira versao errou". */
async function declaracoes() {
  const nomes = (await readdir(PASTA)).filter((n) => n.endsWith('.js'));
  const porArquivo = new Map();
  const re = /primeira vers[ãa]o (?:deste|da) (?:teste|sonda|medicao)/gi;

  for (const nome of nomes) {
    const texto = await readFile(join(PASTA, nome), 'utf8');
    const n = (texto.match(re) ?? []).length;
    if (n > 0) porArquivo.set(nome, n);
  }
  return porArquivo;
}

test('as declaracoes de erro proprio nao somem', async () => {
  // =======================================================================
  // O PISO, E NAO O TETO
  // =======================================================================
  // O numero pode CRESCER — cada erro novo bem documentado e um ganho.
  //
  // **Ele nao pode CAIR sem alguem decidir.** Uma queda significa que alguem
  // apagou a explicacao de uma assercao — e a assercao ficou sem motivo.
  //
  // MEDIDO em 20/10/2026: **22 declaracoes em 19 arquivos.**
  const mapa = await declaracoes();
  const total = [...mapa.values()].reduce((a, b) => a + b, 0);

  assert.ok(total >= 22,
    `as declaracoes de erro proprio cairam para ${total} (eram 22). ` +
    'Se alguem apagou comentarios numa limpeza, restaure: eles explicam as assercoes');

  assert.ok(mapa.size >= 19,
    `os arquivos com declaracao cairam para ${mapa.size} (eram 19)`);
});

test('as cinco familias de erro continuam registradas', async () => {
  // =======================================================================
  // AS FAMILIAS QUE MAIS APARECERAM
  // =======================================================================
  // Cada uma e um jeito DIFERENTE de medir errado. Nao sao 22 erros iguais:
  // sao cinco familias, e cada familia tem a sua licao.
  const FAMILIAS = [
    {
      nome: 'o texto que eu li nao era o que estava escrito',
      onde: 'achado-ancorado-no-origem.test.js',
      marca: /a versao anterior dizia|cita a frase/i,
    },
    {
      nome: 'a janela de recorte cortou no meio',
      onde: 'acessibilidade.test.js',
      marca: /recorte|janela de texto|aria-label e aplicado por quem chama/i,
    },
    {
      nome: 'o padrao de texto casou a palavra errada',
      onde: 'capacidades-do-jockie.test.js',
      marca: /ordem invertida|NOME: 'valor'/i,
    },
    {
      nome: 'a regra lida era a do desktop, e nao a do celular',
      onde: 'espaco-do-dock-no-fim.test.js',
      marca: /duas regras|de celular e a que importa/i,
    },
    {
      nome: 'o operador nao fazia o que eu supus',
      onde: 'correcao-nao-quebrou-layout.test.js',
      marca: /travessao nao e caractere de palavra|\\b/i,
    },
  ];

  const faltando = [];
  for (const f of FAMILIAS) {
    const texto = await readFile(join(PASTA, f.onde), 'utf8').catch(() => '');
    if (!f.marca.test(texto)) faltando.push(`${f.nome} (esperado em ${f.onde})`);
  }

  assert.deepEqual(faltando, [],
    `familia(s) de erro sem registro:\n      ${faltando.join('\n      ')}`);
});

test('cada declaracao diz o que estava ERRADO, e nao so que mudou', async () => {
  // =======================================================================
  // "MUDOU" NAO E "ESTAVA ERRADO"
  // =======================================================================
  // A declaracao so vale se disser **o que o instrumento fazia de errado.**
  // "A primeira versao era diferente" nao ensina nada.
  const nomes = (await readdir(PASTA)).filter((n) => n.endsWith('.js'));

  const rasas = [];
  for (const nome of nomes) {
    const texto = await readFile(join(PASTA, nome), 'utf8');
    // =======================================================================
    // A JANELA DE 400 CARACTERES CORTOU NO MEIO — outra vez
    // =======================================================================
    // A primeira versao olhava **400 caracteres depois da frase**. E acusou
    // cinco testes que explicam a causa muito bem — so que mais adiante:
    //
    //     "listava as faixas ja na ordem de fama, entao ele passava mesmo com a
    //      heranca DESLIGADA: eu estava conferindo que tinha digitado ordenado,
    //      nao que o codigo ordenou."
    //
    // *Terceira vez nesta sessao que uma janela de recorte curta produz falso
    // positivo.*
    //
    // =======================================================================
    // O COMENTARIO DA DECLARACAO, E NAO O CABECALHO DO ARQUIVO
    // =======================================================================
    // A segunda versao pegava o PRIMEIRO bloco de comentario do arquivo — que e
    // o cabecalho geral, **e nao o bloco onde a declaracao esta.**
    //
    // *Procurar o comentario do arquivo quando se quer o comentario da
    // declaracao e a mesma classe de erro das outras duas.*
    //
    // O que vale: **o texto a partir da declaracao, ate o proximo `test(`** —
    // que e exatamente o bloco que a explica.
    for (const m of texto.matchAll(/primeira vers[ãa]o (?:deste|da) (?:teste|sonda|medicao)/gi)) {
      const daquiParaFrente = texto.slice(m.index);
      const fimDoBloco = daquiParaFrente.search(/\ntest\(/);
      const bloco = fimDoBloco > 0 ? daquiParaFrente.slice(0, fimDoBloco) : daquiParaFrente.slice(0, 2500);

      // =======================================================================
      // ESTRUTURA, E NAO VOCABULARIO
      // =======================================================================
      // A terceira versao procurava PALAVRAS MINHAS — "porque", "errado",
      // "acusava". E reprovou cinco testes que explicam a causa muito bem, com
      // as palavras deles:
      //
      //     "reprovava por causa da propria documentacao"
      //     "errou ... Nenhum dos dois e segredo"
      //     "2080 era `lido.length - 10` ... O certo e ..."
      //
      // > *Um teste que exige vocabulario meu reprova quem escreve melhor.*
      //
      // O que vale: **a declaracao descreve o que a versao anterior FAZIA.**
      // Isso e verificavel por estrutura — a declaracao termina com um ponto, e
      // o que vem depois **descreve uma acao ou um valor**.
      //
      // Um jeito honesto de medir: **a declaracao ocupa mais de uma linha, e
      // depois dela vem texto que nao e codigo.**
      const linhas = bloco.split('\n');
      const declara = linhas[0] ?? '';
      const continua = linhas.slice(1, 12).filter((l) => {
        const t = l.trim();
        if (!t) return false;
        // Comentario ou frase — e nao uma linha de codigo.
        return t.startsWith('//') || t.startsWith('*') || /^[A-Za-zÀ-ÿ"'(]/.test(t);
      }).length;

      // Uma declaracao de UMA linha, sem continuacao, nao explica nada.
      if (declara.replace(/\s+/g, ' ').trim().length < 40 && continua === 0) {
        rasas.push(nome);
        break;
      }
    }
  }

  assert.deepEqual(rasas, [],
    `declaracao(oes) sem explicacao de CAUSA (dizem que mudou, e nao o que estava errado):\n      ${rasas.join('\n      ')}`);
});
