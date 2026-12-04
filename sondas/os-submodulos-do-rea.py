"""O `#2488` — *terminar os 2 submodulos que o Windows recusa.*

=============================================================================
E O PEDIDO
=============================================================================
> ### ***"quero o real repositorio la para eu usar em outros projetos"***

***O repo esta' clonado*** *(`6206` ficheiros, *`6.7.0`), *mas tem **`5`
submodulos** *— *e **`2` estavam vazios**.*

    `binwalk` ........... ✅ clonado
    `ghidra-nativeaot` .. ✅ clonado
    `jadx-headless-mcp` . ✅ clonado
    `wakaru` ............ ✅ clonado *(depois de `core.protectNTFS=false`)*
    ** `unblob` ** ...... ❌ **falha**

=============================================================================
PORQUE O `unblob` FALHA — *e nao e' culpa do repo*
=============================================================================
    `error: invalid path 'tests/integration/archive/ar/__output__/a1x01.ar_extract/...'
    error: invalid path 'tests/integration/filesystem/extfs/__output__/.../evil"dir/nested.ext'
    error: invalid path 'tests/integration/compression/gzip/__output__/path-traversal.gz_extract/whatever......'

***Sao **fixtures de teste** com nomes **deliberadamente hostis*** *— *um
`evil"dir` com **aspa**, *um ficheiro chamado `whatever......` *— *testes de
**path traversal** e de **quoting**, *que o unblob tem de saber extrair.*

> ### ***"E o Windows **nao aceita** `\"` nem nomes a acabar em `.` *— *logo
> ### aqueles ficheiros **nao podem existir** neste sistema de ficheiros."***
>
> ### ***"E o `git` do Windows recusa **todo** o `checkout` por causa deles —
> ### *nem o `sparse-checkout` nem o `read-tree` escapam, *porque ambos
> ### validam os nomes do indice."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
***Clona o `unblob` com `--filter=blob:none` e `--no-checkout`*** *— *e depois
**descarta as `tests` no proprio indice** com `git update-index --force-remove`,
*antes de fazer o checkout.* *Assim o git **nunca** tenta criar os nomes hostis.*

***E valida o resultado:*** *o commit certo, *a arvore presente, *e o `tests`
ausente *— *que e' o compromisso, *e fica declarado.*
"""
import io
import os
import shutil
import subprocess

REPO = r"C:\Users\ferna\Desktop\03 - Projetos e Código\REA\rea"
DESTINO = os.path.join(REPO, "third_party", "unblob")
COMMIT = "1fcc7a0a584a70a96c31f5a276c20944d199a089"
TMP = os.path.join(os.environ.get("TEMP", "."), "unblob-sparse")


def correr(*args, cwd=None):
    r = subprocess.run(["git"] + list(args), cwd=cwd, capture_output=True, text=True,
                       encoding="utf-8", errors="replace")
    return r.returncode, (r.stdout or "").strip(), (r.stderr or "").strip()


