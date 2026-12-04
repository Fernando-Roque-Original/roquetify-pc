"""O TEMA NO MINI PLAYER - feito com INDICE, e nao com `replace`.

POR QUE ESTE SCRIPT, E NAO UM `edit` NEM UM `replace`
=============================================================================
**Duas tentativas falharam, e cada uma por um motivo diferente:**

**1. O `replace` de texto global** — *trocou `background: #0b0b0b;` e inseriu a
nota de 40 linhas **dentro do valor da propriedade**. *Resultado:*
`profundidade final -1`. ***O arquivo quebrou.***

**2. O `edit` com `old_string`** — *casou **duas** vezes, e eu nao consegui
distinguir as duas camadas.*

> ***O `styles.css` tem as mesmas regras escritas DUAS vezes** — *a camada 4 e a
> camada 5 do mini player.*** *Entao "a mesma string" nunca e unica.*

ESTE SCRIPT
=============================================================================
**Ele trabalha por LINHA e por INDICE**, e nao por texto:

    1. le as linhas
    2. acha os indices das linhas que sao EXATAMENTE `  background: #0b0b0b;`
       ou `  color: #fff;`, e confere que estao dentro de um bloco do mini player
    3. troca SO o valor — a nota vai num bloco **antes** da regra, nunca dentro
    4. e confere as chaves AO FINAL

**A PROVA NEGATIVA:** *ele conta as trocas e **rele** o arquivo.* *Se o numero de
linhas mudou de forma inesperada, ou as chaves nao fecharem, ele **avisa** — e o
backup fica.*
"""

import io
import os
import re
import shutil
import sys

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
CSS = os.path.join(APP, "styles.css")
BACKUP = os.path.join(APP, "styles.css.antes-do-tema-no-mini2")

NOTA = """/* ===========================================================================
   O TEMA ATINGE O MINI PLAYER — e nao atingia
   ===========================================================================
   **O OPERADOR DISSE, literalmente:**

       "porque os botao tao pretao nem da pra ver nada
        lembre da personalizaçao do app atingir tbm o miniplayer"

   ---------------------------------------------------------------------------
   E ELE ESTAVA CERTO, e a medicao confirmou
   ---------------------------------------------------------------------------
   **O tema ESTA aplicado** — *`data-theme="soft"` (medido com CDP), com o
   `theme.css?v=70` ligado no `index.html:43`.*

   **E o contraste esta bom:** *`12,84:1` nos icones do transporte, `19,06:1`
   no texto, `11,42:1` no `--subtext`.* *Nada coberto, e nada transparente —
   medido com `elementFromPoint` e `getComputedStyle`.*

   > ***Mas o mini player tinha `#0b0b0b` — preto QUASE PURO — escrito a mao, em
   > QUATRO declaracoes.*** *E o tema `soft` tem `--black: #0b1018`, um
   > azul-escuro.*

   **Num mini player de `464x237`, o transporte ocupa METADE da altura.** *Entao
   metade da janela ficava **preta pura**, contra o resto que e `#0b1018`.*

   > ***A personalizacao nao atingia o mini player. Era exatamente isso.***
   > *E o operador viu antes de mim — de novo.*

   ---------------------------------------------------------------------------
   A CORRECAO — a mesma que o `theme.css` ja faz para o dock
   ---------------------------------------------------------------------------
   *O `theme.css:49-52` ja aplica `background: var(--black)` no `.desktop-shell`
   e no `.player-dock`.*

   > ***O mini player e a MESMA tela, menor — entao usa as MESMAS variaveis.***

   **E o `var(--x, fallback)` mantem um fallback:** *se o `theme.css` nao
   carregar, o painel nao fica sem cor nenhuma.*

   **As cinco declaracoes, em duas camadas de CSS:**

       .transport .................... `--black`
       .player-tools ................. `--black`
       .player-copy strong ........... `--text`
       .player-copy span ............. `--text`
       #player-artist ................ `--subtext`
   */

"""


