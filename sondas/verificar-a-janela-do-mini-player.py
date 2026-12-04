"""A JANELA DO MINI PLAYER - o cenario que faltava nas sondas de tela.

POR QUE ELA EXISTE
=============================================================================
O operador mandou um print de **1903px de largura** com o conteudo do mini player
espremido no meio, e disse:

    "o nosso mini atualmente nem vira mini, vira so mais uma guia"

**A causa:** `setSize` e `setBounds` sao **ignorados pelo gerenciador de janelas do
Windows quando a janela esta MAXIMIZADA.**

    medir-mini-player.py            -> mediu o CSS numa pagina redimensionada
    medir-altura-do-mini-player.py  -> idem
    a do operador                   -> uma janela MAXIMIZADA

> ***O cenario e parte da medicao.***

-----------------------------------------------------------------------------
E ELA NASCEU APROVANDO QUANDO NAO LIA - a correcao mais importante deste arquivo
-----------------------------------------------------------------------------
**A primeira versao deu:**

    `setMinimumSize(420, ?)` ... NAO ACHEI
    `setSize(480, ?)` .......... NAO ACHEI
    >>> O MINI PLAYER ESTA CERTO no `main.mjs`

**Ela nao achou os numeros, e o veredito saiu verde.** *O motivo: eu acabei de
escrever `setMinimumSize(420, 236)` **dentro de um comentario** explicando os
numeros - e a regex casou a primeira ocorrencia, que era a do comentario.*

    > *Documentar o defeito virou o defeito.*
    > **Pela segunda vez nesta sessao** - a primeira foi o `@media` dentro do comentario.

E as duas correcoes:

1. **a regex le o CODIGO, sem os comentarios** - *`sem_comentarios()` antes de procurar;*
2. **e o veredito EXIGE que os dois numeros tenham sido encontrados.**

> ***"Nao consegui ler" nunca e "nao existe".*** *Um teste que nao sabe nao pode dar verde.*
"""

import io
import os
import re
import sys

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAIN = os.path.join(APP, "electron", "main.mjs")
CSS = os.path.join(APP, "styles.css")


def ler(caminho):
    return io.open(caminho, encoding="utf-8", errors="replace").read()


def sem_comentarios(texto):
    """O codigo sem os comentarios - *documentar nao pode virar medir*."""
    texto = re.sub(r"/\*[\s\S]*?\*/", " ", texto)
    return re.sub(r"(?m)^\s*//.*$", " ", texto)


