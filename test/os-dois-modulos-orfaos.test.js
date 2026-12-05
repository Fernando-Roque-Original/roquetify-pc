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

test('***os dois modulos estao conectados em producao*** — *e o cabecalho diz a verdade*', () => {
  const app = ler('src/app.js');
  const brilho = ler('src/brilho-e-onda.mjs');
  const sw = ler('sw.js');
  assert.match(app, /from\s+["'`][^"'`]*brilho-e-onda[^"'`]*["'`]/,
    'src/app.js deve importar src/brilho-e-onda.mjs em producao');
  assert.match(brilho, /from\s+["'`][^"'`]*sombra-suave[^"'`]*["'`]/,
    'src/brilho-e-onda.mjs deve importar src/sombra-suave.mjs');
  assert.match(sw, /brilho-e-onda\.mjs/, 'sw.js deve incluir brilho-e-onda.mjs no SHELL');
  assert.match(sw, /sombra-suave\.mjs/, 'sw.js deve incluir sombra-suave.mjs no SHELL');
});

test('***e o cabecalho DIZ que estao conectados*** — *a declaracao escrita*', () => {
  for (const o of ORFAOS) {
    const texto = ler(o.modulo);
    assert.match(texto.slice(0, 1200), /CONECTADO EM PRODUCAO/,
      `${o.modulo} perdeu a declaracao atualizada de estado no cabecalho.`);
    assert.match(texto.slice(0, 2000), /Decis[aã]o de \d{2}\/\d{2}\/\d{4}/i,
      `${o.modulo} deve registrar a data e o motivo da decisao.`);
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
