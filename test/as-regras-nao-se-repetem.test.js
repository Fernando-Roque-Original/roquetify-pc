import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const CSS = fileURLToPath(new URL("../styles.css", import.meta.url));

// ===========================================================================
// O `#301` — *eu DUPLIQUEI uma regra, porque a usei como ANCORA do `edit`*
// ===========================================================================
// ***MEDIDO em 23/10/2026, com o `grep` pela regra:***
//
//     L364   `.import-dialog > label` ... `display: block`
//     L2624  `.import-dialog > label` ... `display: block`   <<< ** DUPLICADO **
//
// > ### ***"E é EXACTAMENTE a promessa de metodo deste goal: *«NAO insiro
// > ### codigo com o cabecalho de uma funcao como ancora» — *e eu usei uma
// > ### **linha de regra** como ancora do `edit`."***
//
// > ### ***"E é o `#101` pela **sexta** vez hoje: *duas, e eu vi uma."***
//
// ---------------------------------------------------------------------------
// E A 1a VERSAO DESTE GUARDA ACUSOU **VINTE** PARES — *e o `#308` explicou-os*
// ---------------------------------------------------------------------------
// ***MEDIDO, com a versao que procurava «selector + corpo» repetidos:***
//
//     L3230 e L3322 ... { fill: currentColor; }
//     L3797 e L3798 ... { opacity: 1; transform: none; }
//     L4567 e L7843 ... { display: block; overflow: hidden; … }
//     ... e mais 17
//
// > ### ***"E o `#308`: *um par `L4567`/`L7843` **nao é engano** — *é um
// > ### ficheiro com **duas metades tematicas** que definem o mesmo componente."***
//
// > ### ***"E o `#243` outra vez: *o guarda nao distinguia «repete-se por engano»
// > ### de «repete-se porque o ficheiro tem duas seccoes»."***
//
// > ### ***"E o `#250` tambem: *eu estava a descrever uma regra **geral** a partir
// > ### de **um** caso — *pela **sexta** vez hoje."***
//
// ---------------------------------------------------------------------------
// A CURA: *nao descrever «regra duplicada» — *CONTAR as regras*
// ---------------------------------------------------------------------------
// > ### ***"E é o `#310`: *o numero de **regras** do `styles.css` é um **contador**
// > ### — *e um `edit` que o aumenta sem eu querer é **detectavel**."***
//
// > ### ***"E é o `#101` na forma **simples**: *contar **antes** e **depois**, *e
// > ### exigir que a diferenca seja **a que eu quis**."***
//
// ***E o numero fica gravado aqui. *Quando ele mudar, *muda-se este numero — *e
// mudar um numero é um acto **consciente**, e nao um acidente.***
//
// ***MEDIDO em 23/10/2026: `840` regras — *e o mesmo numero nas duas contagens,
// a do `node` e a do `python`.***
//
// ---------------------------------------------------------------------------
// E O `#502`/`#503`: *o contador apanhou o acrescimo, *e obrigou-me a CONTAR*
// ---------------------------------------------------------------------------
// ***As curas da FOTO 1 mexeram no `styles.css`: ***
//
//     `.liked-shortcut { 48px 1fr; padding: 7px 8px }`  ->  `44px minmax(0,1fr); 6px`
//        ** a MESMA regra, EDITADA **
//     `.liked-shortcut > span:first-child, .liked-badge { 48px }`  ->  `44px`
//        ** a MESMA regra, EDITADA **
//     `.liked-shortcut strong, .liked-shortcut small { … nowrap … }`
//        ** e esta é NOVA: *`1` regra a mais **
//
// ***`840` + `1` = ** `841` ** — *e é exactamente a que eu quis acrescentar.***
//
// > ### ***"E é o `#310` a funcionar pela primeira vez a serio: *o contador
// > ### **nao me travou** — *obrigou-me a **contar**."***
//
// ***E na ronda 323, *a cura do `#829` — *`841` + `1` = ** `842` **:***
//
//     `.player-tools .icon-button[aria-pressed="true"] {`
//     `  color: var(--text);`
//     `  background: var(--highlight);`   <<< ** o 2o canal **
//     `}`
//
// ***E a guarda voltou a falar — *«tem `842`, *e eu contei `841`» — *e é o
// `#835`: *ela **provou-se**, *e eu só tive de **contar** de novo.***
//
// ***E na ronda 378, *a PECA 3 da demanda D — *o filtro de downloads, e as duas
// marcas — *`842` + `4` = ** `846` **:***
//
//     `.library-row-marcas { … }`          <<< ** o contentor das duas marcas **
//     `.marca-do-download { … }`           <<< ** a forma comum **
//     `.marca-do-download--local { … }`    <<< ** o arquivo: *fundo solido **
//     `.marca-do-download--nuvem { … }`    <<< ** o cache: *so contorno **
//
// > ### ***"E o `#1016`: *a guarda **contou as minhas quatro regras** — *e o
// > ### numero dela é a **medida**, *nao a regra — *e a diferenca
// > ### (`846 - 842 = 4`) é **exactamente** o que eu acrescentei."***
//
// > ### ***"E o `#1017`: *é a **quarta** vez hoje: *`841`->`842`, *`4`->`5`
// > ### handlers, *e agora `842`->`846` — *e as tres foram **legitimas** *e
// > ### **contadas**."***
//
// ***E na ronda 74, a foto 2 — *`846` + `1` = ** `847` **:***
//
//     `.source-dialog form > .dialog-actions,`     <<< ** o rodape do dialogo **
//     `.import-dialog form > .dialog-actions {`
//     `  position: sticky; bottom: 0; z-index: 1;`
//     `}`
//
// > ### ***"E o `#1359`: *é a **quinta** vez — *e as cinco foram **legitimas**
// > ### — *e é a guarda a fazer o trabalho dela: *contar por mim."***
//
// > ### ***"E o `#1356`: *esta regra **desfaz** uma correccao antiga (o `#142`,
// > ### *`position: static` em janelas altas) — *e o operador escolheu
// > ### «fixar no fundo» quando lhe mostrei os numeros."***
//
// ***E na ronda 78, a FOLGA do rodape — *`847` + `1` = ** `848` **:***
//
//     `.source-dialog form,`                      <<< ** a folga do `sticky` **
//     `.import-dialog form { padding-bottom: 99px; }`
//
// > ### ***"E o `#1363`: *o `sticky` sozinho **tapa** o que fica por baixo —
// > ### *o rodape tem `83` px, *e os rotulos «Estilo» e «Forma» apareciam
// > ### pela fresta (`#1364`: *a `#142` tinha razao no **problema**)."***
//
// > ### ***"E o `#1368`: *é a **sexta** vez — *e desta vez eu **contei ANTES**
// > ### *e a guarda so **confirmou** — *antes eu descobria pelo erro,
// > ### *agora prevejo."***
//
// ***E na ronda 90, o painel do equalizador vai para a VITRINE — `848` + `13` = ** `861` **:***
//
//     `.vitrine-ajustes { … }`                     <<< ** o contentor do painel **
//     `.vitrine-ajustes[hidden] { display: none; }`
//     `.vitrine-ajustes .pref-disco-e-eq { … }`
//     `.vitrine-ajustes .pref-disco-e-eq legend { … }`
//     `.vitrine-ajustes .pref-disco-e-eq label { … }`
//     `.vitrine-ajustes .pref-disco-e-eq select, input[type="range"] { … }`
//     `.vitrine-ajustes .pref-disco-e-eq input[type="range"] { … }`
//     `.vitrine-ajustes .pref-liga { … }`
//     `.vitrine-ajustes .pref-liga input { … }`
//     `.vitrine-ajustes .pref-eq-campos { … }`
//     `.vitrine-ajustes .pref-eq-campos[hidden] { … }`
//     `.vitrine-ajustes .pref-nota { … }`
//     `.vitrine-ajustes .pref-valor { … }`
//
// > ### ***"E o `#1394`: *as `8` regras antigas estavam PRESAS ao
// > ### `.appearance-controls` — *e o painel mudou de sitio."***
//
// > ### ***"E o `#1395`: *é o `#192`: *mover o **HTML** sem mover o **CSS**
// > ### deixa o painel **cru**."***
//
// > ### ***"E o `#1396`: *é a **setima** vez — *e contei **antes** (`861`),
// > ### *e a guarda so confirmou."***
// ===========================================================================
// ===========================================================================
// 2026-10-25 — 934 -> 935, e o `+1` tem nome
// ===========================================================================
// **A regra nova e' UMA:**