def main():
    print("=" * 78)
    print("  A JANELA DO MINI PLAYER - o cenario que faltava nas sondas de tela")
    print("=" * 78)
    print()

    if not os.path.exists(MAIN):
        print(f"  ERRO: nao achei {MAIN}")
        return 1
    bruto = ler(MAIN)
    codigo = sem_comentarios(bruto)
    css = ler(CSS)

    # -----------------------------------------------------------------------
    # 1. O BLOCO DO MINI PLAYER - no CODIGO, sem os comentarios
    # -----------------------------------------------------------------------
    i = codigo.find('"roquetify:set-mini-player"')
    if i < 0:
        print("  ERRO: nao achei o handler `set-mini-player`.")
        return 1
    bloco = codigo[i : i + 4000]

    # -----------------------------------------------------------------------
    # 2. AS PERGUNTAS SOBRE A JANELA
    # -----------------------------------------------------------------------
    tem_ismax = "isMaximized" in bloco
    tem_desmax = "unmaximize" in bloco
    tem_fullscreen = "setFullScreen(false)" in bloco

    pos_desmax = bloco.find("unmaximize")
    m_min = re.search(r"setMinimumSize\(420,\s*(\d+)\)", bloco)
    # **o `setSize` tem TRES argumentos** - `(480, 276, true)` - e o terceiro e o `animate`
    m_size = re.search(r"setSize\(480,\s*(\d+)", bloco)
    ordem_ok = (
        pos_desmax >= 0
        and m_min is not None
        and m_min.start() > pos_desmax
        and m_size is not None
        and m_size.start() > pos_desmax
    )

    print("  --- 1. o `main.mjs` trata a janela maximizada? ---")
    print(f"    `isMaximized()` antes de encolher .. {'SIM' if tem_ismax else 'NAO'}")
    print(f"    `unmaximize()` ..................... {'SIM' if tem_desmax else 'NAO'}")
    print(f"    `setFullScreen(false)` ............. {'SIM' if tem_fullscreen else 'NAO'}")
    print(f"    a ordem (desmax antes de encolher) . {'OK' if ordem_ok else 'ERRADA ou incompleta'}")
    print()

    # -----------------------------------------------------------------------
    # 3. OS NUMEROS, CONTRA O QUE O CSS PEDE
    # -----------------------------------------------------------------------
    m_capa = re.search(r"body\.is-mini-player \.now-playing img\s*\{[^}]*height:\s*(\d+)px", css)
    capa = int(m_capa.group(1)) if m_capa else None
    precisa = (capa + 64 + 44 + 32) if capa else None

    print("  --- 2. os numeros da janela, contra o que o CSS pede ---")
    if capa is None:
        print("    a capa no CSS ..................... NAO ACHEI")
    else:
        print(f"    a capa no CSS ..................... {capa}px")
        print(f"    o conteudo precisa (capa+transp+ferr+gap) .. {precisa}px")
    if m_min:
        ok_min = precisa is not None and int(m_min.group(1)) >= precisa
        print(f"    o minimo da janela ................. {m_min.group(1)}px   "
              f"{'OK' if ok_min else f'ABAIXO (precisa {precisa})'}")
    else:
        print("    o minimo da janela ................. NAO ACHEI")
    if m_size:
        ok_size = precisa is not None and int(m_size.group(1)) >= precisa
        print(f"    a abertura da janela ............... {m_size.group(1)}px   "
              f"{'OK' if ok_size else f'ABAIXO (precisa {precisa})'}")
    else:
        print("    a abertura da janela ............... NAO ACHEI")
    print()

    # -----------------------------------------------------------------------
    # 4. O VEREDITO - e ele EXIGE ter lido tudo
    # -----------------------------------------------------------------------
    print("=" * 78)
    problemas = []
    nao_li = []

    if not tem_desmax:
        problemas.append("a janela NAO e desmaximizada - o `setSize` sera ignorado se ela estiver maximizada")
    if not tem_ismax:
        problemas.append("nao ha `isMaximized()` - a desmaximizacao seria incondicional")
    if not ordem_ok:
        problemas.append("a desmaximizacao nao vem ANTES de encolher (ou falta um dos numeros)")
    if m_min is None:
        nao_li.append("o `setMinimumSize(420, N)`")
    elif precisa is not None and int(m_min.group(1)) < precisa:
        problemas.append(f"o minimo ({m_min.group(1)}) e menor que o conteudo ({precisa})")
    if m_size is None:
        nao_li.append("o `setSize(480, N, ...)`")
    elif precisa is not None and int(m_size.group(1)) < precisa:
        problemas.append(f"a abertura ({m_size.group(1)}) e menor que o conteudo ({precisa})")
    if capa is None:
        nao_li.append("a altura da capa no `styles.css`")

    # **E O VEREDITO EXIGE TER LIDO.** *Nao ler nao e estar certo.*
    if nao_li:
        print(f">>> A SONDA NAO CONSEGUIU LER: {', '.join(nao_li)}")
        print()
        print("    **E nao ler NAO e estar certo.** *Um teste que nao sabe nao pode")
        print("    dar verde - e a primeira versao desta sonda deu.*")
        print("=" * 78)
        return 2

    if problemas:
        print(f">>> {len(problemas)} PROBLEMA(S) no mini player:")
        for p in problemas:
            print(f"      - {p}")
        print("=" * 78)
        return 1

    print(">>> O MINI PLAYER ESTA CERTO no `main.mjs`: desmaximiza antes de encolher,")
    print("    e a janela cabe o conteudo.")
    print()
    print("    **E lembre: o `main.mjs` carrega UMA VEZ, no boot.** *Feche e reabra o")
    print("    app Electron - editar o arquivo nao muda o processo que ja subiu.*")
    print("=" * 78)
    return 0


if __name__ == "__main__":
    sys.exit(main())