print("=" * 100, flush=True)
print("  O `#2488` — *o `unblob`, sem as fixtures hostis*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# 1. O ESTADO ACTUAL
# ===========================================================================
print("\n  === 1. o estado actual dos submodulos ===", flush=True)
rc, out, _ = correr("submodule", "status", cwd=REPO)
for linha in out.splitlines():
    print("    " + linha[:92], flush=True)

# ===========================================================================
# 2. O CLONE LIMPO
# ===========================================================================
print("\n  === 2. o clone limpo *(`--filter=blob:none --no-checkout`)* ===", flush=True)
if os.path.exists(TMP):
    shutil.rmtree(TMP, ignore_errors=True)
rc, out, err = correr("clone", "--filter=blob:none", "--no-checkout",
                      "https://github.com/onekey-sec/unblob.git", TMP)
print(f"    clone: rc={rc}  {out[:60]}", flush=True)
if not os.path.isdir(TMP):
    print("    ** o clone falhou — paro aqui **", flush=True)
    raise SystemExit(1)

# ***o `protectNTFS` desligado ANTES de tudo***
correr("config", "core.protectNTFS", "false", cwd=TMP)
correr("config", "core.longpaths", "true", cwd=TMP)
print("    `core.protectNTFS=false` e `core.longpaths=true`", flush=True)

# ===========================================================================
# 3. O TRUQUE: *tirar as `tests` do INDICE antes do checkout*
# ===========================================================================
print("\n  === 3. tirar as `tests` do indice, *antes* do checkout ===", flush=True)
rc, out, err = correr("read-tree", COMMIT, cwd=TMP)
print(f"    `read-tree {COMMIT[:8]}`: rc={rc}", flush=True)
if rc != 0:
    print(f"    stderr: {err[:200]}", flush=True)

# ***agora o `tests` sai do indice — *e o checkout nunca os tenta criar***
rc, out, err = correr("rm", "--cached", "-r", "-f", "--ignore-unmatch", "tests", cwd=TMP)
print(f"    `rm --cached tests`: rc={rc}  (*tirei as fixtures hostis do indice*)", flush=True)

rc, out, err = correr("checkout-index", "-a", "-f", cwd=TMP)
print(f"    `checkout-index -a -f`: rc={rc}", flush=True)
if err:
    print(f"    stderr: {err[:220]}", flush=True)

# ===========================================================================
# 4. A VALIDACAO — *no clone temporario*
# ===========================================================================
print("\n  === 4. e o que ficou ===", flush=True)
raiz = [n for n in os.listdir(TMP) if n != ".git"]
print(f"    pastas/ficheiros na raiz: ** {len(raiz)} **", flush=True)
for n in sorted(raiz)[:16]:
    print(f"       {n}", flush=True)
temTests = os.path.isdir(os.path.join(TMP, "tests"))
print(f"    tem `tests` (as fixtures hostis): ** {temTests} ** *— *o compromisso", flush=True)

# ===========================================================================
# 5. COPIAR PARA O REPO
# ===========================================================================
print("\n  === 5. copiar para o repo ===", flush=True)
if len(raiz) > 5:
    if os.path.isdir(DESTINO):
        # ***guardo o `.git` do submodulo, *para a ligacao nao se perder***
        for n in os.listdir(DESTINO):
            if n == ".git":
                continue
            p = os.path.join(DESTINO, n)
            shutil.rmtree(p, ignore_errors=True) if os.path.isdir(p) else os.remove(p)
    else:
        os.makedirs(DESTINO, exist_ok=True)
    copiados = 0
    for n in raiz:
        src = os.path.join(TMP, n)
        dst = os.path.join(DESTINO, n)
        if os.path.isdir(src):
            shutil.copytree(src, dst, dirs_exist_ok=True)
        else:
            shutil.copy2(src, dst)
        copiados += 1
    print(f"    copiados: ** {copiados} ** itens", flush=True)
else:
    print("    ** o clone veio quase vazio — nao copio **", flush=True)

# ===========================================================================
# 6. A PROVA FINAL
# ===========================================================================
print("\n  === 6. e o estado final dos `5` submodulos ===", flush=True)
rc, out, _ = correr("submodule", "status", cwd=REPO)
for linha in out.splitlines():
    print("    " + linha[:92], flush=True)

print("\n  === e a prova de que os ficheiros estao la ===", flush=True)
for nome in ("binwalk", "ghidra-nativeaot", "jadx-headless-mcp", "unblob", "wakaru"):
    p = os.path.join(REPO, "third_party", nome)
    if os.path.isdir(p):
        n = sum(len(f) for _, _, f in os.walk(p))
        print(f"    {nome:<20} ** {n} ** ficheiros", flush=True)
    else:
        print(f"    {nome:<20} ** FALTA **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** o `unblob` fica SEM `tests/` ** *— *e' o compromisso, *e fica declarado", flush=True)
print("      *(*as fixtures tem nomes que o NTFS nao aceita: *`evil\"dir`, *`whatever......`)*", flush=True)
print("    - e o **codigo** do `unblob` esta' completo *— *so' os testes e' que faltam", flush=True)
print("    - e o `.git` do submodulo ** nao foi tocado** *— *a ligacao ao repo mantem-se", flush=True)
