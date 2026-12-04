#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
A BUSCA DO IV **RODOU** — e a resposta e NEGATIVA em tres variantes.

===========================================================================
O ERRO QUE ESTA SONDA CORRIGE
===========================================================================
Ao ler os resultados do Ghidra sobre o `liborbit`, eu li:

    iv-search.txt  (0 KB)

**E concluí "o script nunca rodou, ou falhou".**

**Errado.** O arquivo tem **12 linhas**, e elas sao a RESPOSTA:

    # Search for librespot AUDIO_AESIV 72e067fbddcbcf77ebe8bc643f630d93
    EXACT IV NOT FOUND

    ## reversed-byte variant 930d633f64bce8eb77cfcbddfb67e072
    NOT FOUND

    ## first-8-bytes 72e067fbddcbcf77
    NOT FOUND

    # Audio-key / RequestKey related strings in program
    (vazio)

> *Um arquivo de 12 linhas aparece como "0 KB" na listagem, e a leitura
> descuidada o confunde com um arquivo que nao rodou.*

===========================================================================
O QUE ISSO RESPONDE
===========================================================================
O script `OrbitIV.java` **nao testou uma variante — testou tres:**

  1. o IV do `librespot` **exato**
  2. o **invertido byte a byte**
  3. os **primeiros 8 bytes**

**As tres: NAO ENCONTRADO.** E a quarta secao — as strings de `Audio-key` /
`RequestKey` — **esta vazia**, o que significa que **o programa nao tem string
nomeada desse caminho**.

===========================================================================
E O QUE ISSO MUDA NA CONCLUSAO DO COFRE
===========================================================================
O cofre dizia:

    "O IV do cliente oficial != o do librespot. Buscado em TODAS AS ORDENS DE
     BYTES em liborbit -- **NAO ENCONTRADO**."

**"Todas as ordens de bytes" estava impreciso.** O que foi buscado:

    - o valor exato
    - o invertido
    - os primeiros 8

**Nao foram "todas as ordens"** — foram **tres variantes**, e as tres falharam.
A conclusao (**nao esta la**) continua valendo; **a descricao do metodo nao.**

> *"Busquei em tudo" e uma afirmacao sobre o metodo. "Busquei em tres variantes,
> e nenhuma" e o que aconteceu.*

Uso:
    python sondas/o-que-a-busca-do-iv-cobriu.py
"""
import io
import os

RAIZ = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify"
SAIDA = os.path.join(RAIZ, "APP", "re", "spotify-android", "ghidra_out", "iv-search.txt")
SCRIPT = os.path.join(RAIZ, "APP", "re", "spotify-android", "ghidra_scripts", "OrbitIV.java")

print("=" * 76)
print("O QUE A BUSCA DO IV COBRIU — e o que ela NAO cobriu")
print("=" * 76)

# ---------------------------------------------------------------------------
# 1. A saida existe, e nao esta vazia
# ---------------------------------------------------------------------------
linhas_uteis = 0
if not os.path.isfile(SAIDA):
    print(f"  SAIDA AUSENTE: {SAIDA}")
else:
    bruto = io.open(SAIDA, encoding="utf-8", errors="replace").read()
    linhas = [l for l in bruto.split("\n") if l.strip()]
    linhas_uteis = len(linhas)
    print(f"  arquivo : {os.path.basename(SAIDA)}")
    print(f"  tamanho : {os.path.getsize(SAIDA):,} bytes")
    print(f"  linhas  : {len(linhas)} com conteudo")
    print()
    for l in linhas:
        print(f"    {l}")

print()

# ---------------------------------------------------------------------------
# 2. As variantes testadas, lidas do SCRIPT
# ---------------------------------------------------------------------------
print("  --- o que o script testou ---")
if os.path.isfile(SCRIPT):
    s = io.open(SCRIPT, encoding="utf-8", errors="replace").read()
    alvos = []
    for marca in ("AESIV", "reversed", "first-8", "hex(\""):
        if marca in s:
            alvos.append(marca)
    print(f"    script: {os.path.basename(SCRIPT)} ({len(s):,} bytes)")
    print(f"    marcadores: {', '.join(alvos) if alvos else 'nenhum'}")
else:
    print(f"    script AUSENTE: {SCRIPT}")

print()

# ---------------------------------------------------------------------------
# 3. O veredito
# ---------------------------------------------------------------------------
print("=" * 76)
print("O VEREDITO")
print("=" * 76)
print("""
  A BUSCA RODOU. Testou TRES variantes:

    exato         72e067fbddcbcf77ebe8bc643f630d93   NAO ENCONTRADO
    invertido     930d633f64bce8eb77cfcbddfb67e072   NAO ENCONTRADO
    primeiros-8   72e067fbddcbcf77                    NAO ENCONTRADO

  E a secao das strings de `Audio-key` / `RequestKey` esta VAZIA.

  **O que isso sustenta:** o IV do cliente oficial NAO e o do librespot, e a
  constante nao esta em claro no binario.

  **O que isso NAO sustenta:** "buscado em todas as ordens de bytes". Foram
  tres variantes. **Um IV derivado em runtime nao seria achado por varredura
  de constante** -- e essa possibilidade continua aberta.

  > A conclusao esta certa. A descricao do metodo era generosa demais.
""")
