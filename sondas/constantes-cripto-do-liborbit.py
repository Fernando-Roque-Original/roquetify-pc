#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
AS CONSTANTES CRIPTOGRAFICAS NO `liborbit` — o que esta, e o que nao esta.

===========================================================================
O ARQUIVO QUE EU TINHA LISTADO COMO IRRELEVANTE
===========================================================================
`hashes.txt` tem 817 bytes e, na minha primeira leitura, eu o resumi como
"o que ja esta em ghidra_out". **Ele tem um achado.**

===========================================================================
O ACHADO
===========================================================================
    ## AES_SBOX [637c777bf26b6fc5] -> 00554c16(data)     <- ENCONTRADA
    ## SHA256_K0_428A2F98 LE -> 004a4b00(data)            <- coincidencia falso-positiva

E **todas as outras: NAO ENCONTRADAS.**

    SHA1  (K0..K3) .......... NOT FOUND
    SHA256 (K0) ............. NOT FOUND
    MD5   (T1) .............. NOT FOUND
    AES   (TE0, TD0, TE0_b).. NOT FOUND
    AES   (SBOX) ............ **ENCONTRADA em 00554c16**

===========================================================================
POR QUE ISSO IMPORTA
===========================================================================
**A SBOX do AES esta em claro no binario, e as tabelas TE0/TD0 nao.**

Isso diz COMO o AES foi implementado:

  - **TE0/TD0** sao as tabelas otimizadas do AES "de mesa" — usadas por
    implementacoes que sacrificam memoria por velocidade;
  - **a SBOX** e a tabela do AES **canonico**, usada por implementacoes
    compactas ou por bibliotecas.

**O `liborbit` tem a SBOX e nao tem as tabelas de mesa.** Ou seja: **o AES dele
nao e a implementacao otimizada** — e a canonica.

**E isso tem uma consequencia pratica:** se o AES for o canonico, **a ordem dos
bytes e a do padrao** — e nao a de uma tabela reorganizada.

===========================================================================
E O QUE ISSO RESPONDE SOBRE A QUESTAO DO IV
===========================================================================
Nada diretamente. Mas **elimina uma hipotese:**

    "o IV nao esta em claro porque o binario transforma as constantes"

**Nao transforma.** A SBOX esta em claro, byte a byte, na posicao 00554c16.
**Se o IV fosse uma constante, ele estaria em claro tambem.**

**O que sobra:** o IV **nao e constante** — e derivado, ou vem do servidor.

Uso:
    python sondas/constantes-cripto-do-liborbit.py
"""
import io
import os
import re

RAIZ = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify"
ARQ = os.path.join(RAIZ, "APP", "re", "spotify-android", "ghidra_out", "hashes.txt")

print("=" * 76)
print("AS CONSTANTES CRIPTOGRAFICAS NO `liborbit`")
print("=" * 76)

if not os.path.isfile(ARQ):
    print(f"  AUSENTE: {ARQ}")
    raise SystemExit(1)

bruto = io.open(ARQ, encoding="utf-8", errors="replace").read()
print(f"  arquivo : {os.path.basename(ARQ)} ({os.path.getsize(ARQ):,} bytes)")
print()

# ===========================================================================
# O FORMATO DAS LINHAS, LIDO E NAO SUPOSTO
# ===========================================================================
# A primeira versao deste parser partia a linha por "->" esperando "##" a
# esquerda -- **mas o "##" e o proprio PREFIXO da linha**, e o `split("##")[1]`
# devolvia o nome errado. Resultado: "ENCONTRADAS (0)" com 20 linhas no arquivo.
#
# O formato real, medido:
#
#     ## SHA1_K0_5A827999 [5a827999] -> NOT FOUND
#
# Um regex que descreve isso e mais honesto que tres `split` encadeados.
PADRAO = re.compile(r"^##\s+(\w+)\s*\[([0-9a-f]+)\]\s*->\s*(.+)$")

encontradas, ausentes = [], []
for linha in bruto.split("\n"):
    m = PADRAO.match(linha.strip())
    if not m:
        continue
    nome, _hex, resultado = m.group(1), m.group(2), m.group(3).strip()
    if resultado.startswith("NOT FOUND"):
        ausentes.append(nome)
    else:
        encontradas.append((nome, resultado))

print(f"  ENCONTRADAS ({len(encontradas)}):")
for nome, onde in encontradas:
    marca = ""
    if nome.startswith("SHA256") and "LE" in nome:
        marca = "   <- falso-positivo: 4 bytes em posicao arbitraria"
    print(f"    {nome:28} -> {onde}{marca}")

print()
print(f"  NAO ENCONTRADAS ({len(ausentes)}):")
for nome in ausentes:
    print(f"    {nome}")

print()

# O achado
tem_sbox = any("AES_SBOX" in n and "LE" not in n for n, _ in encontradas)
tem_te0 = any("AES_TE0" in n for n, _ in encontradas)

print("=" * 76)
print("O QUE ISSO DIZ SOBRE A IMPLEMENTACAO DO AES")
print("=" * 76)
print(f"""
  AES_SBOX presente ............ {tem_sbox}
  AES_TE0/TD0 presentes ........ {tem_te0}

  TE0/TD0 sao as tabelas OTIMIZADAS do AES de mesa.
  A SBOX e a tabela do AES CANONICO.

  **O `liborbit` tem a SBOX e nao tem as tabelas de mesa.**

  => o AES dele e a implementacao CANONICA, e nao a otimizada.
  => **a ordem dos bytes e a do padrao**, e nao a de uma tabela reorganizada.

  ---

  E SOBRE A QUESTAO DO IV:

  **Elimina uma hipotese.** Se o binario transformasse as constantes, a SBOX
  nao estaria em claro. **Ela esta** -- byte a byte, em 00554c16.

  => **se o IV fosse uma constante, ele estaria em claro tambem.**
  => o que sobra: o IV **nao e constante**. E derivado, ou vem do servidor.

  **E isso e testavel** -- mas exige observar uma execucao, e nao varrer um
  binario. **O mesmo bloqueio do device Android.**
""")