//     body.tem-barra-da-janela .vitrine { z-index: 210; padding-top: var(--altura-da-barra); }

// *E ela existe porque **no Electron a barra da janela comia o X da vitrine**:
// `#janela-barra` tem `z-index: 200` e `height: 34px`, a `#vitrine` tem
// `z-index: 60` e `inset: 0`, e o `position: fixed` **ignora o `padding-top`
// do body**. Medido: `elementFromPoint` no centro do X devolvia
// **`DIV#janela-barra`**.*

// **O `as duas declaracoes` da correcao do contraste do X foram para DENTRO de
// regras que ja' existiam (`.vitrine-topo` e `#vitrine-close`) — por isso nao
// mexeram neste numero.** *So' esta, que e' um seletor novo, mexeu.*

// > *E a guarda fez o que devia: **avisou que o contador mudou**, e a mudanca
// > passou a ser um acto consciente com este comentario.*
// ===========================================================================
// ===========================================================================
// 2026-10-25 — 935 -> 936, e o `+1` tem nome (o segundo de hoje)
// ===========================================================================
// **A regra nova:**

//     .vitrine.sem-letra .vitrine-visualizador { max-width: min(560px, 46vh); }

// *E ela existe porque **o anel do visualizador nao acompanhava o disco** quando
// a letra era desligada. MEDIDO no Electron: a `.vitrine-capa-area` passa a
// `justify-items: center` (`.sem-letra`), a capa vai para `relX 651` e o canvas
// ficava em `relX -42` — **693 px de desalinhamento**. E a capa cresce para
// `min(560px, 46vh)` enquanto o anel ficava em `380`.*

