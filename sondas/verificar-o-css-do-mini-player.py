"""CONSOLIDAR O CSS DO MINI PLAYER - tres blocos espalhados, e o antigo ganhando.

O QUE A MEDICAO ACHOU
=============================================================================
O CSS do mini player existe em **TRES** lugares do `styles.css`:

    L1129  body.is-mini-player .player-dock { ... }        <- o bloco NOVO
    L1146  body.is-mini-player .now-playing { ... }        <- o NOVO
    L1154  body.is-mini-player .now-playing img { calc(100% - 16px) }
    ...
    L1255  body.is-mini-player .now-playing { ... }        <- o ANTIGO (84px)
    L1264  body.is-mini-player .now-playing img { 84px }
    L1282  body.is-mini-player #player-title { 1.05rem }
    ...
    L1419  body.is-mini-player .now-playing { 68px minmax(0,1fr) }   <- o PRIMEIRO
    L1420  body.is-mini-player .now-playing img { 68px }

**Mesma especificidade, e a ORDEM decide.** *O `68px` do L1420 vence o meu
`calc(100% - 16px)` do L1154 - **porque vem depois**.*

> *A minha substituicao trocou um bloco, e os dois outros continuaram.*
> ***E o antigo ganha.***

O QUE ESTA FERRAMENTA FAZ
=============================================================================
1. **lista** todos os blocos `body.is-mini-player`, com a linha e o seletor;
2. **diz quais regras colidem** - mesmo seletor em dois lugares;
3. e deixa o arquivo pronto para a consolidacao: *um bloco, no FIM, e nada antes.*

**E ela nao mexe em nada: ela so mostra.** *A consolidacao e decisao, e nao
automacao - porque apagar o bloco errado apaga comportamento que eu nao medi.*
"""

import io
import os
import re
import sys

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS = os.path.join(APP, "styles.css")


def main():
    s = io.open(CSS, encoding="utf-8", errors="replace").read()
    limpo = re.sub(r"/\*[\s\S]*?\*/", " " * 8, s)  # mantem as posicoes

    print("=" * 78)
    print("  O CSS DO MINI PLAYER - todos os blocos, e onde eles colidem")
    print("=" * 78)
    print()

    # -----------------------------------------------------------------------
    # 1. TODOS OS BLOCOS
    # -----------------------------------------------------------------------
    blocos = []
    for m in re.finditer(r"(?m)^([^{}\n]*is-mini-player[^{}\n]*)\{([^}]*)\}", limpo):
        sel = m.group(1).strip()
        linha = s[: m.start()].count("\n") + 1
        blocos.append({"sel": sel, "linha": linha, "corpo": m.group(2).strip(),
                       "tam": len(m.group(0))})

    print(f"  --- {len(blocos)} bloco(s) com `is-mini-player` ---")
    for b in blocos:
        resumo = b["corpo"].replace("\n", " ")[:62]
        print(f"    L{b['linha']:<5} {b['sel'][:56]:58}")
        print(f"           {resumo}")
    print()

    # e os que estao dentro de @media
    dentro = []
    for m in re.finditer(r"@media([^{]*)\{", limpo):
        ini = m.end()
        prof = 1
        i = ini
        while i < len(limpo) and prof > 0:
            if limpo[i] == "{":
                prof += 1
            elif limpo[i] == "}":
                prof -= 1
            i += 1
        corpo = limpo[ini : i - 1]
        if "is-mini-player" in corpo:
            linha = s[: m.start()].count("\n") + 1
            quantos = len(re.findall(r"is-mini-player", corpo))
            dentro.append((linha, m.group(1).strip(), quantos))

    if dentro:
        print(f"  --- e {len(dentro)} bloco(s) @media com regras de mini player ---")
        for linha, cond, quantos in dentro:
            print(f"    L{linha:<5} @media {cond[:44]:46} {quantos} regra(s)")
        print()

    # -----------------------------------------------------------------------
    # 2. AS COLISOES - o mesmo seletor em dois lugares
    # -----------------------------------------------------------------------
    por_sel = {}
    for b in blocos:
        por_sel.setdefault(b["sel"], []).append(b["linha"])

    colisoes = {k: v for k, v in por_sel.items() if len(v) > 1}
    print(f"  --- COLISOES: {len(colisoes)} seletor(es) declarado(s) mais de uma vez ---")
    for sel, linhas in sorted(colisoes.items(), key=lambda x: x[1][0]):
        print(f"    L{', L'.join(str(l) for l in linhas):<16} {sel[:64]}")
        print(f"        **o ULTIMO vence** - e as regras do primeiro ficam mortas em silencio")
    print()

    # -----------------------------------------------------------------------
    # 3. O VEREDITO
    # -----------------------------------------------------------------------
    print("=" * 78)
    if colisoes:
        print(f">>> {len(colisoes)} COLISAO(OES): o mini player tem duas versoes de CSS,")
        print("    e a ANTIGA vence por vir depois.")
        print()
        print("    **A consolidacao e: um bloco so, no FIM do arquivo, e nada antes.**")
        return 1
    print(f">>> SEM COLISOES: {len(blocos)} bloco(s), cada seletor uma vez.")
    print("=" * 78)
    return 0


if __name__ == "__main__":
    sys.exit(main())