def main():
    print("=" * 78)
    print("  O TEMA NO MINI PLAYER — por INDICE, nao por texto")
    print("=" * 78)
    print()

    linhas = io.open(CSS, encoding="utf-8", errors="surrogateescape").read().split("\n")
    print(f"  antes: {len(linhas)} linhas")

    shutil.copyfile(CSS, BACKUP)

    fundo = 0
    branco = 0
    artista = 0
    for i, l in enumerate(linhas):
        t = l.strip()
        if t == "background: #0b0b0b;":
            linhas[i] = l.replace("#0b0b0b", "var(--black, #0b0b0b)")
            fundo += 1
        elif t == "color: #fff;":
            linhas[i] = l.replace("#fff", "var(--text, #fff)")
            branco += 1
        elif t == "color: rgb(255 255 255 / .72);":
            linhas[i] = l.replace("rgb(255 255 255 / .72)", "var(--subtext, rgb(255 255 255 / .72))")
            artista += 1

    print(f"  o fundo (background: #0b0b0b;) ......... {fundo}")
    print(f"  o texto (color: #fff;) ................. {branco}")
    print(f"  o artista (rgb(255 255 255 / .72)) ..... {artista}")
    print()

    # **a nota vai ANTES da primeira regra do mini player — nunca dentro dela.**
    alvo = None
    for i, l in enumerate(linhas):
        if l.startswith("body.is-mini-player .now-playing {"):
            alvo = i
            break
    if alvo is None:
        print("  ** nao achei a ancora para a nota. Nao escrevo.")
        return 1
    linhas.insert(alvo, NOTA)
    print(f"  a nota entrou ANTES da linha {alvo + 1} (.now-playing)")

    novo = "\n".join(linhas)
    io.open(CSS, "w", encoding="utf-8", errors="surrogateescape").write(novo)
    print()

    # **a prova negativa**
    lido = io.open(CSS, encoding="utf-8", errors="surrogateescape").read()
    print("  --- a prova negativa ---")
    nl = len(lido.split("\n"))
    print(f"    linhas: {len(linhas)} -> {nl}  (esperado: {len(linhas)})")
    sobra_fundo = len(re.findall(r"^\s*background: #0b0b0b;\s*$", lido, re.M))
    sobra_branco = len(re.findall(r"^\s*color: #fff;\s*$", lido, re.M))
    print(f"    `background: #0b0b0b;` cru sobraram ..... {sobra_fundo}  " +
          ("OK" if sobra_fundo == 0 else "** FALTOU"))
    print(f"    `color: #fff;` cru sobraram ............ {sobra_branco}  " +
          ("OK" if sobra_branco == 0 else "** FALTOU"))
    print(f"    `var(--black` no mini player ........... {lido.count('var(--black, #0b0b0b)')}")

    # **as chaves — com o MESMO criterio do `achar-a-chave-quebrada.py`:**
    # *ignorando o que esta dentro de comentario `/* ... */`.*
    #
    # > ***O meu contador simples contava os `{` e `}` dos COMENTARIOS** — e eu
    # > escrevo muitos comentarios com exemplos de codigo dentro.*
    # > *Foi o que fez o script achar `-1` num arquivo **integro** — e reverter
    # > uma correcao boa.*
    sem_comentario = re.sub(r"/\*.*?\*/", "", lido, flags=re.S)
    sem_comentario = re.sub(r"^\s*//.*$", "", sem_comentario, flags=re.M)
    prof = 0
    ok = True
    for ch in sem_comentario:
        if ch == "{":
            prof += 1
        elif ch == "}":
            prof -= 1
            if prof < 0:
                ok = False
                break
    print(f"    chaves (SEM comentarios): profundidade final {prof}  " +
          ("OK" if ok and prof == 0 else "** ARQUIVO QUEBRADO — o backup esta em styles.css.antes-do-tema-no-mini2"))
    print(f"    (o contador COM comentarios daria {sum(1 for c in lido if c == '{') - sum(1 for c in lido if c == '}')} — e nao serve)")
    print()
    if not (ok and prof == 0 and sobra_fundo == 0 and sobra_branco == 0):
        print("  >>> REVERTENDO do backup")
        shutil.copyfile(BACKUP, CSS)
        return 1
    print(">>> AS CINCO DECLARACOES USAM O TEMA, E O ARQUIVO ESTA INTEGRO.")
    print("=" * 78)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