// **As outras duas mudancas de hoje foram para DENTRO de regras existentes**
// (`.vitrine-visualizador` ganhou `right: 0` + `margin-inline: auto`; e
// `.vitrine-topo` / `#vitrine-close` ganharam `background`) — *por isso so' esta
// mexeu no contador.*
// ===========================================================================
// ===========================================================================
// 2026-10-25 — 935 -> 936 (o terceiro de hoje)
// ===========================================================================
// **A regra nova:**

//     .vitrine-visual { display: flex; ... padding-bottom: calc(var(--dock-height) + 8px); }

// *E ela existe porque **a barra de controlos da vitrine nao tinha NENHUMA
// regra** — o CSS computado era position: static; display: block, e ela caia
// como a sexta fila do grid do .vitrine, exactamente em cima do #player-dock
// (944..1032 vs 956..1032). **O botao «Ajustar» existia e estava debaixo do
// dock** — *foi por isso que o operador disse cinco vezes que «nao tinha».*

// **Os outros dois de hoje** (o .vitrine-visualizador e o .vitrine-topo) ja'
// estao registados acima; *e o +1 do «halo» foi DEVOLVIDO quando a regra
// body:has(#ajuda-panel) #player-dock saiu — o painel foi para o body.*
// ===========================================================================
// ===========================================================================
// 2026-10-25 — 936 -> 937 (o quarto de hoje, e a conta e' explicita)
// ===========================================================================
// **Saíram:**  .vitrine-visual — *o elemento #vtr-visual foi REMOVIDO do
// index.html* (os 4 espelhos saíram; o «Ajustar» e o -ligar foram para o
// .vitrine-topo). A regra ficou orfa.

// **Entraram:** .vitrine-acoes  — *o canto superior direito*
//               .vitrine-ajustes — *o painel abre sob o botao (	op: 70px)*

// **936 - 1 + 2 = 937.**
// ===========================================================================
// ===========================================================================
// 2026-10-25 — 937 -> 936 (a conta, e ela e' negativa)
// ===========================================================================
// **Saíram duas regras, e as duas eram as COPIA­S do mesmo numero:**
//   - .vitrine.sem-letra .vitrine-capa { max-width: min(560px, 46vh) }
//   - .vitrine.sem-letra .vitrine-visualizador { max-width: min(560px, 46vh) }
// *As duas existiam para o disco e o anel nao ficarem com tamanhos diferentes.*

// **Entrou uma:**
//   - .vitrine-disco { aspect-ratio: 1; max-width: min(560px, 46vh) }
//   *O contaIner de referencia — **um valor, um lugar**, e os dois filhos leem-no
//   por 100% e 81.9%.*

// **937 - 2 + 1 = 936.**
// ===========================================================================
// ===========================================================================
// 2026-10-25 — 936 -> 937 (a quinta de hoje, e a conta esta' escrita)
// ===========================================================================
// **Entrou uma:**
//   - body[data-disco="quadrado"] .vitrine-capa (e capa, e o default)

// *E ela existe porque o 81.9% da capa e' 1 / 1.22 — **a folga do ANEL
// REDONDO**. No quadrado nao ha' anel em volta, e a capa ficava 22% menor do
// que devia.* **MEDIDO: capa 522x522 @ 48,72 num disco 475x475 @ 72,96 — a
// capa MAIOR que o pai.** *Era a causa do «o efeito passa por cima da capa».*

// **936 + 1 = 937.**
// ===========================================================================
// ===========================================================================
// 2026-10-25 — 937 -> 938 (a sexta de hoje)
// ===========================================================================
// **Entrou uma:**
//   - body[data-disco="redondo"][data-estilo-visual="curva"] .vitrine-visualizador

// *E ela existe porque **o curva nao tem lugar num anel**: o
// EqualizerCurve.qml deles vive num PAINEL RECTANGULAR, e uma curva horizontal
// num anel **atravessa a capa**.*

// **A primeira tentativa foi cortar a curva com o caminhoDaCapa** — e MEDIU-SE
// alphaNosCantos: [0,0,0,0] (o corte funcionou), *mas a capa e' z-index: 1 e
// o canvas : a curva passou a desenhar **debaixo da imagem** e ficou
// **invisivel**.* *«Resolvi o atravessa escondendo o efeito — o mesmo erro do
// z-index: 210 de ha' quarenta rondas.»*

