#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
O QUE O GHIDRA NO `liborbit` AINDA NAO RESPONDEU — a questao 8, isolada.

===========================================================================
A CORRECAO DA MINHA AUDITORIA
===========================================================================
Eu escrevi, na auditoria do objetivo:

    "Ghidra nao foi usado nesta sessao -- a RE foi por interface publica...
     Nao havia binario: o Jockie e um bot fechado que expoe API."

**Isso estava errado, e o cofre me corrigiu.** Ha um binario de 23,9 MB
PRESERVADO no cofre:

    ROQUEFITY/02 - Engenharia/provas-re/spotify-9.1.92-liborbit-arm64.so
    25.036.000 bytes  SHA-256 1F28BF72...

**E ele JA foi analisado com Ghidra** (`Implementacao rodada 1e - os APKs
oficiais por dentro`), rendendo o template de caminho
`"%s%.2x/%s.file"` em `liborbit @ 0x004972dc`.

**O que eu errei foi o ESCOPO:** o Ghidra foi usado numa rodada ANTERIOR, e eu
concluí sobre "esta sessao". **A distincao e justa, mas a minha frase nao foi.**

===========================================================================
O QUE ESTA SONDA FAZ
===========================================================================
Isola a **questao 8** — a unica das 12 que o cofre marca como **NAO RESOLVIDA**
sobre o `liborbit`:

    "Origem e valor do IV do cliente oficial do Spotify.
     O relatorio de REA diz que o IV do liborbit NAO FOI ENCONTRADO
     e difere do librespot."

**Antes de procurar, ela verifica o que ja se sabe** — porque procurar o que ja
esta escrito e o erro que esta sessao cometeu varias vezes.

Uso:
    python sondas/estado-da-questao-do-iv.py
"""
import hashlib
import io
import os
import re

RAIZ = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify"
APP = os.path.join(RAIZ, "APP")
COFRE = os.path.join(RAIZ, "ROQUEFITY")
BIN = os.path.join(COFRE, "02 - Engenharia", "provas-re",
                   "spotify-9.1.92-liborbit-arm64.so")

print("=" * 76)
print("A QUESTAO DO IV NO `liborbit` — o que ja esta escrito")
print("=" * 76)

# ---------------------------------------------------------------------------
# 1. O binario esta preservado, e e o mesmo?
# ---------------------------------------------------------------------------
if os.path.isfile(BIN):
    tam = os.path.getsize(BIN)
    h = hashlib.sha256(open(BIN, "rb").read()).hexdigest()
    print(f"  binario   : {os.path.basename(BIN)}")
    print(f"  tamanho   : {tam:,} bytes ({tam / 1048576:.1f} MB)")
    print(f"  sha256    : {h[:32]}...")
else:
    print(f"  binario AUSENTE: {BIN}")

print()

# ---------------------------------------------------------------------------
# 2. O que o cofre JA diz sobre o IV
# ---------------------------------------------------------------------------
print("  --- o que o cofre ja registra ---")
mencoes = []
for raiz, _, arquivos in os.walk(COFRE):
    for nome in arquivos:
        if not nome.endswith(".md"):
            continue
        caminho = os.path.join(raiz, nome)
        try:
            s = io.open(caminho, encoding="utf-8", errors="replace").read()
        except OSError:
            continue
        if re.search(r"\bIV\b", s) and re.search(r"liborbit|librespot|spotify", s, re.I):
            for m in re.finditer(r"[^\n]*\bIV\b[^\n]*", s):
                linha = m.group(0).strip()
                if len(linha) > 25 and re.search(r"liborbit|librespot|nao|não|difer", linha, re.I):
                    mencoes.append((nome, linha[:110]))

for nome, linha in mencoes[:10]:
    print(f"    [{nome[:44]}]")
    print(f"        {linha}")

if not mencoes:
    print("    (o cofre nao registra nada sobre o IV)")

print()

# ---------------------------------------------------------------------------
# 3. O `librespot` esta disponivel para comparar?
# ---------------------------------------------------------------------------
print("  --- ha `librespot` para comparar? ---")
achou = False
for raiz, dirs, arquivos in os.walk(APP):
    dirs[:] = [d for d in dirs if d not in ("node_modules",) and not d.startswith("dist-")]
    for nome in arquivos:
        if "librespot" in nome.lower() or "librespot" in raiz.lower():
            print(f"    {os.path.join(raiz, nome).replace(APP, '')}")
            achou = True
if not achou:
    print("    (nenhum `librespot` no projeto)")

print()

# ---------------------------------------------------------------------------
# 4. O veredito
# ---------------------------------------------------------------------------
print("=" * 76)
print("O QUE ISTO SIGNIFICA")
print("=" * 76)
print("""
  A questao 8 e uma das 12 que o cofre lista sobre este binario, e a UNICA
  marcada como NAO RESOLVIDA sobre ele.

  **E o que ela desbloquearia:** o IV e o que permitiria decifrar um cache
  offline do Spotify — que e o caminho do ADR-004 (arquivo de verdade).

  **Mas o custo de resolver nao esta no Ghidra.** O cofre ja registra as
  questoes 9 e 10:

     9. "Assinatura de bytes de um cache Spotify real -- NAO FEITA.
         **Sem device Android.** Nenhum byte de cache cifrado foi observado."

  **Sem um cache real para comparar, encontrar o IV nao prova nada.** Seria
  uma constante sem contraprova -- e esta sessao ja registrou o que acontece
  quando uma medicao nao tem contra o que se comparar.
""")
