"""SUBIR O `?v=` LENDO O NUMERO ATUAL - e nunca escrevendo a mao.

O ERRO QUE ISTO CORRIGE
=============================================================================
O script anterior tinha os numeros ESCRITOS:

    SUBIR = [("app.js", "88", "89"), ("playlists.mjs", "73", "74")]

**Rodei duas vezes.** *Na segunda, ele tentou subir `88->89` de novo (ja estava),
e `73->74` de novo (ja estava) — e o `playlists.mjs`, que eu acabei de EDITAR,
ficou em `74`, que era a versao do arquivo ANTERIOR.*

> *O script nao sabia em que versao o arquivo estava, e eu tambem nao.*
> **Numeros escritos a mao num script que muda numeros e a mesma familia de
> defeito que este projeto passou o dia inteiro consertando.**

O QUE ESTE FAZ
=============================================================================
1. **LE** o `?v=` atual de cada recurso, em todos os arquivos que o citam;
2. **confere que ele e o MESMO em todos** — *se nao for, para e avisa;*
3. **sobe um**;
4. **escreve** em todos;
5. **rele** e confirma.

**A PROVA NEGATIVA:** *se os arquivos discordarem entre si antes de comecar, ele
NAO mexe — porque subir sobre uma discordancia esconde o defeito em vez de
resolve-lo.*
"""

import io
import os
import re
import sys

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"

# **os arquivos que podem citar um recurso**, e o que cada um e
#
# ===========================================================================
# 2026-10-26 -- ***A LISTA ESTAVA CURTA, E A CURTEZA ERA O DEFEITO***
# ===========================================================================
# ***Faltavam os dois arquivos que IMPORTAM os modulos do visualizador:***
#
#     `src/visualizador-runtime.mjs` .... importa `visualizador-desenho.mjs?v=45`
#     `src/visualizador-preferencia.mjs`  importa `visualizador-desenho.mjs?v=45`
#
# *Sem eles na lista, a sonda subia o `?v=` no `app.js` e no `sw.js` e deixava
# **os imports internos presos na versao antiga** -- *e o browser passava a
# carregar o modulo DUAS VEZES, que e' exactamente o defeito que o
# `test/as-versoes-dos-recursos.test.js` foi escrito para travar.*
#
# > ### ***"O instrumento que so' conhece metade dos sitios onde a coisa
# > ### aparece nao mede a coisa: mede a metade que conhece."***
# ===========================================================================
ARQUIVOS = [
    "index.html", "sw.js",
    "src/app.js", "src/qol-ui.mjs", "src/playlists.mjs", "src/playlist-import.mjs",
    "src/library-backup-ui.mjs", "src/library-backup.mjs", "src/theme.mjs",
    # ***E os que faltavam.***
    "src/visualizador-runtime.mjs", "src/visualizador-preferencia.mjs",
    "src/visualizador-desenho.mjs",
    # =======================================================================
    # ***E AS SONDAS TAMBEM — *e foi o teste das versoes que o provou***
    # =======================================================================
    # *Depois de subir o `visualizador-desenho.mjs` para `46`,*
    # *`test/as-versoes-dos-recursos.test.js` caiu:*
    #
    #     `sondas/as-combinacoes-medidas.mjs` ..... `?v=45`   <<< PRESO
    #     `sondas/as-duas-formas-da-curva.mjs` .... `?v=45`   <<< PRESO
    #
    # > ### ***"A lista alargada resolveu METADE do defeito.*** *Eu sabia que
    # > ### faltavam os imports internos — e nao me lembrei de que as sondas
    # > ### importam os mesmos modulos."***
    #
    # *Quem apanhou isto nao foi eu: foi o teste que existe precisamente para
    # nao depender de eu me lembrar.*
    # =======================================================================
    "sondas/as-combinacoes-medidas.mjs", "sondas/as-duas-formas-da-curva.mjs",
    "sondas/_o-circular-e-o-normal.mjs",
    # =======================================================================
    # ***2026-10-26 — E AS SONDAS DA PLAYLIST, que faltavam nesta lista***
    # =======================================================================
    # *Subi o `playlists.mjs` de `76` para `77`, o probe disse «todas as
    # citacoes na versao nova» — *e o `test/as-versoes-dos-recursos.test.js`
    # caiu logo a seguir, com tres ficheiros presos em `?v=76`:*
    #
    #     sondas/medir-playlist-salva-e-tocando.js ...... ?v=76
    #     sondas/medir-playlist-salva-e-tocando.mjs ..... ?v=76
    #     sondas/medir-por-que-a-playlist-nao-abre.mjs .. ?v=76
    #
    # > ### ***"O probe disse-me que estava tudo certo porque so' olhou para***
    # > ### ***os ficheiros que eu me lembrei de lhe dizer."***
    #
    # *E' o MESMO defeito de lista curta que este comentario, vinte linhas
    # acima, ja' documentava — e a cura foi a mesma: **alargar a lista**.*
    # *A licao que se repete: **quem apanha isto e' o teste, e nao o probe.**
    # O probe so' sabe olhar para onde lhe apontam; o teste olha para a app.*
    # =======================================================================
    "sondas/medir-playlist-salva-e-tocando.js",
    "sondas/medir-playlist-salva-e-tocando.mjs",
    "sondas/medir-por-que-a-playlist-nao-abre.mjs",
]

# **os recursos a subir** - sem numero nenhum escrito
RECURSOS = sys.argv[1:] or ["app.js", "playlists.mjs"]