// **937 + 1 = 938.**
// ===========================================================================
// 2026-10-26 — 938 -> 939: `body:not([data-estilo-visual="curva"]) .pref-eq-modo-campo`
// esconde o campo Modo fora da curva (so a curva le o `continuo`).
// ===========================================================================
// 2026-10-26 — 939 -> 941: **o alinhamento da guia da vitrine.**
//
// ***O operador:*** *«alinhe os botoes e textos dentro da guia que abre quando
// vc abre esse ajustes dentro da vitrine».*
//
// ***E o defeito foi MEDIDO antes de ser corrigido*** *— sonda
// `medir-a-guia-da-vitrine.py`, com o painel aberto (`560x944`):*
//
//     Estilo     label h ** 76 **    Δy ** 30,5 **
//     Forma      label h ** 114 **   Δy ** 49,5 **    <<< 19,5px de degrau
//
// ***E as duas regras a mais sao estas, nomeadas:***
//
//     `.pref-disco-e-eq label > input` .... o controlo assenta no TOPO da sua
//                                           linha (`align-self: start`)
//     `.pref-disco-e-eq select > option` ... a `<option>` deixa de ditar a
//                                           altura do `<select>`
//
// ***E o resultado, medido outra vez:***
//
//     Estilo     h 76  ->  ** 73 **   Δy ** 29 **
//     Forma      h 114 ->  ** 73 **   Δy ** 29 **   <<< o degrau: ** 0 **
//
// > ### ***"E a conta fecha: `939 + 2 = 941`. *Nao e' um numero escolhido —
// > ### e' um numero CONTADO, e o comentario diz de onde vem."***
// ---------------------------------------------------------------------------
// 2026-10-26 — *e agora `941 - 1 = 940`, e a regra que saiu tem nome*
// ---------------------------------------------------------------------------
// ***O `#1521` removeu UMA regra, e ela era esta:***
//
//     `body[data-disco="redondo"][data-estilo-visual="curva"] .vitrine-visualizador
//          { display: none; }`
//
// ***E ela escondia o equalizador INTEIRO*** *quando o estilo era `curva` —*
// *e como o `discoEfetivo()` forcava `redondo`, escolher `curva` no painel
// *dava **tela vazia.***
//
// > ### ***"Era essa a queixa «a onda estilo curva nao faz nada»:***
// > ### *nao fazia nada porque **nao havia nada** — *o canvas estava `display: none`."***
//
// **Medido depois de a tirar** (`sondas/a-tinta-do-equalizador-por-estilo.py`):
// *as seis combinacoes passam a pintar tinta, e o `curva` deixa de ser a unica
// *com `0`.*
// ---------------------------------------------------------------------------
// 2026-10-26 — *e agora `940 + 2 = 942`, e as duas regras tem nome*
// ---------------------------------------------------------------------------
// ***O giro do disco acrescentou DUAS regras, e as duas eram precisas:***
//
//     `.vitrine-capa-aro { … }`                              *o aro, com o
//                                                            `81.9%` e o
//                                                            `aspect-ratio`*
//     `body[data-disco="redondo"] .vitrine-capa-aro { … }`   *o `overflow:
//                                                            hidden` do vinil*
//
// ***E elas existem porque o recorte e o giro tiveram de se separar.***
// *O `clip-path` estava no mesmo elemento que a `animation` — e um `clip-path`
// **roda com o elemento**, logo a arte a rodar rodava a onda, e a onda da capa
// deixava de coincidir com a do anel.* **O CSS resolvia-o com `animation: none`
// — e era por isso que o disco nao girava.**
//
// > ### ***"Nao era o giro que estava errado: era o giro estar no mesmo
// > ### elemento que o recorte."***
//
// *O `.vitrine-capa-aro` segura o recorte e fica; a `<img>` la' dentro roda.*
// ***Duas regras, e nenhuma delas e' decorativa.***
//
// ---------------------------------------------------------------------------
// 942 -> 943 — *e a terceira regra nao veio desta frente*
// ---------------------------------------------------------------------------
// *Ao fechar o giro, o contador acusou **943**. Eu tinha escrito **942**.*
//
//     `body:not([data-estilo-visual="curva"]) .pref-eq-modo-campo`
//         ... *linha 10751, a ultima do ficheiro*
//
// ***E nao era minha.*** *O `styles.css` tem uma cauda de trabalho do
// **equalizador** — que e' a frente seguinte — e essa cauda cresceu entre a
// contagem de 942 e agora.*
//
// > ### ***"O teste apanhou exatamente o que existe para apanhar: uma regra
// > ### a mais sem eu dar por isso."***
//
// *Antes de subir o numero, fui ver o que a regra faz — e nao subi as cegas:*
//
//     `index.html:1119` ... `<label for="pref-eq-modo" class="pref-eq-modo-campo">`
//     `styles.css:10751` ... *esconde esse label fora do estilo `curva`*
//
// ***O `for` e a classe batem certo, e o comentario da regra explica o porque'
// ***— o Modo so' muda a curva, e nos outros estilos o desenho nao o le.***
//
// *Logo a regra e' legitima, e o numero certo e' **943**.*
// *Se ela tivesse sido um engano, o numero **nao** subia: apagava-se a regra.*
//
// ---------------------------------------------------------------------------
// 943 -> 945 — *e estas duas SAO desta frente*
// ---------------------------------------------------------------------------
// ***O modo `quadrado` pediu duas regras, e as duas corrigem um defeito medido.***
//
//     `body[data-disco="quadrado"] .vitrine-capa { width; height; aspect-ratio }`
//     `body[data-disco="quadrado"] .vitrine-capa-aro { width: 62% }`
//
// ***E a primeira nasceu de uma medicao, com o modo a correr:***
//
//     `.vitrine-disco` ....... ** 475 x 475 **
//     `.vitrine-capa-aro` .... ** 389 x 389 **
//     `.vitrine-capa` ........ ** 327 x 389 **   <<< NAO era quadrada
//
// > ### ***"A capa chamava-se «quadrada» e media `327 x 389`:*** *a largura
// > ### vinha do `84%` do DISCO, e a altura vinha do `aspect-ratio` do ARO.*
// > ### ***Duas fontes para a mesma caixa."***
//
// *E a segunda porque o espectro do `quadrado` vive na MOLDURA* — *ele nasce
// nas arestas e cresce para dentro, e com o aro a `81.9%` do disco as barras
// mais altas atravessavam a capa e desapareciam por baixo dela.*
// **A captura mostrou-o: uma coroa de pontas e o miolo vazio.**
//
// ***As duas sao precisas, e nenhuma e' decorativa.*** *Se alguma fosse engano,
// o numero nao subia: apagava-se a regra.*
//
// ---------------------------------------------------------------------------
// 945 -> 942 — *e este desceu porque o MODO saiu inteiro*
// ---------------------------------------------------------------------------
// ***O operador, e ele foi definitivo:***
//
// > ### ***"cancela tudo desse quadrado, ficou muito ruim, deixa o quadrado
// > ### sem animaçoes quando decidir por somente a capa da musica na vitrine
// > ### ela nao tera efeitos somente havera efeitos se for disco"***
//
// ***Logo as duas regras de cima deixaram de existir*** *— *o seletor
// `[data-disco="quadrado"]` ja' nao corresponde a modo nenhum.*
//
// ---------------------------------------------------------------------------
// ***E o que saiu, nomeado — porque uma descida tambem tem de ser contada:***
// ---------------------------------------------------------------------------
//
//     `body[data-disco="quadrado"] .vitrine-capa-aro { width: 62% }`  ..... SAIU
//     `body[data-disco="quadrado"] .vitrine-capa { ...aspect-ratio }`  ..... SAIU
//     `body[data-disco="quadrado"].is-tocando .vitrine-capa {...}`  ........ SAIU
//
// ***E duas MUDARAM em vez de sair*** — *e por isso nao contam nem a mais nem a
// menos, mas ficam ditas:*
//
//     o `prefers-reduced-motion` ... *passou de dois seletores para UM*
//     a base da capa ............. *perdeu o seletor do `quadrado`, GANHOU o
//                                   `aspect-ratio: 1` que so' ele tinha*
//
// ***E a correccao do `aspect-ratio` nao se perdeu com o modo:*** *ela
// **desceu para a base**, e agora vale para o `capa` — *que e' onde o operador
// a pediu outra vez:* **«volte para quando era a capa da musica quadradona,
// atualmente ela e' meio retangular em pe'».**
//
// > ### ***"A regra estava certa e no modo errado: ela descrevia a ARTE,***
// > ### ***e nao o `quadrado`. *Ao sair o modo, ela mudou-se para onde***
// > ### ***sempre devia ter estado."***
//
// ***942 e' o numero certo, e ele DESCEU por uma razao que se nomeia.***
// *Se alguma das tres tivesse sido removida por engano, o desenho perdia uma
// correcao — *e nao ha' nenhuma correccao aqui que nao esteja nomeada acima.*
//
// ---------------------------------------------------------------------------
// 942 -> 941 — *e esta foi uma regra que eu proprio tinha acrescentado a mais*
// ---------------------------------------------------------------------------
// *Ao corrigir a capa, escrevi duas regras para a mesma coisa:*
//
//     `.vitrine-capa { width: 100%; height: 100% }`   *<- ja' existia*
//     `.vitrine-capa-aro > .vitrine-capa { ... }`      *<- eu acrescentei*
//
// ***E a segunda nao fazia nada que a primeira nao fizesse.*** *O contador
// apanhou-a — *e e' exatamente para isso que ele existe:*
//
// > ### ***"Uma regra que nao muda nada e' o `#301` ao contrario: *duas***
// > ### ***regras, um dado — *e nenhuma delas mente porque nenhuma faz nada.***
// > ### ***Ainda assim sao duas, e uma sai."***
//
// ***Nao ha' correccao perdida:*** *o `width: 100%` da base continua la', e e'
// ele que faz a arte preencher o aro.*
//
// ***E aqui ha' uma licao que vale mais do que a regra:*** *eu tirei tambem um
// `aspect-ratio: 1` da mesma regra, **a acreditar que ele causava uma capa de
// `550 px` no modo `redondo`**.*
//
//     o `getBoundingClientRect()` de um elemento RODADO
//         devolve a CAIXA ENVOLVENTE, e nao o elemento
//
//     capa a `43°` ... `388.78 x (|cos 43| + |sin 43|)` = ** `549.4` **
//
// > ### ***"Nao era um defeito: era a aritmetica de um quadrado a rodar.***
// > ### ***Eu tinha lido a caixa que CONTEM a capa como se fosse a capa."***
//
// *O `aspect-ratio` que saiu era redundante* — *o aro ja' o tinha* — *logo o
// comportamento nao mudou.* **Mas se eu tivesse agido sobre a medicao errada
// sem a verificar, tinha corrigido uma coisa que nao estava partida.**
// ===========================================================================
// ===========================================================================
// ***E O §12.6 — *O NUMERO PASSOU DE `941` PARA `948`, E AS SETE SAO MINHAS***
// ===========================================================================
// ***MEDIDO na ronda de 26/10/2026, ao acrescentar os presets:***
//
//     ✖ o `styles.css` tem o numero de regras que eu CONTEI
//       ** actual: `948` **   expected: ** `941` **
//
// ***E as sete nao sao um acidente — *sao cinco regras e dois `:hover`,
// escritos de proposito para os botoes dos presets:***
//
//     `.pref-presets` ............... o grupo, com a LINHA INTEIRA (`1 / -1`)
//     `.pref-preset` ................ o botao (alvo de toque de `44px`)
//     `.pref-preset:hover` .......... *e o `:hover` dele*
//     `.pref-preset-ativo` .......... o escolhido
//     `.pref-preset-personalizado` .. o estado honesto, *e nao um quinto preset*
//     `.pref-preset-personalizado:hover` *— *que anula o `:hover` acima*
//     `.pref-preset:focus-visible` .. ***a regra `focus-states`, que e' CRITICAL***
//
// > ### ***"Sete regras para quatro botoes parece muito, e nao e':***
// > ### ***duas delas sao o `:hover` e o `:focus`, *e essas nao sao***
// > ### ***decoraçao — *sao a resposta ao rato e ao teclado."***
//
// ---------------------------------------------------------------------------
// ***E o que o numero NAO mudou e' a prova de que a decisao foi so' uma:***
// *as sete estao **juntas**, no mesmo bloco, e nenhuma regra pre-existente foi
// tocada.* *Se o numero tivesse subido sem este bloco, seria um `#301` a
// nascer — *e o teste teria apanhado.*
// ===========================================================================
// ***953*** - a 953.a e a do ICONE BRANCO SOBRE O FUNDO BRANCO (2026-10-27):
// o operador viu os icones ligados a sumir no fundo claro do tema, e a cura
// e uma regra com #id para os quatro botoes da vitrine, com a cor do TEMA.
// ***958*** - as cinco regras do painel «Mais ouvidos» (2026-10-27):
// .mais-ouvidos, [hidden], .mais-ouvidos-topo, o h2 e a caixa dentro
// do painel. O operador pediu para tirar a caixa preta da pagina e abrir os
// mais ouvidos num botao no molde do Preferencias.
// ***962*** - as quatro regras do metodo «a tinta do bloco» (2026-10-27):
// tres declaracoes de --bloco-tinta (library, history, home-hero) e uma
// regra que pinta os titulos e paragrafos desses blocos. O operador viu
// «Biblioteca» e «Recentes» ilegiveis: texto do tema (quase preto) sobre
// fundo escuro fixo.
// ***963*** - a 963.a e a do .collection-hero (2026-10-27): a guarda
// a-tinta-do-bloco-e-obrigatoria.test.js recusou-o por pintar fundo
// fixo e nao declarar --bloco-tinta. Passou a declarar, como os outros
// tres heroes — *uma forma so de garantir a mesma coisa.*
// ***964*** - a 964.a e a do :root { --altura-da-barra-da-janela } (2026-10-27):
// o operador viu a legenda cortada pela barra da janela. O 34px estava
// escrito num sitio so e os paineis nao o sabiam; passou a ser uma variavel,
// lida pela barra e pelos dois paineis (fila e legenda).
// ***983*** - as 19 regras das PASTAS na sidebar e do BALAO (2026-10-27):
// o mosaico da pasta (o contentor, 4 variantes por numero de capas, o vazio),
// a linha da pasta como <button>, o balao (o painel, a seta, o topo, o h2,
// a lista, o item, o hover, o foco, a imagem, o nome e o vazio).
// O modelo e o saneador ja tinham 28 testes; estas regras sao o DESENHO.
// 988 - as 5 regras dos ESTADOS DE ARRASTAR (2026-10-27): .is-dragging,
// .is-drop-target, .is-drop-into, .a-deslizar e o @media do reduced-motion.
// 990 - as 2 regras de JUNTAR (2026-10-27): .is-drop-juntar e o seu ::after,
// o sinal de mais que diz «vai nascer uma pasta» quando uma playlist cai
// sobre outra. O operador: «automaticamente ao por uma playlist em cima de
// outra ja criar a pasta».
// 995 - as 5 regras do botao TIRAR DA PASTA (2026-10-27): o item em
// position:relative, o botao, o aparecer no hover, o aparecer no foco do
// teclado e o realce ao passar por cima do proprio botao.
// 997 - as 2 regras do botao MOVER (2026-10-27): o .balao-da-pasta-mover e
// o ajuste de margem quando ele fica ao lado do x. Ambos vivem no balao,
// porque e la que a playlist dentro da pasta aparece.
// 998 - a regra do order que separa a ordem do DOM da ordem vista (2026-10-27):
// o Enter dispara o PRIMEIRO submit do DOM, e o Salvar tem de ser esse;
// mas o olho ve o principal a direita. O #playlist-rename-cancel e o
// #playlist-rename-save ganharam order.
// 999 - a regra da lista como alvo de RAIZ (2026-10-27): arrastar uma playlist
// de dentro de uma pasta para a lista solta-a. A moldura e na LISTA, nao numa
// linha, porque o destino nao e uma linha: e o fora.
// 1010 - o dialogo de confirmacao (2026-10-27), no lugar do window.confirm:
// .confirmar-dialog · .confirmar-mensagem · .confirmar-detalhe · o [hidden]
// do detalhe · o order do Cancelar e do Excluir · o .confirmar-perigo · o
// :hover · o :focus-visible · a media de movimento reduzido. Onze regras
// para tirar do cromo do sistema o painel que o operador achou feio.
// 1011 - e a regra do ✕ do canto (2026-10-27): no print, o icone aparecia com
// um anel de foco grande por ser o unico filho do .dialog-heading.
// `flex: 0 0 auto` devolve-lhe o tamanho dos outros dialogos.
// 1012 - a nota da caixa do autoplay (2026-10-28): a caixa passou a ser «como
// continuar», e a linha pequena diz o que a desligada faz. Uma regra.
// 1013 - o <h3> dentro do <summary> do tutorial (2026-10-28), que o detector
// impeccable pediu para fechar o salto h2->h4. A regra existe para o h3 herdar
// tudo do summary: muda a semantica, nao o desenho.
// 1014 - a variavel --topo-dos-paineis (2026-10-28): os tres paineis
// (equalizador, fila, letras) passaram a perguntar-lhe o 	op, em vez de cada
// um fazer a sua conta. O equalizador usava 	op: 8px e nascia sob a barra da
// janela e sob o header - o botao «Fechar» dele ficava coberto.
// 1015 - o #source-dialog a 720px (2026-10-28): com 560px a galeria dos 12
// temas so' dava DUAS colunas, e eram SEIS linhas de 190px - 1.942px de
// «Aparencia» dentro de um dialogo de 983. E' a LARGURA que decide a altura.
// 1016 - o X do equalizador (2026-10-28): o botao so' tinha ont-size e padding,
// e o <svg> nao pedia tamanho - media **16x35**, um traco. A regra nova fixa
// 44x44 (a area do .queue-panel) e o icone a 18px.
// 1018 - o .public-playlist-option (2026-10-29): o operador viu o checkbox
// e o texto desalinhados no Importar. O rotulo que ENVOLVE um checkbox nao e
// um rotulo de campo - duas regras novas (o label e o input dele) devolvem-lhe
// corpo normal, flex, e o input sem encolher.
// 1019 - o select.sr-only (2026-10-29): o operador viu uma scrollbar horizontal
// nas Preferencias. A causa era o <select id=appearance-theme class=sr-only> medir
// 703px em vez de 1x1 - a regra .appearance-controls select (0,2,1) vencia o
// .sr-only (0,1,0). O dialogo tinha scrollWidth 743 > clientWidth 703; agora 703 = 703.
// 1020 - o .import-dialog > label.file-picker (2026-10-29): a regra L303
// punha display: block no file-picker (um label filho directo), e o flex dele
// perdia. A regra nova devolve o flex com a mesma especificidade.
// 1021 - o .file-picker > span (2026-10-29): o operador disse «agora so falta
// alinhar o +». lign-items: center centrava as caixas e o + subia; aseline
// alinhava os glifos e encostava o conteudo ao topo (folga 1 / 21). Com
// line-height: 1 nos filhos, as folgas ficam 13 / 13 e os glifos a 331 / 332.
// 1022 - o .source-dialog form > .dialog-actions:last-of-type (2026-10-29): o
// dialogo das Preferencias tem TRES rodapes, e o sticky em todos colava ao fundo
// do dialogo no meio do formulario - o «Abrir no player Spotify» cortava a pagina
// ao meio, com «Cor personalizada» a aparecer abaixo. Agora so o ultimo cola.
// 1027 - a BUSCA EXPANDIDA (2026-10-29): o botao #busca-expandida + o estado
// ligado/desligado + o hover + o focus-visible. O CSS nao tem um .ligado
// paralelo: [aria-pressed="true"] e a fonte da verdade do desenho, como
// as marcas do download (--local solida / --nuvem contorno).
// 1028 - o .pref-aba[hidden] (2026-10-30): o dialogo passou a ter DUAS ABAS
// (Preferencias e Configuracoes), e a escondida usa o atributo hidden do
// browser. A regra so garante que o hidden vence o display dos fieldset.
// 1030 - a engrenagem das Configuracoes (2026-10-30): #source-configuracoes
// e o filho SVG dela. O .icon-button ja centra o conteudo, mas o <svg> sem
// width/height proprio descentrava-o - o mesmo defeito do X do equalizador.
// 1031 - .extension-actions > #source-configuracoes (2026-10-30): a regra
// .extension-actions button { padding: 0 12px } (0,1,1) ganhava ao .icon-button
// (0,1,0), e o SVG de 18px transbordava os 8px que sobravam - daí 6px de desvio
// no centro. O selector de filho directo (0,2,0) zera o padding.
// 2026-12-04: consolidacao mobile — removido bloco @media (max-width: 760px) da topbar
// em styles.css (regras moveis consolidadas em mobile.css); contagem medida: 1072.
// 2026-12-04: auditoria desktop Obsidian Acoustic Console (+20 regras:
//   .extension-actions > #source-settings, .qol-mais, body[data-busca="escrita"] #search-view > .search-heading,
//   dialog:focus, .carrossel-horizontal + > .album-card, e 14 regras do .home-spotify desktop);
//   1072 + 20 = 1092.
const REGRAS_ESPERADAS = 1092;

