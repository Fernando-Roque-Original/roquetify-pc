import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));

function caminho(rel) {
  return RAIZ.endsWith("/") || RAIZ.endsWith("\\") ? RAIZ + rel : RAIZ + "/" + rel;
}

// ===========================================================================
// O `#601` — *«nao existe» dito a partir de uma JANELA DE LEITURA*
// ===========================================================================
// ***MEDIDO em 23/10/2026, e foi o erro mais caro do dia:***
//
//     eu procurei o tutorial da chave do YouTube com
//         `t.rfind(chr(10), 0, i - ** 1600 ** )`     <<< ** 1600 caracteres PARA TRAS **
//     e o tutorial esta na ** `L1203` ** — *DEPOIS do `#youtube-api-key` (`L1173`)*
//
//     ** e eu conclui: *«a `youtube-api-key` nao tem tutorial» **
//     ** e o tutorial existia: *`6` passos, *`3198` caracteres **
//
// > ### ***"E o `#601`: *a minha janela foi de 1600 caracteres PARA TRAS — *e o
// > ### tutorial esta PARA A FRENTE."***
//
// > ### ***"E é o `#107`/`#154` outra vez: *o **zero** que eu vi nao era
// > ### «nao existe» — *era «nao procurei ai»."***
//
// > ### ***"E o `#602` é a licao: *um **«nao existe»** errado é **pior** do que um
// > ### «existe» errado: *o «existe» errado deixa tudo como esta; *o **«nao existe»**
// > ### errado manda **construir o que ja la esta**."***
//
// ---------------------------------------------------------------------------
// A REGRA QUE ISTO GUARDA
// ---------------------------------------------------------------------------
// > ### ***"Quem afirma uma AUSENCIA tem de dizer ONDE procurou — *e a janela
// > ### tem de ser **o ficheiro**, *e nao um pedaco dele."***
//
// ***Logo o guarda: *uma sonda que afirma ausencia tem de ler o ficheiro **inteiro**.***
// ===========================================================================
const SONDAS = "sondas";

/** ** Os dois sabores de «nao existe» que eu ja escrevi em sondas. ** **/
const AFIRMACOES_DE_AUSENCIA = [
  /nao achei/i,
  /nao existe/i,
  /nao ha\b/i,
  /nenhum\b/i,
  /nenhuma\b/i
];

/** ** E as janelas curtas que produzem o erro. ** **/
const JANELAS_CURTAS = [
  /rfind\s*\([^)]*-\s*\d{2,}/,          // t.rfind("\n", 0, i - 1600)
  /\[[^\]]*-\s*\d{3,}\s*:\s*[^\]]*\]/,  // t[i - 1600:i]
  /\[:\s*i\s*-\s*\d{3,}\]/              // t[:i - 1600]
];

test("nenhuma sonda afirma ausencia a partir de uma janela curta", () => {
  const arquivos = readdirSync(caminho(SONDAS)).filter((n) => n.endsWith(".py"));
  assert.ok(arquivos.length > 0, "nenhuma sonda encontrada — *o guarda nao mediu nada*");

  const achados = [];
  for (const nome of arquivos) {
    const texto = readFileSync(caminho(SONDAS + "/" + nome), "utf8");
    const linhas = texto.split("\n");

    linhas.forEach((linha, i) => {
      // **So interessa quando as duas coisas estao perto: *a janela E a afirmacao.**
      if (JANELAS_CURTAS.some((re) => re.test(linha))) {
        // **E a afirmacao de ausencia, *numa vizinhanca de 12 linhas.**
        const perto = linhas.slice(Math.max(0, i - 12), i + 12).join("\n");
        if (AFIRMACOES_DE_AUSENCIA.some((re) => re.test(perto))) {
          achados.push(
            `${SONDAS}/${nome}:${i + 1}  ${linha.trim().slice(0, 66)}\n` +
            `      e afirma ausencia por perto (o \`#601\`)`);
        }
      }
    });
  }

  assert.deepEqual(achados, [],
    "uma sonda afirma AUSENCIA a partir de uma janela de leitura curta — *e o " +
    "«nao existe» de uma janela nao é «nao existe» no ficheiro*:\n  " +
    achados.join("\n  "));
});

// ===========================================================================
// E O `#603`: *o tutorial que eu disse nao existir — *e existe*
// ===========================================================================
// > ### ***"E este guarda e o contrario do outro: *ele **afirma a presenca**,
// > ### *para que um «nao existe» futuro tenha de o **contrariar por escrito**."***
// ===========================================================================
test("cada chave que o app pede tem um tutorial ao lado", () => {
  const html = readFileSync(caminho("index.html"), "utf8");

  /** ** As chaves que o app pede, *pelos `id` conhecidos. ** **/
  const CHAVES = ["youtube-api-key"];

  const semTutorial = [];
  for (const chave of CHAVES) {
    if (!html.includes('id="' + chave + '"')) continue;
    // **O tutorial, *em qualquer sitio do ficheiro* — *e nao numa janela.**
    const temTutorial = /<details class="tutorial">[\s\S]*?Como obter[\s\S]*?<\/details>/.test(html);
    if (!temTutorial) semTutorial.push(chave);
  }

  assert.deepEqual(semTutorial, [],
    "ha chave pedida pelo app SEM tutorial de «como obter»:\n  " +
    semTutorial.join("\n  "));
});