def caminho(arq):
    return os.path.join(APP, arq.replace("/", os.sep))


def ler(texto, recurso):
    """Todos os `?v=` de `recurso` num texto, com a linha.

    =======================================================================
    2026-10-26 -- ***E AS LINHAS DE COMENTARIO NAO CONTAM***
    =======================================================================
    ***O `app.js` `L89-90` cita `visualizador-desenho.mjs?v=23` DENTRO DE UM
    COMENTARIO*** -- *e' o exemplo do defeito historico, escrito para o
    documentar:*

        //     - 'https://roquetify.test/src/visualizador-desenho.mjs'   <<< SEM ?v=
        //     + 'https://roquetify.test/src/visualizador-desenho.mjs?v=23'

    *A sonda lia aquilo como um uso REAL, encontrava `?v=23` e `?v=45` no mesmo
    ficheiro, e **recusava-se a mexer** -- «AS VERSOES DISCORDAM».*

    > ### ***"A documentacao de um defeito antigo estava a travar a correccao***
    > ### ***do defeito de hoje."***

    *A cura e' estreita de proposito:* **so' as linhas em que o `?v=` aparece
    depois de um `//` ou de um `<!--` ficam de fora** -- *e nao todo o ficheiro.
    Uma leitura que ignore comentarios a mais esconderia um uso verdadeiro,
    que e' o risco oposto e pior.*
    =======================================================================
    """
    achados = []
    for m in re.finditer(rf"{re.escape(recurso)}\?v=(\d+)", texto):
        # *O inicio da linha onde o uso caiu.*
        inicio = texto.rfind("\n", 0, m.start()) + 1
        linha_inteira = texto[inicio: texto.find("\n", m.start()) if texto.find("\n", m.start()) >= 0 else len(texto)]
        # ***E' comentario?*** *Entao nao e' um uso.*
        if "//" in linha_inteira[: m.start() - inicio]:
            continue
        if "<!--" in linha_inteira[: m.start() - inicio]:
            continue
        linha = texto[: m.start()].count("\n") + 1
        achados.append((int(m.group(1)), linha))
    return achados


def main():
    print("=" * 78)
    print("  SUBIR O `?v=` - lendo o numero, e nunca escrevendo a mao")
    print("=" * 78)
    print()

    # -----------------------------------------------------------------------
    # 1. LER - e conferir que todos concordam
    # -----------------------------------------------------------------------
    plano = {}
    for recurso in RECURSOS:
        versoes = {}
        for arq in ARQUIVOS:
            try:
                t = io.open(caminho(arq), encoding="utf-8", errors="newline").read()
            except FileNotFoundError:
                continue
            for v, linha in ler(t, recurso):
                versoes.setdefault(v, []).append(f"{arq}:{linha}")

        if not versoes:
            print(f"  {recurso}: ** nenhum `?v=` encontrado. Pulando.")
            continue

        print(f"  --- {recurso} ---")
        for v in sorted(versoes):
            print(f"    ?v={v}  em {len(versoes[v])} lugar(es)")
            for onde in versoes[v][:6]:
                print(f"        {onde}")

        if len(versoes) > 1:
            print(f"    ** AS VERSOES DISCORDAM: {sorted(versoes)}")
            print(f"    ** NAO VOU MEXER. *Subir sobre uma discordancia esconde o")
            print(f"       defeito em vez de resolve-lo.*")
            print()
            continue

        plano[recurso] = list(versoes)[0]
        print()

    if not plano:
        print("  nada a subir.")
        return 1

    # -----------------------------------------------------------------------
    # 2. SUBIR - em todos os arquivos que citam
    # -----------------------------------------------------------------------
    print("  --- subindo ---")
    for recurso, de in plano.items():
        para = de + 1
        padrao = re.compile(rf"({re.escape(recurso)}\?v=){de}\b")
        escritos = 0
        for arq in ARQUIVOS:
            c = caminho(arq)
            try:
                t = io.open(c, encoding="utf-8", errors="newline").read()
            except FileNotFoundError:
                continue
            novo, n = padrao.subn(rf"\g<1>{para}", t)
            if n:
                io.open(c, "w", encoding="utf-8", errors="newline").write(novo)
                escritos += n
                print(f"    {arq:26} {recurso}  {de} -> {para}  ({n}x)")
        if not escritos:
            print(f"    ** {recurso}: nada escrito. O padrao nao casou.")
    print()

    # -----------------------------------------------------------------------
    # 3. RELER - a confirmacao
    # -----------------------------------------------------------------------
    print("  --- conferindo: releitura de todos os arquivos ---")
    ok = True
    for recurso, de in plano.items():
        esperada = de + 1
        for arq in ARQUIVOS:
            try:
                t = io.open(caminho(arq), encoding="utf-8", errors="newline").read()
            except FileNotFoundError:
                continue
            velhas = ler(t, recurso)
            for v, linha in velhas:
                if v != esperada:
                    print(f"    ** {arq}:{linha}  {recurso}?v={v}  (esperado {esperada})")
                    ok = False
            novas = [v for v, _ in velhas]
            if novas:
                print(f"    {arq:26} {recurso}?v={novas[0]}  ({len(novas)}x)")
    print()
    print("=" * 78)
    if ok:
        print(">>> TODAS AS CITACOES NA VERSAO NOVA.")
    else:
        print(">>> ALGUMA FICOU PARA TRAS. *Nao suba de novo as cegas: leia.*")
    print("=" * 78)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