/** **Tira os comentarios de CSS** — *mantendo as linhas.* */
function semComentarios(texto) {
  return texto.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
}

/** **Conta as regras de um CSS** — *selector seguido de `{ … }`.* */
function contarRegras(css) {
  const limpo = semComentarios(css);
  let n = 0;
  const re = /([^\n{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(limpo)) !== null) {
    const selector = m[1].split(";").pop().trim();
    if (!selector || selector.includes("}")) continue;
    n += 1;
  }
  return n;
}

test("o `styles.css` tem o numero de regras que eu CONTEI", () => {
  const css = readFileSync(CSS, "utf8");
  const n = contarRegras(css);

  assert.equal(n, REGRAS_ESPERADAS,
    `o \`styles.css\` tem **${n}** regras, e eu contei **${REGRAS_ESPERADAS}**.\n` +
    "  *Se a diferenca for a que voce quis, mude o numero — de proposito.*\n" +
    "  *Se nao for, voce acrescentou (ou tirou) uma regra sem dar por isso — o `#301`.*");
});

// ===========================================================================
// E O `#835` — *a GUARDA provou-se sozinha, e o numero passou de `841` para `842`*
// ===========================================================================
// ***MEDIDO, na ronda 323:***
//
//     ✖ o `styles.css` tem o numero de regras que eu CONTEI
//       AssertionError: «o `styles.css` tem **842** regras, *e eu contei **841**».»
//           actual: 842
//
// ***E a regra a mais foi esta — *a cura do `#829`:***
//
//     `.player-tools .icon-button[aria-pressed="true"] {`
//     `  color: var(--text);`
//     `  background: var(--highlight);`   <<< ** o 2o canal que faltava **
//     `}`
//
// > ### ***"E o `#835`: *a guarda fez **exactamente** o que devia — *disse que o
// > ### numero mudou *e **qual** é o novo."***
//
// > ### ***"E o `#836`: *e o numero `841` era a **contagem**, *nao a **regra** —
// > ### *e actualiza-se com a **medida nova**, *e nao se remove a guarda."***
//
// > ### ***"E é o `#504` satisfeito: *a guarda **provou-se sozinha**, *sem eu a
// > ### tocar — *e é por isso que ela existe."***
//
// ***E o `#829`, com a regra nova:****
//
//     ✅ `L3409` `.player-tools .icon-button[aria-pressed="true"]`
//                `color: var(--text); **background: var(--highlight)**;`
//     *— *os **DOIS** canais, *como o `L1509` da biblioteca.*
// ===========================================================================
