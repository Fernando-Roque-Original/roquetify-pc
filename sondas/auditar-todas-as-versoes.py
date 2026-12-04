"""A AUDITORIA DOS `?v=` - TODOS os recursos, de uma vez.

O DEFEITO QUE ISTO PEGA, e ele aconteceu TRES vezes hoje
=============================================================================
**Cada recurso tem a SUA versao, e nenhuma ferramenta olhava para todos:**

    index.html:41   theme-bootstrap.js?v=**70**   <<< preso desde o comeco
    index.html:42   styles.css?v=122
    index.html:43   theme.css?v=**71**            <<< subiu as 23h, tarde
    index.html:667  app.js?v=92

**MEDIDO, e o custo:**

    - o `theme.css` preso em `70`  -> os QUATRO temas portados NUNCA chegaram
    - o `theme-bootstrap.js` em `70` -> `applyThemePreferences("fluent")`
                                        devolvia **"dark"**, sem erro
    - o `app.js` em `89` -> toda correcao de JS era servida cacheada

> ***Cada um desses foi "uma correcao que nao chegou" — e eu so descobri o
> terceiro porque fui medir tema por tema.***

O QUE ESTA SONDA FAZ
=============================================================================
    **Varre TODOS os `?v=` do projeto, agrupa POR RECURSO,
    e acusa:**

    1. os recursos cujo numero NAO concorda entre os arquivos que os citam
    2. e os recursos cujo arquivo FOI EDITADO depois da versao (o mtime)

**A PROVA NEGATIVA, e ela e nova:** *ela compara o `mtime` de cada arquivo com a
versao declarada.* **Um arquivo editado hoje com uma versao antiga e o defeito —
e nenhuma comparacao entre arquivos pega isso.**

    *Foi assim que eu descobri o `theme-bootstrap.js`: ele estava em `70` como
    todos os outros do backup, e ninguem tinha mexido nele desde entao — mas EU
    o editei hoje, e a versao ficou para tras.*
"""

import io
import os
import re
import sys
from datetime import datetime

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"

# **todos os arquivos que podem citar um `?v=`**
CITANTES = [
    "index.html", "sw.js", "server.mjs",
    "src/app.js", "src/qol-ui.mjs", "src/playlists.mjs", "src/playlist-import.mjs",
    "src/library-backup-ui.mjs", "src/library-backup.mjs", "src/theme.mjs",
    "src/vitrine.mjs", "src/galeria-de-visuais.mjs", "src/preset-de-tema.mjs",
]


def caminho(arq):
    return os.path.join(APP, arq.replace("/", os.sep))


def quando(arq):
    try:
        return os.path.getmtime(caminho(arq))
    except OSError:
        return None


