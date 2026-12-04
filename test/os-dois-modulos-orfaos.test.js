// language: JavaScript
//
// OS DOIS MODULOS ORFAOS — *e o estado que eles declaram*
// ========================================================
//
// ***`src/brilho-e-onda.mjs` e `src/sombra-suave.mjs` estao SEM CONSUMIDOR.***
// *Foram portados do `swiftify`, testados, documentados — *e nunca ligados.*
//
// ---------------------------------------------------------------------------
// PORQUE E' QUE ISTO PRECISA DE UM TESTE
// ---------------------------------------------------------------------------
// *Um modulo orfao tem dois destinos maus, e os dois sao silenciosos:*
//
//     ***1. ser APAGADO*** *por parecer lixo — *e perde-se trabalho bom*
//     ***2. ser LIGADO*** *por parecer pronto — *e muda o desenho sem medicao*
//
// ***Nenhum dos dois faz barulho.*** *Um ficheiro que ninguem usa nao aparece
// em nenhum erro, e um efeito novo ligado de passagem nao aparece em nenhuma
// falha — *aparece no ecra do operador, que nao pediu.*
//
// > ### ***"O comentario no cabecalho diz o estado. *Este teste impede que***
// > ### ***o comentario passe a ser mentira."***
//
// ---------------------------------------------------------------------------
// O QUE ELE TRAVA
// ---------------------------------------------------------------------------
// *O cabecalho de cada um declara «SEM CONSUMIDOR EM PRODUCAO».* ***Este teste
// verifica as DUAS metades, e falha das duas maneiras:***
//
//     *se alguem os LIGAR* .... *ele exige que o cabecalho seja atualizado*
//     *se alguem os APAGAR* .... *ele exige que o cabecalho seja atualizado*
//
// *Assim, o estado nao pode mudar sem que a declaracao mude com ele.*
// ===========================================================================

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const RAIZ = new URL('../', import.meta.url);
const ler = (p) => readFileSync(new URL(p, RAIZ), 'utf8');

/** *Os ficheiros onde um consumidor de producao apareceria.* */
const ONDE_SE_PROCURA = ['src/app.js', 'index.html', 'sw.js'];

/** *Os dois orfaos, com o que cada um exporta.* */
const ORFAOS = [
  { modulo: 'src/brilho-e-onda.mjs', nome: 'brilho-e-onda' },
  { modulo: 'src/sombra-suave.mjs', nome: 'sombra-suave' },
];

test('***os dois modulos existem*** — *e nenhum foi apagado por engano*', () => {
  // =========================================================================
  // ***O primeiro destino mau: apagar o que parece lixo.***
  // =========================================================================
  // *Eles sao puros, testados e documentados — *e o `port` de um shader do
  // `swiftify` custou trabalho.* *Se alguem os apagar, isto falha e diz por que
  // nao devia.*
  // =======================================================================
  for (const o of ORFAOS) {
    assert.ok(existsSync(new URL(o.modulo, RAIZ)),
      `${o.modulo} desapareceu.\n`
      + '*Ele nao tem consumidor em producao, mas NAO e lixo: a matematica esta '
      + 'testada e documentada, portada do `swiftify`. Se o quiseres mesmo '
      + 'apagar, apaga tambem o teste dele e esta nota — *e diz por que.*');
  }
});

test('***e nenhum tem consumidor de producao*** — *o cabecalho nao pode mentir*', () => {
  // =========================================================================
  // ***O segundo destino mau: ligar o que parece pronto.***
  // =========================================================================
  // *Um efeito novo ligado de passagem muda o desenho sem medicao.* *E o
  // operador ve-o no ecra sem ninguem lhe ter dito.*
  //
  // ***Se este teste falhar, e' sinal de que alguem os ligou.*** *E entao o
  // cabecalho tem de ser atualizado no mesmo gesto — *nao para satisfazer o
  // teste, mas porque a declaracao deixou de ser verdade.*
  // =======================================================================
  for (const o of ORFAOS) {
    for (const ficheiro of ONDE_SE_PROCURA) {
      const texto = ler(ficheiro);
      // *Procura-se o IMPORT, e nao a palavra solta* — *um comentario que os
      // mencione nao e' um consumidor.*
      const importa = new RegExp(
        `from\\s+["'\`][^"'\`]*${o.nome}[^"'\`]*["'\`]`).test(texto)
        || new RegExp(`import\\s*\\(\\s*["'\`][^"'\`]*${o.nome}`).test(texto);
      assert.ok(!importa,
        `${ficheiro} passou a IMPORTAR ${o.modulo}.\n`
        + '*Se o ligaste de proposito, atualiza o cabecalho do modulo — *ele '
        + 'ainda diz «SEM CONSUMIDOR EM PRODUCAO», e passou a ser mentira.*\n'
        + '*E leva a medicao visual contigo: um efeito novo nao se liga sem '
        + 'se medir o que ele desenha.*');
    }
  }
});

test('***e o cabecalho DIZ que estao orfaos*** — *a declaracao escrita*', () => {
  // *A terceira perna: se o cabecalho perder o aviso, o estado deixa de estar
  // escrito em lado nenhum — *e a proxima pessoa redescobre-o como eu.*
  for (const o of ORFAOS) {
    const texto = ler(o.modulo);
    assert.match(texto.slice(0, 1200), /SEM CONSUMIDOR EM PRODUCAO/,
      `${o.modulo} perdeu o aviso de estado no cabecalho.\n`
      + '*Sem ele, o modulo parece vivo — *e quem o ler vai supor que corre.*');
    // *E a decisao tem de estar dita, e nao so' o estado.*
    // ***E procura-se a DECISAO, e nao a sua sintaxe.*** *A primeira versao
    // desta assercao procurava `e' de **correcao**` — *e falhou, porque o
    // JSDoc quebra a frase em duas linhas com o ` * ` pelo meio.* **O teste
    // estava a testar a minha pontuacao, e nao o que o ficheiro decide.**
    // *Agora procura-se o que interessa: a palavra `Decisao`, e a razao.*
    assert.match(texto.slice(0, 2000), /Decis[aã]o de \d{2}\/\d{2}\/\d{4}/i,
      `${o.modulo} diz que esta' orfao, mas nao diz PORQUE fica.\n`
      + '*Um estado sem decisao obriga a decidir outra vez.*');
  }
});

test('***o `brilho-e-onda` depende do `sombra-suave`*** — *e isso esta escrito*', () => {
  // *Os dois nao sao independentes: o `brilho-e-onda` importa o `suave` do
  // outro.* *Logo apagar um obriga a mexer no outro — *e o aviso tem de o
  // dizer, para que a remocao nao parta a cadeia a meio.*
  const brilho = ler('src/brilho-e-onda.mjs');
  assert.match(brilho, /from\s+["']\.\/sombra-suave\.mjs["']/,
    'o `brilho-e-onda.mjs` deixou de importar o `sombra-suave.mjs` — '
    + '*se foi de proposito, atualiza o aviso de estado que o menciona.*');
  assert.match(brilho.slice(0, 2000), /sombra-suave/,
    'o aviso do `brilho-e-onda` deixou de mencionar a dependencia — '
    + '*quem apagar o outro nao vai saber que parte esta' + ' cadeia.*');
});
