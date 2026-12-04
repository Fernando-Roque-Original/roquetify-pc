import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));

// ===========================================================================
// O `#108` — *a barra de progresso, e as DUAS camadas que a pintam*
// ===========================================================================
// ***O operador, na decima lista, com a imagem 7:***
//
// > ### ***"cade a barra de quanto am usica ja foi so tem o ponto aquela cor
// > ### de carregamento que tinha antes nao ta aqui"***
//
// ---------------------------------------------------------------------------
// E A CAUSA ERA UMA CORRECCAO QUE SO EXISTIA NUM MOTOR
// ---------------------------------------------------------------------------
//     FIREFOX .... `::-moz-range-progress { background: var(--brand) }`  ** tem **
//     WEBKIT ..... `::-webkit-slider-progress` ** NAO EXISTE **
//
// > ### ***"Logo no Chrome e no Electron a faixa era `var(--soft)` **uniforme**,
// > ### *e so o polegar marcava a posicao — *exactamente o que ele descreve."***
//
// ---------------------------------------------------------------------------
// E A RESPOSTA VEIO DO `swiftify` — `qml/components/SeekBar.qml`
// ---------------------------------------------------------------------------
//     property real progress: root.shownFraction
//     property color activeColor: scheme.primary
//
// > ### ***"La o preenchimento NAO e uma pseudo-classe: *e uma **fraccao
// > ### pintada**."***
//
// ***Logo, no WebKit, a faixa pinta-se com um `linear-gradient` que para em
// `var(--progresso)`** — *e o `app.js` escreve essa variavel.*
// ===========================================================================

/** **Tira os comentarios, MANTENDO as linhas** — *para o numero nao mentir.* */
function semComentarios(texto) {
  return texto
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/^[ \t]*\/\/.*$/gm, (m) => m.replace(/[^\n]/g, " "));
}

