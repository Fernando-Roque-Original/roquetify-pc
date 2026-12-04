"""AS CORES FIXAS DO MINI PLAYER - o tema passa a atingi-lo.

O QUE O OPERADOR DISSE, literal
=============================================================================
    "porque os botao tao pretao nem da pra ver nada
     lembre da personalizaçao do app atingir tbm o miniplayer"

O QUE A MEDICAO ACHOU
=============================================================================
**O tema ESTA aplicado** — *`data-theme="soft"`, e o `theme.css?v=70` esta ligado
no `index.html:43`.*

**E o contraste esta bom:** *`12,84:1` nos icones, `19,06:1` no texto.*

> ***Mas o mini player tem `#0b0b0b` — preto QUASE PURO — escrito a mao, DUAS
> vezes.*** *E o tema `soft` tem `--black: #0b1018`, um azul-escuro.*

**Num mini player de `464x237`, o transporte ocupa METADE da altura.** *Entao
metade da janela fica **preta pura**, contra o resto que e `#0b1018`.*

> ***A personalizacao nao atingia o mini player — e era literalmente isso.***

AS OCORRENCIAS (medidas pelo `grep`)
=============================================================================
    L1207  color: #fff                                    (a 4a camada)
    L1211  #player-artist ... rgb(255 255 255 / .72)
    L1222  background: #0b0b0b                            <<< o transporte
    L1258  background: #0b0b0b                            <<< o player-tools
    L2722  color: #fff                                    (a 5a camada)
    L2726  #player-artist ... rgb(255 255 255 / .72)
    L2737  background: #0b0b0b                            <<< repetido
    L2774  background: #0b0b0b                            <<< repetido

**A PROVA NEGATIVA:** *ele confere, depois de escrever, que **nao sobrou nenhum
`#0b0b0b`** no arquivo — *e imprime quantos sobraram.*
"""

import io
import os
import shutil
import sys

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
CSS = os.path.join(APP, "styles.css")

NOTA = """  /* =========================================================================
   * AS VARIAVEIS DO TEMA, e nao preto fixo
   * =========================================================================
   * **O QUE ESTAVA AQUI:** `background: #0b0b0b;` — *preto QUASE PURO, escrito
   * a mao, em QUATRO declaracoes.*
   *
   * **E o operador disse, literalmente:**
   *
   *     "porque os botao tao pretao nem da pra ver nada
   *      lembre da personalizaçao do app atingir tbm o miniplayer"
   *
   * -------------------------------------------------------------------------
   * E ELE ESTAVA CERTO, e a medicao confirmou
   * -------------------------------------------------------------------------
   * **O tema ESTA aplicado** — *`data-theme="soft"`, com `theme.css?v=70` no
   * `index.html:43`.* *E o contraste esta bom: `12,84:1` nos icones.*
   *
   * > ***Mas o mini player **ignorava** o tema: `#0b0b0b` e preto puro, e o
   * > tema `soft` tem `--black: #0b1018` — um azul-escuro.***
   *
   * **E num mini player de `464x237`, o transporte ocupa METADE da altura** —
   * *entao metade da janela ficava preta pura, contra o resto azul-escuro.*
   *
   * ***A personalizacao nao atingia o mini player. Era exatamente isso.***
   *
   * -------------------------------------------------------------------------
   * A CORRECAO — a mesma que o `theme.css` ja faz para o dock
   * -------------------------------------------------------------------------
   * *O `theme.css:49-52` ja aplica `background: var(--black)` no
   * `.desktop-shell` e no `.player-dock`.*
   *
   * > ***O mini player e a MESMA tela, menor — e agora usa as MESMAS variaveis.***
   */
"""


def trocar(caminho, pares, rotulo):
    s = io.open(caminho, encoding="utf-8", errors="surrogateescape").read()
    n = 0
    for errado, certo in pares:
        q = s.count(errado)
        if q:
            s = s.replace(errado, certo)
            n += q
    io.open(caminho, "w", encoding="utf-8", errors="surrogateescape").write(s)
    print(f"  {rotulo}: {n} ocorrencia(s) trocada(s)")
    return n


def main():
    print("=" * 78)
    print("  AS CORES FIXAS DO MINI PLAYER — o tema passa a atingi-lo")
    print("=" * 78)
    print()

    antes = io.open(CSS, encoding="utf-8", errors="surrogateescape").read()
    print(f"  antes: #0b0b0b aparece {antes.count('#0b0b0b')}x  "
          f"| #fff aparece {antes.count('color: #fff;')}x")
    print()

    shutil.copyfile(CSS, os.path.join(APP, "styles.css.antes-do-tema-no-mini"))

    # **1. o fundo: o tema manda.** *`--black` e o que o `theme.css` usa no dock.*
    n1 = trocar(CSS, [("background: #0b0b0b;", "background: var(--black, #0b0b0b);" + "\n" + NOTA)],
                "o fundo do transporte e do player-tools")

    # **2. o texto: `--text` no lugar do `#fff` cru.**
    n2 = trocar(CSS, [("color: #fff;\n", "color: var(--text, #fff);\n")], "o titulo")
    n3 = trocar(CSS, [("color: rgb(255 255 255 / .72);", "color: var(--subtext, rgb(255 255 255 / .72));")],
                "o artista")

    print()
    depois = io.open(CSS, encoding="utf-8", errors="surrogateescape").read()
    print("  --- a prova negativa ---")
    sobra_cor = depois.count("background: #0b0b0b;")
    sobra_branco = depois.count("color: #fff;")
    print(f"    `background: #0b0b0b;` sobraram ......... {sobra_cor}  " +
          ("OK" if sobra_cor == 0 else "** FALTOU"))
    print(f"    `color: #fff;` sobraram ................ {sobra_branco}  " +
          ("OK" if sobra_branco == 0 else "** FALTOU"))
    print(f"    usam `var(--black` .................... {depois.count('var(--black')}")
    print(f"    usam `var(--text` ..................... {depois.count('var(--text')}")
    print(f"    usam `var(--subtext` .................. {depois.count('var(--subtext')}")
    print()

    # **e as chaves**
    prof = 0
    ok = True
    profundidade_max = 0
    for ch in depois:
        if ch == "{":
            prof += 1
            profundidade_max = max(profundidade_max, prof)
        elif ch == "}":
            prof -= 1
            if prof < 0:
                ok = False
                break
    print(f"    chaves: profundidade final {prof}  {'' if ok and prof == 0 else '** VERIFICAR'}")
    print()
    print("=" * 78)
    return 0 if (sobra_cor == 0 and prof == 0) else 1


if __name__ == "__main__":
    raise SystemExit(main())