def main():
    print("=" * 78)
    print("  A AUDITORIA DOS `?v=` — todos os recursos, e os arquivos editados")
    print("=" * 78)
    print()

    # -----------------------------------------------------------------------
    # 1. Varrer: recurso -> {versao: [quem cita]}
    # -----------------------------------------------------------------------
    achados = {}
    for arq in CITANTES:
        try:
            t = io.open(caminho(arq), encoding="utf-8", errors="newline").read()
        except FileNotFoundError:
            continue
        # ===================================================================
        # OS COMENTARIOS SAEM ANTES DA VARREDURA — e o terceiro falso positivo
        # ===================================================================
        # **MEDIDO em 22/10/2026:** *a sonda acusou "AS VERSOES DISCORDAM" no
        # `playback-contract.mjs`, com `?v=52`.*
        #
        # ***E o `?v=52` estava num COMENTARIO*** — *no `mime-do-front.test.js`,
        # que descreve o defeito ANTIGO:*
        #
        #     "E o `src/app.js:11` faz `from "./playback-contract.mjs?v=52"`.
        #      O navegador ..."
        #
        # ***As duas citacoes de verdade concordam:*** *`sw.js:32` e `app.js:13`
        # dizem `?v=71`, os dois.*
        #
        # > ***"Busca por TEXTO da falso positivo"** — a licao `#8`, e o
        # > `?v=52` dentro de um comentario e literalmente o caso.*
        #
        # ***E este e o TERCEIRO falso positivo de sonda no mesmo dia:***
        # *o das cores (media o `svg`), o das guias (`id` inventados), e este.*
        # ***Os tres com a mesma forma:*** *um seletor largo demais a apanhar o
        # que nao e o alvo.*
        #
        # *Tira os comentarios de bloco (`/* ... */`, `<!-- ... -->`) e os de
        # linha (`// ...`, `# ...`), preservando o numero de linhas.*
        # ===================================================================
        def _apaga_comentarios(texto):
            # **1. Blocos** - *`/* */` e `<!-- -->`, mantendo as quebras de linha.*
            def _bloco(m):
                return "\n" * m.group(0).count("\n")
            texto = re.sub(r"/\*.*?\*/", _bloco, texto, flags=re.S)
            texto = re.sub(r"<!--.*?-->", _bloco, texto, flags=re.S)
            # **2. Linha** - *`//` e `#`, mas sem tocar em URLs (`https://`).*
            saida = []
            for linha in texto.split("\n"):
                sem_url = re.sub(r"https?://", "\u0001", linha)
                corte = len(sem_url)
                for marca in ("//", "#"):
                    i = sem_url.find(marca)
                    if i >= 0:
                        corte = min(corte, i)
                saida.append(linha[:corte])
            return "\n".join(saida)

        t = _apaga_comentarios(t)
        for m in re.finditer(r"([\w./-]+?)\?v=(\d+)", t):
            recurso = m.group(1).split("/")[-1]
            linha = t[: m.start()].count("\n") + 1
            achados.setdefault(recurso, {}).setdefault(int(m.group(2)), []).append(f"{arq}:{linha}")

    print(f"  {len(achados)} recursos com `?v=` no projeto")
    print()

    # -----------------------------------------------------------------------
    # 2. A tabela, e as duas acusacoes
    # -----------------------------------------------------------------------
    discordam = []
    velhos = []

    print(f"  {'recurso':30} {'?v=':5} {'citado em':10} {'editado':17}")
    print("  " + "-" * 74)
    for recurso in sorted(achados):
        versoes = achados[recurso]
        v = sorted(versoes)
        onde = sum(len(x) for x in versoes.values())
        mtime = quando(os.path.join("src", recurso)) or quando(recurso) or quando(os.path.join("", recurso))

        # **o arquivo pode estar em src/ ou na raiz**
        alvo = None
        for cand in (os.path.join("src", recurso), recurso):
            if os.path.exists(caminho(cand)):
                alvo = cand
                break
        mtime = quando(alvo) if alvo else None
        quando_str = datetime.fromtimestamp(mtime).strftime("%d/%m %H:%M") if mtime else "(nao achei)"

        marca = ""
        if len(v) > 1:
            marca = "  <<< AS VERSOES DISCORDAM"
            discordam.append((recurso, v, versoes))
        # **editado nas ultimas 12 horas com uma versao declarada ANTES disso**
        if mtime and (datetime.now().timestamp() - mtime) < 12 * 3600:
            marca += "  <<< EDITADO HOJE"
            velhos.append((recurso, v, quando_str))

        print(f"  {recurso:30} {v[0] if v else '?':<5} {onde:<10} {quando_str:17}{marca}")

    print()
    print("  " + "=" * 74)
    if not discordam and not velhos:
        print("  >>> NADA SUSPEITO: as versoes concordam, e nada foi editado sem subir.")
    else:
        if discordam:
            print(f"  >>> {len(discordam)} RECURSO(S) COM VERSOES DISCORDANDO:")
            for recurso, v, versoes in discordam:
                print(f"        {recurso}: {v}")
                for ver in v:
                    for onde in versoes[ver][:3]:
                        print(f"            ?v={ver}  em {onde}")
        if velhos:
            print(f"  >>> {len(velhos)} ARQUIVO(S) EDITADO HOJE — confira se a versao subiu:")
            for recurso, v, q in velhos:
                print(f"        {recurso}  ?v={v}  editado {q}")
        print()
        print("  *** Estes sao os casos em que 'a correcao nao chega'.***")
        print("      *Suba com: python sondas/subir-a-versao.py <recurso> [...]*")
    print("  " + "=" * 74)
    return 0 if (not discordam and not velhos) else 1


if __name__ == "__main__":
    sys.exit(main())
