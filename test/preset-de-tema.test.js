// language: JavaScript
//
// O PRESET DE TEMA — o arquivo que carrega um visual
// ---------------------------------------------------------------------------
// O app JA tinha quatro temas, tres destaques, cor personalizada e duas
// densidades — e ja validava tudo no `normalizeThemePreferences`.
//
// **O que faltava era uma coisa so: um ARQUIVO.**
//
//     hoje: a aparencia vai junto no backup DA BIBLIOTECA
//     falta: exportar a aparencia SOZINHA, e importar de alguem
//
// > *Um visual que nao sai do computador de quem fez nao e um visual
// > compartilhavel: e uma preferencia.*
//
// ---------------------------------------------------------------------------
// A DECISAO CENTRAL: NAO ESCREVER UM SEGUNDO VALIDADOR
// ---------------------------------------------------------------------------
// O `normalizeThemePreferences` do app ja recusa o que nao presta. **Este
// modulo o REUSA, injetado.** *Dois validadores divergem na primeira mudanca
// de regra — e o cofre ja registrou esse padrao como defeito tres vezes.*
//
// ---------------------------------------------------------------------------
// E A GUARDA QUE DEFINE O FORMATO
// ---------------------------------------------------------------------------
// **Um preset nao carrega codigo.** Nem `css`, nem `script`, nem `url`.
//
//     um preset diz      ->  `theme: "midnight"`, `accent: "#ABCDEF"`
//     um preset NAO diz  ->  `css: "..."`, `script: "..."`, `url: "..."`
//
// > *Um tema que carrega codigo nao e um tema: e um programa que se instala com
// > a aparencia.*

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  VERSAO_DO_PRESET, montarPreset, lerPreset, serializarPreset, nomeDoArquivo,
} from '../src/preset-de-tema.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * O validador DE VERDADE do app, carregado do `theme-bootstrap.js`.
 *
 * **Nao e um duble.** Se eu escrevesse um `normalizar` de mentira aqui, o
 * teste passaria e o app quebraria — *o duplo e o segundo validador que este
 * modulo existe para nao ter.*
 */
async function validadorReal() {
  const fonte = await readFile(join(APP, 'src', 'theme-bootstrap.js'), 'utf8');
  const sandbox = { globalThis: {}, document: undefined };
  // O bootstrap roda num escopo proprio e registra em `globalThis`.
  const fn = new Function('globalThis', `${fonte}\nreturn globalThis.RoquetifyAppearance;`);
  fn(sandbox.globalThis);
  return sandbox.globalThis.RoquetifyAppearance.normalizeThemePreferences;
}

test('o validador real do app existe e e o mesmo que o tema usa', async () => {
  // **A ancora:** se o `theme-bootstrap.js` mudar de forma e o teste parar de
  // achá-lo, isto avisa antes de o resto passar por engano.
  const n = await validadorReal();
  assert.equal(typeof n, 'function', 'nao achei o `normalizeThemePreferences` do app');
  const limpo = n({ theme: 'midnight', accent: '#ABCDEF', density: 'compact' });
  assert.deepEqual(limpo, { theme: 'midnight', accent: '#ABCDEF', density: 'compact' });
});

test('o preset sai com formato, nome e aparencia', async () => {
  const n = await validadorReal();
  const p = montarPreset({ theme: 'soft', accent: 'blue', density: 'compact' }, { nome: 'Meu escuro' }, n);

  assert.equal(p.formato, VERSAO_DO_PRESET);
  assert.equal(p.nome, 'Meu escuro');
  assert.deepEqual(p.aparencia, { theme: 'soft', accent: 'blue', density: 'compact' });
});