test("a faixa do WebKit tem a fraccao no `background` (o `#108`)", () => {
  // =========================================================================
  // E OS COMENTARIOS SAEM ANTES DE OLHAR — *o `#125` outra vez*
  // =========================================================================
  // ***A 1a versao deste guarda REPROVOU — *e o defeito era o meu proprio
  // comentario, que **cita** o `::-moz-range-progress` e o `var(--brand)`
  // enquanto explica o defeito.***
  //
  // > ### ***"E e a TERCEIRA vez hoje: *um guarda que le os comentarios mede o
  // > ### que eu **escrevi sobre** o codigo."***
  //
  // ***Logo a `semComentarios()` vem primeiro.***
  // =========================================================================
  const css = semComentarios(readFileSync(join(RAIZ, "styles.css"), "utf8"));
  const regra = css.match(
    /#player-progress::-webkit-slider-runnable-track\s*\{[^}]*\}/,
  );
  assert.ok(regra, "a regra da faixa do WebKit saiu do `styles.css`");

  // **1. A fracção e ela que pinta a faixa** - *o `--progresso` escrito pelo `app.js`.*
  assert.match(regra[0], /var\(--progresso/,
    "a faixa do WebKit perdeu o `var(--progresso)` — *e no Chrome a barra volta a ser " +
    "cinza uniforme, com so o polegar a marcar a posicao*");

  // **2. E ela tem de ser um GRADIENTE** - *nao um `background` de cor lisa.*
  assert.match(regra[0], /linear-gradient/,
    "a faixa do WebKit deixou de ser um gradiente — *nao ha como pintar uma fraccao " +
    "com uma cor lisa*");

  // **3. E as DUAS cores aparecem** - *a marca (o que tocou) e o `soft` (o que falta).*
  assert.match(regra[0], /var\(--brand/, "a parte tocada perdeu a cor da marca");
  assert.match(regra[0], /var\(--soft/, "a parte que falta perdeu a cor da faixa");
});

test("e no Firefox o preenchimento continua a existir", () => {
  // ***O Firefox TEM a pseudo-classe*** - *e mexer no `track` sem mexer no
  // `progress` deixaria a barra certa no Chrome e **errada** no Firefox.*
  const css = readFileSync(join(RAIZ, "styles.css"), "utf8");
  const prog = css.match(/#player-progress::-moz-range-progress\s*\{[^}]*\}/);
  assert.ok(prog, "a regra `::-moz-range-progress` saiu — *e o Firefox perde o preenchimento*");
  assert.match(prog[0], /var\(--brand/,
    "o preenchimento do Firefox deixou de usar a cor da marca");
});

test("ha UMA funcao que escreve o valor, e NENHUMA escrita direta", () => {
  // =========================================================================
  // E SÃO **SETE** SITIOS QUE ESCREVIAM O `value` — *medido com o `grep`*
  // =========================================================================
  //     `playerProgress.value = ` ....... ** 7 ocorrencias **
  //
  // > ### ***"Logo escrever o `--progresso` ao lado de **cada uma** seria a
  // > ### sexta vez que eu corrijo uma, e esqueço as outras."***
  //
  // ***CORRIGIDO com uma funcao `definirProgresso`, que escreve o `value` **e**
  // o `--progresso`** — *e as sete passam por ela.*
  // =========================================================================
  const app = semComentarios(readFileSync(join(RAIZ, "src", "app.js"), "utf8"));

  // **1. A funcao existe** - *e escreve as duas coisas.*
  const fn = app.match(/function definirProgresso\(valor\)\s*\{[\s\S]*?\n\}/);
  assert.ok(fn, "a funcao `definirProgresso` saiu do `app.js`");
  assert.match(fn[0], /playerProgress\.value\s*=/, "ela deixou de escrever o `value`");
  assert.match(fn[0], /setProperty\(\s*["']--progresso["']/,
    "ela deixou de escrever o `--progresso` — *e a barra do Chrome perde a fraccao*");

  // =========================================================================
  // **2. E ninguem escreve o `value` por fora dela** — *e a PROPRIA funcao conta*
  // =========================================================================
  // ***A 1a versao procurou `playerProgress.value =` em TODO o ficheiro, *e
  // acusou a linha **de dentro da funcao** — *que e exactamente onde ela DEVE
  // estar.***
  //
  // > ### ***"Logo a funcao sai do texto antes da procura: *e o ramo dela que
  // > ### nao conta como escrita externa."***
  //
  // ***E a funcao tem de ter **exactamente uma** escrita** — *nem zero, nem duas.*
  // =========================================================================
  assert.equal((fn[0].match(/playerProgress\.value\s*=/g) ?? []).length, 1,
    "a `definirProgresso` tem de escrever o `value` uma vez — *e so uma*");

  const soChamadas = app.replace(fn[0], "");
  const fora = [...soChamadas.matchAll(/playerProgress\.value\s*=[^\n]*/g)]
    .map((m) => m[0].trim());
  assert.deepEqual(fora, [],
    "ha uma escrita DIRETA do `playerProgress.value` FORA da `definirProgresso` — " +
    "*e ela nao atualiza o `--progresso`, *logo a barra do Chrome fica com a fraccao errada*");

  // =========================================================================
  // **3. E as SEIS passam pela funcao** - *o numero tem de continuar a bater.*
  // =========================================================================
  // ***2026-10-28 — eram SETE, e o `ponytail` cortou uma.***
  //
  // *O `timeupdate` tinha **dois** blocos que escreviam os mesmos quatro nos do
  // dock — *o segundo (`app.js:8321-8328`, ja' apagado) repetia*
  // *`playerCurrent`, `playerDuration`, `definirProgresso` e o `aria-valuetext`
  // com o **mesmo valor** e a **mesma** condicao que o primeiro.*
  //
  // > ### ***«Republicava os mesmos atributos ~4 vezes por segundo, para sempre.»***
  //
  // ***Logo a contagem desce de 8 para 7*** *(a declaracao + **seis** escritas).*
  // *E se voltar a descer, e' porque alguem apagou um sitio que fazia falta.*
  // =========================================================================
  const chamadas = (app.match(/definirProgresso\(/g) ?? []).length;
  assert.ok(chamadas >= 7,
    `so ha ${chamadas - 1} chamadas a \`definirProgresso\` — *e eram **seis** escritas*`);
});
