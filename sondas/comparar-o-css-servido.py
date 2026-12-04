"""DUAS VERSOES DO styles.css - e elas nao sao a mesma.

O QUE A MEDICAO ACHOU
=============================================================================
    styles.css no disco ... 127.581 bytes
    o "local" que eu leio .. 124.830 chars
    o servido .............. 127.427 chars

**Bytes contra caracteres** - *a diferenca sao os multibyte (c, a, e), e cada um
ocupa 2 bytes em UTF-8.* **Entao `127.581 bytes ~ 124.830 chars` sao o MESMO
arquivo.**

**Mas o servido tem 127.427 chars - 2.597 A MAIS que o disco.**

O QUE ESTA SONDA FAZ
=============================================================================
Ela compara as duas versoes **por linha**, e diz:

    1. quantas linhas cada uma tem;
    2. as linhas que existem SO no servido;
    3. as linhas que existem SO no local.

**Se o servido tiver 2.597 chars a mais, ele tem linhas que o disco nao tem - e
elas dizem de onde ele veio.**
"""

import difflib
import io
import os
import urllib.request

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
BASE = "http://127.0.0.1:4173"

local = io.open(os.path.join(APP, "styles.css"), encoding="utf-8", errors="replace").read()
servido = urllib.request.urlopen(f"{BASE}/styles.css", timeout=10).read().decode("utf-8", "replace")

ll = local.split("\n")
sl = servido.split("\n")

print("=" * 78)
print("  DUAS VERSOES DO styles.css")
print("=" * 78)
print()
print(f"  local .... {len(local):>8} chars   {len(ll):>5} linhas")
print(f"  servido .. {len(servido):>8} chars   {len(sl):>5} linhas")
print(f"  diferenca  {len(servido) - len(local):+8} chars   {len(sl) - len(ll):+5} linhas")
print()

# ---------------------------------------------------------------------------
# O DIF, linha por linha
# ---------------------------------------------------------------------------
dif = list(difflib.unified_diff(ll, sl, lineterm="", n=1,
                                fromfile="local", tofile="servido"))

so_servido = [l[1:] for l in dif if l.startswith("+") and not l.startswith("+++")]
so_local = [l[1:] for l in dif if l.startswith("-") and not l.startswith("---")]

print(f"  --- linhas que existem SO no SERVIDO ({len(so_servido)}) ---")
for l in so_servido[:12]:
    print(f"    + {l[:100]}")
if len(so_servido) > 12:
    print(f"    ... e mais {len(so_servido) - 12}")
print()

print(f"  --- linhas que existem SO no LOCAL ({len(so_local)}) ---")
for l in so_local[:12]:
    print(f"    - {l[:100]}")
if len(so_local) > 12:
    print(f"    ... e mais {len(so_local) - 12}")
print()

# ---------------------------------------------------------------------------
# E as duas marcas que decidem
# ---------------------------------------------------------------------------
print("  --- e as marcas que decidem ---")
for termo, nome in [
    ("auto-fill, minmax(200px", "a grade auto-fill"),
    ("gap: 8px;\n  opacity: 0;", "o gap do track-actions"),
    ("gap: 8px;\n  padding: 3px;", "o gap do library-view-switch"),
]:
    print(f"    {nome:32} local={termo in local!s:5}  servido={termo in servido}")
print()

# ---------------------------------------------------------------------------
# O VEREDITO - e ele nomeia o culpado
# ---------------------------------------------------------------------------
print("=" * 78)
if len(so_servido) == 0 and len(so_local) == 0:
    print(">>> AS DUAS VERSOES SAO IGUAIS em conteudo.")
    print("=" * 78)
else:
    print(f">>> O SERVIDO E DIFERENTE DO DISCO.")
    print()
    print(f"    **{len(so_servido)} linha(s) a mais, e {len(so_local)} a menos.**")
    print()
    print("    *E o `server.mjs` faz `createReadStream(file)` a cada requisicao,")
    print("    com `cache-control: no-store` no CSS* - **ele devia servir o disco.**")
    print()
    print("    **Entao o arquivo que ele le NAO E o que eu edito.**")
    print("    *A proxima medicao e o `root` dele, e o caminho resolvido.*")
print("=" * 78)