test('a saida e ESTAVEL — o mesmo visual gera o mesmo arquivo', async () => {
  // **Duas exportacoes iguais tem de produzir bytes iguais.** *Senao comparar
  // duas versoes de um visual vira um exercicio de paciencia.*
  const n = await validadorReal();
  const a = serializarPreset(montarPreset({ theme: 'black', accent: 'amber', density: 'comfortable' }, { nome: 'X' }, n));
  const b = serializarPreset(montarPreset({ theme: 'black', accent: 'amber', density: 'comfortable' }, { nome: 'X' }, n));
  assert.equal(a, b);

  // E as chaves saem em ordem fixa.
  assert.match(a, /^\{\n  "formato": 1,\n  "nome": "X",\n  "aparencia": \{/);
  // Indentado de proposito: e um arquivo que alguem vai abrir e ler.
  assert.match(a, /\n  "aparencia"/, 'o JSON saiu numa linha so — ninguem le um preset assim');
});

test('a IDA E VOLTA preserva o visual', async () => {
  const n = await validadorReal();
  const original = { theme: 'midnight', accent: '#ABCDEF', density: 'compact' };
  const texto = serializarPreset(montarPreset(original, { nome: 'Ida e volta' }, n));

  const r = lerPreset(texto, n);
  assert.ok(r.ok, `a leitura falhou: ${r.erro}`);
  assert.deepEqual(r.preset.aparencia, original);
  assert.deepEqual(r.avisos, [], 'a ida e volta gerou avisos — o validador esta recusando o que ele mesmo produz');
});

test('UM PRESET NAO CARREGA CODIGO — nem `css`, nem `script`, nem `url`', async () => {
  // =======================================================================
  // ESTA E A GUARDA QUE DEFINE O FORMATO
  // =======================================================================
  // **O `spicetify-themes` permite CSS do usuario. Aqui nao.**
  //
  // O cofre ja registrou a proposta como *"presets JSON locais validados"* — e
  // **validado quer dizer um conjunto FECHADO de chaves.**
  //
  // *Um tema que carrega codigo nao e um tema: e um programa que se instala com
  // a aparencia.*
  const n = await validadorReal();

  for (const campo of ['css', 'script', 'js', 'url', 'html', 'eval']) {
    const r = lerPreset({
      formato: 1, nome: 'Suspeito',
      aparencia: { theme: 'dark', accent: 'green', density: 'comfortable' },
      [campo]: 'qualquer coisa',
    }, n);

    assert.equal(r.ok, false, `o preset com \`${campo}\` foi ACEITO`);
    assert.match(r.erro, new RegExp(campo), `a recusa nao diz qual campo recusou`);
  }
});

test('o modulo NAO tem `eval`, `Function`, `innerHTML` nem `fetch`', async () => {
  // **A guarda tem de estar no CODIGO, e nao so no teste das chaves.** *Um
  // `eval` num caminho que eu nao testei seria a porta que a lista fechada
  // existe para fechar.*
  const fonte = await readFile(join(APP, 'src', 'preset-de-tema.mjs'), 'utf8');
  const semComentarios = fonte.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');

  for (const proibido of ['eval(', 'new Function', 'innerHTML', 'fetch(', 'import(']) {
    assert.ok(!semComentarios.includes(proibido),
      `o modulo tem \`${proibido}\` — e um preset nao executa nada`);
  }
});

test('um preset de versao FUTURA e recusado inteiro', async () => {
  // **Aplicar metade de um visual e pior que nao aplicar nada.** *A versao
  // futura pode ter chaves que esta nao conhece, e o resultado seria um
  // hibrido que ninguem desenhou.*
  const n = await validadorReal();
  const r = lerPreset({ formato: 99, aparencia: { theme: 'dark', accent: 'green', density: 'comfortable' } }, n);

  assert.equal(r.ok, false);
  assert.match(r.erro, /formato 99/);
  assert.match(r.erro, /formato 1/);
});

test('o que nao e JSON vira erro DITO, e nao excecao', async () => {
  // **A funcao nunca lanca.** Quem chama precisa distinguir *"nao e um preset"*
  // de *"o tema `neon` nao existe"* — e uma excecao apagaria a diferenca.
  const n = await validadorReal();

  assert.equal(lerPreset('{ isso nao e json', n).ok, false);
  assert.match(lerPreset('{ isso nao e json', n).erro, /JSON válido/);

  assert.equal(lerPreset(null, n).ok, false);
  assert.equal(lerPreset([1, 2, 3], n).ok, false);
  assert.equal(lerPreset(42, n).ok, false);
  assert.match(lerPreset(42, n).erro, /não contém um preset/);
});

test('um visual INVALIDO e trocado, e o usuario e AVISADO do que mudou', async () => {
  // =======================================================================
  // O AVISO, E NAO O ERRO
  // =======================================================================
  // **Um tema que nao existe nao invalida o preset** — ele cai para o padrao,
  // e o resto do visual vale.
  //
  // Mas o usuario precisa saber que **o que ele vai ver nao e exatamente o que
  // ele importou.** *Silenciar isto seria o app mentindo sobre a propria tela.*
  const n = await validadorReal();
  const r = lerPreset({
    formato: 1, nome: 'Meio valido',
    aparencia: { theme: 'neon', accent: 'green', density: 'compact' },
  }, n);

  assert.ok(r.ok, 'o preset inteiro foi recusado por um campo invalido');
  assert.equal(r.preset.aparencia.theme, 'dark', 'o tema invalido nao caiu para o padrao');
  assert.equal(r.preset.aparencia.accent, 'green', 'o campo VALIDO foi perdido junto');
  assert.equal(r.preset.aparencia.density, 'compact', 'a densidade valida foi perdida');
  assert.equal(r.avisos.length, 1, 'o aviso do campo trocado nao apareceu');
  assert.match(r.avisos[0], /theme/);
  assert.match(r.avisos[0], /neon/);
});

test('a cor personalizada passa pelo MESMO crivo de contraste do app', async () => {
  // **A cor personalizada tem uma regra: contraste minimo com texto preto.**
  // *Um preset poderia trazer um preto que o app recusa pelo seletor de cor —
  // e a regra nao pode depender do caminho de entrada.*
  const n = await validadorReal();

  const boa = lerPreset({ formato: 1, aparencia: { theme: 'dark', accent: '#ABCDEF', density: 'comfortable' } }, n);
  assert.ok(boa.ok);
  assert.equal(boa.preset.aparencia.accent, '#ABCDEF');

  // Uma cor escura: o app recusa no seletor, e tem de recusar aqui tambem.
  const escura = lerPreset({ formato: 1, aparencia: { theme: 'dark', accent: '#000000', density: 'comfortable' } }, n);
  assert.ok(escura.ok, 'o preset inteiro foi recusado por uma cor ruim');
  assert.notEqual(escura.preset.aparencia.accent, '#000000', 'a cor escura passou');
  assert.equal(escura.avisos.length, 1, 'a cor trocada nao avisou');
});

test('o nome do arquivo e seguro e identifica o visual', async () => {
  const n = await validadorReal();

  assert.equal(nomeDoArquivo({ nome: 'Meu visual' }), 'Meu visual.roquetify-theme.json');
  // Travessia, separador e caractere de controle saem.
  assert.equal(nomeDoArquivo({ nome: '../../etc/passwd' }), 'etcpasswd.roquetify-theme.json');
  assert.equal(nomeDoArquivo({ nome: 'a/b\\c:d*e?f' }), 'abcdef.roquetify-theme.json');
  // Vazio cai para um nome util.
  assert.equal(nomeDoArquivo({}), 'visual.roquetify-theme.json');
  assert.equal(nomeDoArquivo({ nome: '   ' }), 'visual.roquetify-theme.json');
  // E o teto de tamanho.
  assert.ok(nomeDoArquivo({ nome: 'x'.repeat(300) }).length < 100);
});

test('o nome e a descricao tem teto, e nao aceitam caractere de controle', async () => {
  const n = await validadorReal();
  const p = montarPreset(
    { theme: 'dark', accent: 'green', density: 'comfortable' },
    { nome: 'a'.repeat(500), descricao: 'b\u0000c\u001fd' },
    n);

  assert.ok(p.nome.length <= 120, `o nome ficou com ${p.nome.length} caracteres`);
  assert.ok(!/[\u0000-\u001f\u007f]/.test(p.descricao), 'a descricao manteve caractere de controle');
});
