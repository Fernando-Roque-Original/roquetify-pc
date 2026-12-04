// language: JavaScript
//
// O PONTO CEGO DA MEDICAO — o que o filtro de visibilidade descarta
// ---------------------------------------------------------------------------
// O comentario do CSS registra o defeito:
//
//     "O QUE ESCONDEU ISTO ATE AGORA: `#player-dock` nasce com `display: none`
//      e so aparece quando ha faixa tocando. Com o dock oculto,
//      `getBoundingClientRect` devolve 0x0 — e a sonda mediu 6 alvos pequenos
//      e NAO VIU estes dois, porque 0x0 nao entra em nenhuma lista."
//
// **A causa esta na sonda de UX:**
//
//     const visivel = (el) => {
//       const s = getComputedStyle(el);
//       if (s.display === 'none' || ...) return false;
//       const r = el.getBoundingClientRect();
//       return r.width > 0 && r.height > 0;      // <- 0x0 sai da lista AQUI
//     };
//
// > **O filtro e CORRETO — um elemento invisivel nao tem alvo. Mas ele cria um
// > PONTO CEGO: o que descarta nao aparece em relatorio nenhum.**
//
// ---------------------------------------------------------------------------
// E A CORRECAO NAO E TIRAR O FILTRO
// ---------------------------------------------------------------------------
// Tirar o filtro produziria dezenas de falsos positivos: menu fechado, dialogo
// escondido, painel colapsado — todos com botoes legitimos fora da tela.
//
// **A correcao e CONTAR o que foi descartado, e separar por MOTIVO:**
//
//     display: none        -> esperado (menu fechado, painel colapsado)
//     rect 0x0 com display != none -> **o caso do dock: existe, ocupa zero**
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. a sonda de UX continua filtrando por visibilidade (ela deve);
// 2. **existe uma sonda que mede o ponto cego** — e ela conta o que a outra
//    descarta;
// 3. a sonda de UX nao foi "consertada" removendo o filtro (o que geraria
//    falsos positivos em serie).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('a sonda de UX filtra por visibilidade — e deve continuar', async () => {
  // **Nao se corrige um ponto cego removendo o filtro.** O filtro esta certo:
  // um elemento com `display: none` nao tem alvo de toque.
  const fonte = await readFile(join(APP, 'sondas', 'medir-ux-checklist.js'), 'utf8');

  assert.match(fonte, /const visivel = /,
    'a sonda de UX perdeu o filtro de visibilidade — ela vai encher de falso positivo');
  assert.match(fonte, /r\.width > 0 && r\.height > 0/,
    'o filtro de rect zerado saiu — sem ele a sonda mede o que nao esta na tela');
});

test('existe uma sonda que MEDE o ponto cego', async () => {
  // O ponto cego so deixa de ser cego quando alguem o CONTA.
  const sonda = join(APP, 'sondas', 'medir-o-ponto-cego-da-ux.py');
  const existe = await stat(sonda).then((s) => s.isFile(), () => false);

  assert.ok(existe,
    'falta `sondas/medir-o-ponto-cego-da-ux.py` — sem ela, o que o filtro descarta nao aparece em relatorio nenhum');

  const fonte = await readFile(sonda, 'utf8');

  // Ela tem de separar os motivos — `display: none` e `rect 0x0` sao coisas
  // diferentes: a primeira e esperada, a segunda e o caso do dock.
  assert.match(fonte, /rectZerado|rect 0x0/i,
    'a sonda nao separa o rect zerado');
  assert.match(fonte, /displayNone|display: none/i,
    'a sonda nao separa o `display: none` — os dois motivos tem pesos diferentes');
});

test('o comentario do `0x0` no CSS continua', async () => {
  // =======================================================================
  // A MEMORIA DO DEFEITO
  // =======================================================================
  // Sem esse comentario, alguem mede de novo, ve 6 alvos, e conclui que esta
  // tudo certo. **Ele e a unica coisa que impede a repeticao.**
  const css = await readFile(join(APP, 'styles.css'), 'utf8');

  assert.match(css, /0x0/,
    'o comentario do `0x0` saiu — a proxima medicao repete o erro do dock oculto');
  // O texto real, medido: *"a sonda de UX do cofre mediu 6 alvos pequenos e
  // **nao viu / estes dois**"* — quebrado em duas linhas pelo CSS.
  //
  // **A minha primeira versao procurava a frase numa linha so** — e o
  // comentario tem largura de 78 colunas. *Procurar uma frase por regex nao
  // atravessa a quebra de linha a menos que se peca.*
  assert.match(css, /nao viu\s+[\s\S]{0,20}?estes dois|nao viu estes dois/i,
    'a explicacao de QUANTOS a sonda deixou de ver saiu — ela e a prova do ponto cego');
});

test('o dock so aparece com sessao — e a sonda tem de saber disso', async () => {
  // =======================================================================
  // COMO MEDIR UM ELEMENTO QUE NASCE ESCONDIDO
  // =======================================================================
  // O dock nasce com `display: none` e so aparece quando ha faixa tocando.
  // **MEDIDO nesta sessao:** semear a sessao NAO basta — ela e restaurada, e o
  // `hidden` continua. **O app o remove em `playerDock.hidden = false`.**
  //
  // > *Para medir um elemento escondido, e preciso primeiro entende-lo visivel
  // > do jeito que o app o torna visivel.*
  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');

  const ocorrencias = (app.match(/playerDock\.hidden = false/g) ?? []).length;
  assert.ok(ocorrencias >= 2,
    `o dock e mostrado em ${ocorrencias} lugar(es) — a sonda precisa dos dois caminhos`);

  // E o atributo que o controla fica no HTML.
  const html = await readFile(join(APP, 'index.html'), 'utf8');
  assert.match(html, /id="player-dock"[^>]*\shidden/,
    'o dock deixou de nascer escondido — se mudou, a sonda que o mostra precisa mudar junto');
});
