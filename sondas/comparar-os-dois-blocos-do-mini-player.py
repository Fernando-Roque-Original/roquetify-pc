"""OS DOIS BLOCOS DO MINI PLAYER - o que cada um declara, e quem VENCE.

POR QUE ESTE SCRIPT EXISTE
=============================================================================
**O script de apagar recusou cortar** - *ele esperava dois `body.is-mini-player {`
em linha propria e achou um, porque o de `L1055` esta **tudo numa linha**.*

> *E ainda bem que ele recusou: eu ia apagar o bloco errado.*

O QUE ELE RESPONDE
=============================================================================
Para CADA propriedade declarada nos dois blocos:

    propriedade | valor no bloco A (L1055) | valor no bloco B (L2414) | quem vence

*Vence o **ultimo** que declarar, na mesma especificidade - e os dois tem a
MESMA especificidade (`body.is-mini-player`, um tipo + uma classe).*

**A PROVA NEGATIVA:** *ele compara o `min-width`, o `align-content` e o
`justify-items` - os tres que eu apontei como culpados - e diz se o bloco B os
**sobrescreve** ou se eles **ficam de pe**.*
"""

import io
import os
import re

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
CSS = os.path.join(APP, "styles.css")


def sem_comentarios(s):
    """Espacos no lugar do conteudo de comentarios - preservando os offsets."""
    saida = list(s)
    i, n = 0, len(s)
    while i < n:
        if s.startswith("/*", i):
            j = s.find("*/", i + 2)
            j = n if j < 0 else j + 2
            for k in range(i, j):
                if saida[k] != "\n":
                    saida[k] = " "
            i = j
        else:
            i += 1
    return "".join(saida)


def blocos_de(limpo, seletor):
    """Todos os `seletor { ... }` do arquivo, com a linha e o corpo."""
    achados = []
    for m in re.finditer(re.escape(seletor) + r"\s*\{", limpo):
        ini = m.end() - 1
        prof = 0
        fim = None
        for c in re.finditer(r"[{}]", limpo[ini:]):
            prof += 1 if c.group(0) == "{" else -1
            if prof == 0:
                fim = ini + c.end()
                break
        if fim:
            achados.append({
                "linha": limpo[:m.start()].count("\n") + 1,
                "ini": m.start(),
                "fim": fim,
                "corpo": limpo[ini + 1:fim - 1],
            })
    return achados


def declaracoes(corpo):
    """As `propriedade: valor` de um corpo de bloco, na ordem."""
    d = {}
    for m in re.finditer(r"([a-z-]+)\s*:\s*([^;]+);", corpo):
        d[m.group(1)] = m.group(2).strip()
    return d


def main():
    bruto = io.open(CSS, encoding="utf-8", errors="surrogateescape").read()
    limpo = sem_comentarios(bruto)

    print("=" * 78)
    print("  OS DOIS BLOCOS DO MINI PLAYER - o que cada um declara")
    print("=" * 78)
    print()

    # -----------------------------------------------------------------------
    # 1. O bloco `body.is-mini-player` - nos dois formatos
    # -----------------------------------------------------------------------
    # **A primeira busca exige `{` no fim da linha (o formato do B).**
    # **A segunda aceita `{ ... }` na mesma linha (o formato do A).**
    por_linha = blocos_de(limpo, "body.is-mini-player")
    print(f"  blocos `body.is-mini-player` (com `{{` em qualquer posicao): {len(por_linha)}")
    for i, b in enumerate(por_linha, 1):
        linha = bruto.split("\n")[b["linha"] - 1].strip()
        print(f"    #{i} linha {b['linha']:>5}  | {linha[:80]}")
    print()

    if len(por_linha) < 2:
        print("  ** menos de dois. Nao concluo.")
        return 1

    a, b_ = por_linha[0], por_linha[1]
    da, db = declaracoes(a["corpo"]), declaracoes(b_["corpo"])

    print(f"  --- as declaracoes, lado a lado ---")
    print(f"  {'propriedade':18} {'A (L' + str(a['linha']) + ')':26} {'B (L' + str(b_['linha']) + ')':26} vence")
    todas = list(dict.fromkeys(list(da) + list(db)))
    for p in todas:
        va, vb = da.get(p, "-"), db.get(p, "-")
        # **a ultima declaracao vence** - e B vem depois de A no arquivo
        vence = "B" if p in db else "A"
        if va != "-" and vb == "-":
            vence = "A (so ele declara)"
        elif va == "-" and vb != "-":
            vence = "B (so ele declara)"
        print(f"  {p:18} {va[:24]:26} {vb[:24]:26} {vence}")
    print()

    # -----------------------------------------------------------------------
    # 2. AS PROPRIEDADES QUE EU APONTEI - elas tem par?
    # -----------------------------------------------------------------------
    print("  --- as tres que eu apontei como culpadas ---")
    for p in ("min-width", "align-content", "justify-items"):
        va, vb = da.get(p), db.get(p)
        if va is not None and vb is not None:
            estado = f"A={va}  B={vb}  -> ** B vence (vem depois) **"
        elif va is not None:
            estado = f"A={va}  B=NAO DECLARA  -> ** A FICA DE PE **"
        elif vb is not None:
            estado = f"A=NAO DECLARA  B={vb}"
        else:
            estado = "nenhum dos dois"
        print(f"    {p:16} {estado}")
    print()

    # -----------------------------------------------------------------------
    # 3. E OS SELETORES FILHOS - quantas vezes cada um aparece?
    # -----------------------------------------------------------------------
    print("  --- os seletores filhos: quantas vezes cada um e declarado ---")
    for sel in ("body.is-mini-player .player-dock",
                "body.is-mini-player .now-playing",
                "body.is-mini-player .now-playing img",
                "body.is-mini-player .player-copy",
                "body.is-mini-player .timeline",
                "body.is-mini-player .transport",
                "body.is-mini-player .player-tools"):
        n = len(re.findall(re.escape(sel) + r"\s*[,{]", limpo))
        linhas = [limpo[:m.start()].count("\n") + 1
                  for m in re.finditer(re.escape(sel) + r"\s*[,{]", limpo)]
        marca = "  <<< DUPLICADO" if n > 1 else ""
        print(f"    {sel:44} {n}x  {linhas}{marca}")
    print()

    print("=" * 78)
    print("  *quando B nao declara a propriedade, A FICA DE PE - e e o caso do*")
    print("  *`align-content` e do `justify-items`, se so A os tiver.*")
    print("=" * 78)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
