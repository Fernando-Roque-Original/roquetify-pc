"""REPARAR OS `backups/` QUE EU TOQUEI — *e o erro `#85`.*

=============================================================================
O QUE ACONTECEU
=============================================================================
***O `alinhar-as-sondas-com-o-app.py` escreveu em **19 ficheiros de arquivo**.***

> ### ***"Ele devia excluir os `backups/` — *e o filtro testava o NOME DA PASTA
> ### (`base`), *e nao o CAMINHO COMPLETO."***
> ### ***"E como a raiz do `os.walk` e a `APP`, *a pasta `backups` nunca foi
> ### testada como `base` de si mesma."***

***O que ele mudou foi UMA coisa:*** *a versao nas citacoes `?v=N` — *e escreveu-lhes
a versao do app **de hoje**, *quando os arquivos sao de **18 e 19 de outubro**.*

=============================================================================
E A VERDADEIRA VERSAO ESTA GUARDADA — *nas copias `.bak` e `.original`*
=============================================================================
***Os ficheiros `.bak` e `.original` sao de OUTRA convencao de nome:*** *o meu
script so olhava `.mjs` e `.js`, *e por isso **nao lhes tocou**.*

    `backups/20261019-sync-provenance/index.html.bak` ......... app.js ** 71 ** · styles.css ** 70 **
    `backups/20261018-creditos-ordem-estruturada/sw.js.bak` .... app.js ** 67 ** · styles.css ** 67 **
    `backups/20261018-playback-scope-portability/app.js.original`  tudo a ** 69 **

> ### ***"Logo a versao de cada arquivo esta escrita — *e eu vou busca-la, em vez
> ### de a inventar. *E e a terceira vez hoje que a resposta estava escrita."***
"""
import io
import os
import re

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def eh_backup(caminho):
    """***O filtro CERTO:*** *o caminho COMPLETO, e nao o nome da pasta.*"""
    rel = os.path.relpath(caminho, APP).replace("\\", "/")
    return rel.startswith("backups/")


# **1. As copias intactas, por arquivo de backup.**
# *Cada `backups/<nome>/` tem copias `.bak` ou `.original` de ficheiros do app.*
INTACTAS = {}   # backup -> {nome_do_ficheiro: versoes que ele cita}
for nome in sorted(os.listdir(os.path.join(APP, "backups"))):
    pasta = os.path.join(APP, "backups", nome)
    if not os.path.isdir(pasta):
        continue
    for raiz, dirs, fs in os.walk(pasta):
        for f in fs:
            if not (f.endswith(".bak") or f.endswith(".original")):
                continue
            p = os.path.join(raiz, f)
            s = io.open(p, encoding="utf-8", errors="replace").read()
            versoes = dict(re.findall(r"([A-Za-z0-9_.-]+\.(?:mjs|js|css))\?v=(\d+)", s))
            if versoes:
                INTACTAS.setdefault(nome, {}).update(versoes)

print("=" * 100, flush=True)
print("  A REPARACAO DOS `backups/` — versoes vindas das copias intactas", flush=True)
print("=" * 100, flush=True)
print(flush=True)
for nome, versoes in INTACTAS.items():
    amostra = ", ".join(f"{k}={v}" for k, v in sorted(versoes.items())[:4])
    print(f"  {nome[:44]:46} {amostra}", flush=True)

# **2. Reparo os ficheiros que eu toquei.**
reparados = []
nao_sei = []
for nome, versoes in INTACTAS.items():
    pasta = os.path.join(APP, "backups", nome)
    for raiz, dirs, fs in os.walk(pasta):
        for f in fs:
            if f.endswith(".bak") or f.endswith(".original"):
                continue
            if not f.endswith((".mjs", ".js", ".html")):
                continue
            p = os.path.join(raiz, f)
            s = io.open(p, encoding="utf-8", errors="replace").read()
            novo = s
            for m in re.finditer(r"([A-Za-z0-9_.-]+\.(?:mjs|js|css))\?v=(\d+)", s):
                recurso, versao = m.group(1), m.group(2)
                certa = versoes.get(recurso)
                if not certa or certa == versao:
                    continue
                novo = novo.replace(f"{recurso}?v={versao}", f"{recurso}?v={certa}")
            if novo != s:
                io.open(p, "w", encoding="utf-8").write(novo)
                reparados.append(os.path.relpath(p, APP).replace("\\", "/"))

print(flush=True)
if reparados:
    print(f"  ** {len(reparados)} ficheiro(s) reparado(s): **", flush=True)
    for r in reparados:
        print(f"    {r}", flush=True)
else:
    print("  ** nada reparado.", flush=True)

# **3. E o que NAO tem copia intacta fica NOMEADO — *e nao se inventa.*
print(flush=True)
print("  --- O QUE FICOU POR SABER ---", flush=True)
print("    - os arquivos sem copia `.bak`/`.original` mantem a versao que eu escrevi", flush=True)
print("    - ** e isso fica dito, e nao escondido **", flush=True)
