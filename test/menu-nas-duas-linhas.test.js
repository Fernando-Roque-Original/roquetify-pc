// language: JavaScript
//
// AS DUAS LINHAS DE FAIXA TEM O MESMO MENU
// ---------------------------------------------------------------------------
// MEDIDO em 20/10, abrindo uma playlist no navegador:
//
//     .track-more  ->  0
//
// A linha renderizava `Ouvir` e `Tirar` e **nao tinha menu de contexto**.
//
// O app desenha "uma faixa com acoes" em DOIS lugares:
//
//     makeTrackRow    -> busca, historico    TEM o `...` e o `contextmenu`
//     listaDeFaixas   -> playlist, curtidas  NAO TINHA
//
// **E o mesmo padrao que este cofre ja registra tres vezes:** o `fullOnly` nos
// quatro provedores, o `206` nos dois caminhos de download, a virgula no
// artista nos dois caminhos de import.
//
// > *Corrigir um lugar e nao o outro nao e meio conserto: e o mesmo defeito
// > esperando a proxima medicao.*
//
// O QUE ISSO CUSTAVA: o relatorio de fontes, "tocar a seguir", "tocar agora" e
// o "baixar" ficam TODOS atras desse menu. O usuario que abre uma playlist —
// o caminho mais comum para ouvir — nao alcancava nenhum deles.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. as DUAS funcoes de linha montam o botao `...`;
// 2. as duas abrem o menu pelo MESMO `openTrackMenu`;
// 3. nenhuma monta o botao a mao com nome de classe diferente.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const fonte = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');

/** O corpo de uma funcao de topo pelo nome. */
function corpoDe(nome) {
  const pos = fonte.indexOf(`function ${nome}(`);
  assert.ok(pos > 0, `${nome} tem de existir em app.js`);
  const resto = fonte.slice(pos);
  const fim = resto.indexOf('\nfunction ', 10);
  return fim > 0 ? resto.slice(0, fim) : resto;
}

test('as TRES linhas de faixa montam o botao de menu', () => {
  // =====================================================================
  // SAO TRES, E NAO DUAS — e o terceiro so abria por CLIQUE-DIREITO
  // =====================================================================
  // MEDIDO com o app no navegador:
  //
  //     biblioteca  linhas=2  botoes .track-more=0
  //     playlist    linhas=4  botoes .track-more=2
  //     historico   linhas=6  botoes .track-more=4
  //
  // O `renderLibrary` (curtidas) tinha `contextmenu` no `row` e NENHUM botao.
  // **Clique-direito nao existe em celular nem em toque** — no Android o menu
  // seria inalcancavel, e com ele o relatorio de fontes, "tocar a seguir",
  // "tocar agora" e "baixar".
  //
  // Sao TRES funcoes desenhando "uma faixa com acoes", e cada uma fazia de um
  // jeito. **E assim que o defeito sobrevive a tres rodadas de correcao.**
  const tres = ['makeTrackRow', 'listaDeFaixas', 'renderLibrary'];
  for (const nome of tres) {
    const corpo = corpoDe(nome);
    assert.match(corpo, /className\s*=\s*"track-more"/,
      `${nome} tem de montar o botao de menu`);
    assert.match(corpo, /openTrackMenu\(/,
      `${nome} tem de abrir o menu`);
  }
});

test('o clique-direito CONTINUA — ele nao foi trocado pelo botao', () => {
  // No desktop, clique-direito e o gesto esperado. Tirar seria trocar um
  // atalho por uma obrigacao de mirar no botao.
  for (const nome of ['makeTrackRow', 'listaDeFaixas', 'renderLibrary']) {
    const corpo = corpoDe(nome);
    assert.match(corpo, /contextmenu/,
      `${nome} tem de manter o clique-direito`);
  }
});

test('o botao so aparece quando ha streamUrl — sem ele nao ha o que fazer', () => {
  // Ha faixa importada sem audio resolvido. Um menu cheio de acoes que nao
  // funcionam e pior que a ausencia do menu.
  for (const nome of ['listaDeFaixas', 'renderLibrary']) {
    const corpo = corpoDe(nome);
    const pos = corpo.indexOf('className = "track-more"');
    const antes = corpo.slice(Math.max(0, pos - 300), pos);
    assert.match(antes, /if\s*\(\s*item\.streamUrl\s*\)/,
      `${nome}: o botao tem de estar sob a guarda de \`item.streamUrl\``);
  }
});

test('a linha da playlist continua com o botao de tocar e o de tirar', () => {
  // A correcao ADICIONA o menu; nao substitui o que ja funcionava.
  const corpo = corpoDe('listaDeFaixas');
  assert.match(corpo, /textContent\s*=\s*"Ouvir"/, 'o "Ouvir" tem de continuar');
  assert.match(corpo, /remover/, 'a opcao de remover tem de continuar');

  const lib = corpoDe('renderLibrary');
  assert.match(lib, /textContent\s*=\s*"Ouvir"/, 'o "Ouvir" da biblioteca continua');
  assert.match(lib, /Remover/, 'o "Remover" da biblioteca continua');
});

test('as duas usam o MESMO `openTrackMenu`, e nao dois menus', () => {
  // Dois menus divergiriam na primeira acao nova — e o cofre ja registrou
  // esse padrao como defeito.
  const total = (fonte.match(/function openTrackMenu\(/g) ?? []).length;
  assert.equal(total, 1, 'so pode haver UMA definicao de openTrackMenu');

  const usos = (fonte.match(/openTrackMenu\(event,/g) ?? []).length;
  assert.ok(usos >= 2,
    `as duas linhas tem de chamar o mesmo openTrackMenu, achou ${usos}`);
});


