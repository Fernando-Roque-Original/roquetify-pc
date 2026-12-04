"""A AUDITORIA DO ITEM G - as cinco QoL, com o motivo E com a separacao certa.

POR QUE ESTE ARQUIVO EXISTE
=============================================================================
O item G do goal pede:

    "canvas/artwork animado, Discord RPC, Last.fm, SMB/WebDAV, Android Auto.
     Auditar, decidir com motivo, implementar o que fizer sentido."

**A decisao ja esta no cofre. Este arquivo e a MEDICAO que a sustenta.**

-----------------------------------------------------------------------------
E ELE NASCEU ERRADO - DUAS VEZES
-----------------------------------------------------------------------------
A primeira versao procurou cada nome no codigo e deu tres "PRESENTE":

    Canvas ......... PRESENTE  (requestAnimationFrame, <canvas, getContext()
    Discord RPC .... PRESENTE  (discord)
    Android Auto ... PRESENTE  (androidauto, Media3)

**E os tres eram falsos:**

    "discord"  ->  a palavra "discordam" num COMENTARIO, e os repositorios
                   do Jockie na pasta `re/`
    "Media3"   ->  o `LICENSES.chromium.html` das pastas `dist-windows`
                   (e do Chromium, e nao nosso)
    "canvas"   ->  um COMENTARIO meu, que diz "por que NAO com `<canvas>`"

> *A busca achou a MENCao, e nao o USO. E a familia 13 do cofre, que eu mesmo
> registrei.*

**Duas correcoes:**

1. **olhar so o APP** - e nao `dist-windows-*`, `re/`, `backups/` nem `sondas/`;
2. **separar mencao de uso** - um termo dentro de um comentario nao e uma
   funcionalidade.

> *Uma auditoria que conta uma palavra num comentario como funcionalidade e a
> mesma coisa que uma varredura que nao le.*
"""

import io
import os
import re

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ===========================================================================
# SO O APP. As pastas de fora sao artefato, e nao codigo:
#
#   dist-windows-*  ->  o EXE empacotado (com o LICENSES do Chromium dentro)
#   re/             ->  os repositorios analisados (Jockie, Spotify, Deezer...)
#   backups/        ->  copias antigas
#   sondas/, test/  ->  as ferramentas e os testes, e nao o app
#
# **A primeira versao olhou tudo isso, e achou `Media3` no arquivo de licencas
# do Chromium.**
FORA = ("node_modules", ".git", "dist-windows", "re", "backups", "sondas", "test", "cofre")

QOL = [
    ("Canvas / artwork animado",
     [r"<canvas", r"getContext\(", r"requestAnimationFrame"],
     "o cofre ja decidiu: **zero animacao infinita** - e a sessao longa estabiliza em 846 nos por isso. "
     "A capa da galeria e um DESENHO em CSS, e nao um canvas"),

    ("Discord RPC",
     [r"discord-rpc", r"discord\.js", r"DiscordRPC", r"setActivity"],
     "exige **conta de terceiro** e um servico de fora; **o operador nunca pediu**"),

    ("Last.fm",
     [r"last\.?fm", r"scrobbl", r"api\.lastfm"],
     "idem - **mas e o mais defensavel dos dois**: e um servico de ESCUTA, e o usuario escolhe mandar"),

    ("SMB / WebDAV",
     [r"WebDAV", r"webdav", r"smb://", r"dav://"],
     "**e outra ARQUITETURA de fonte**, e nao uma QoL: o app deixaria de ter 'faixas' e passaria a ter 'faixas e arquivos'"),

    ("Android Auto",
     [r"MediaBrowserService", r"androidx\.media3", r"android\.car", r"CarAppService"],
     "nao e uma tela: e um **SERVICO de midia** no Android, e o `ADR-002` esta `proposto`"),
]


def arquivos_do_app():
    for raiz, dirs, arqs in os.walk(APP):
        if any(f in raiz for f in FORA):
            continue
        dirs[:] = [d for d in dirs if d not in FORA]
        for nome in arqs:
            if nome.endswith((".js", ".mjs", ".html")):
                yield os.path.join(raiz, nome)


def sem_comentarios(texto):
    """O codigo sem os comentarios - *mencao nao e uso*."""
    texto = re.sub(r"/\*[\s\S]*?\*/", " ", texto)
    return re.sub(r"^\s*//.*$", " ", texto, flags=re.M)


def main():
    print("=" * 78)
    print("  A AUDITORIA DO ITEM G - as cinco QoL, com o motivo")
    print("=" * 78)
    print()
    print("  A primeira pergunta: **o app JA tem alguma delas?**")
    print("  *Uma QoL que ja existe nao precisa ser decidida.*")
    print()
    print("  E ela olha SO O APP: `dist-windows-*`, `re/`, `backups/`, `sondas/`")
    print("  e `test/` de fora - *a primeira versao achou `Media3` no arquivo de")
    print("  licencas do Chromium.*")
    print()

    for nome, padroes, motivo in QOL:
        achados = []
        for caminho in arquivos_do_app():
            try:
                bruto = io.open(caminho, encoding="utf-8", errors="replace").read()
            except OSError:
                continue
            codigo = sem_comentarios(bruto)
            for p in padroes:
                m = re.search(p, codigo, re.I)
                if m:
                    linha = codigo[:m.start()].count("\n") + 1
                    achados.append((os.path.relpath(caminho, APP), linha, m.group(0)[:30]))
                    break
            if achados:
                break

        if achados:
            c, l, t = achados[0]
            estado = f"PRESENTE em {c}:{l}  ({t!r})"
        else:
            estado = "ausente - e o regex procura o USO, e nao a mencao"

        print(f"  --- {nome} ---")
        print(f"      no app:   {estado}")
        print(f"      o motivo: {motivo}")
        print()
    print("=" * 78)


if __name__ == "__main__":
    main()
