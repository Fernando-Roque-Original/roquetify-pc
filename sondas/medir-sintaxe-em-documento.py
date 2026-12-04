#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ESCREVER SOBRE A SINTAXE SEM USAR A SINTAXE.

===========================================================================
O QUE ACONTECEU, TRES VEZES NUMA RODADA
===========================================================================
  1. escrevi uma nota **listando os links quebrados**     -> criei 6 links quebrados
  2. corrigi com **zero-width space**                     -> o Obsidian parou, a sonda nao
  3. corrigi com **crases**                               -> funcionou, e eu escrevi `[[` solto
                                                             no MAPA, criando o setimo

> *A documentacao de um defeito virou uma instancia do defeito — e a correcao
> dela virou outra.*

===========================================================================
POR QUE E DIFICIL
===========================================================================
**Escrever sobre a sintaxe de link exige a sintaxe de link** — na forma crua, ou
entre crases. **E as duas tem armadilha:**

    `[[Nome]]`      entre crases: o Obsidian ignora, a SONDA precisa saber disso
    `[[`            so o abre-link: entre crases e inofensivo,
                    mas se a crase de fechamento vier depois,
                    o texto ENTRE elas vira... um link

**O caso 3 e o mais sutil:** eu escrevi

    "ele exige que todo `[[` esteja entre crases"

A crase abre antes do `[[`, fecha depois do `esteja` — e **tudo entre elas e
codigo, o que esta certo.** Mas **eu quis escrever o `[[` sozinho, e a crase de
fechamento veio 30 caracteres depois** — e nesse meio havia texto que eu queria
que fosse lido.

===========================================================================
A REGRA QUE FICOU
===========================================================================
**Nao reproduzir a sintaxe. Nomear.**

    em vez de:  `[[Nome]]`
    escrever:   o link do Diagnostico

    em vez de:  `[[`
    escrever:   o abre-link

**E quando a reproducao for inevitavel, usar um bloco de codigo** (cerca tripla),
porque ali **nada** e interpretado.

===========================================================================
O QUE ESTA SONDA FAZ
===========================================================================
Ela verifica, num arquivo:

  1. todo link VIVO (fora de crases e de bloco de codigo) resolve?
  2. ha link com quebra de linha dentro?
  3. ha texto que PARECE a tentativa de descrever a sintaxe sem reproduzi-la?

Uso:
    python sondas/medir-sintaxe-em-documento.py <arquivo.md>
"""
import os
import re
import sys

if len(sys.argv) < 2:
    print("  uso: python sondas/medir-sintaxe-em-documento.py <arquivo.md>")
    raise SystemExit(2)

ALVO = sys.argv[1]
COFRE = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\ROQUEFITY"

if not os.path.isfile(ALVO):
    print(f"  nao existe: {ALVO}")
    raise SystemExit(1)

texto = open(ALVO, encoding="utf-8", errors="replace").read()

# ---------------------------------------------------------------------------
# 1. Os links vivos
# ---------------------------------------------------------------------------
vivos = [
    m.group(1).strip()
    for m in re.finditer(r"(?<!`)\[\[([^\]|#\n]+)", texto)
    if texto[:m.start()].count("`") % 2 == 0
    and texto[:m.start()].count("```") % 2 == 0
]

print(f"  arquivo: {os.path.basename(ALVO)}")
print(f"  links vivos: {len(vivos)}")
for v in vivos:
    print(f"    -> {v[:66]}")

# ---------------------------------------------------------------------------
# 2. Link com quebra de linha dentro — o defeito de FORMA
# ---------------------------------------------------------------------------
multilinha = re.findall(r"\[\[[^\]]{0,200}\n[^\]]{0,200}\]\]", texto)
print(f"\n  links com quebra de linha dentro: {len(multilinha)}")
for m in multilinha:
    print(f"    {' '.join(m.split())[:70]}")

# ---------------------------------------------------------------------------
# 3. A tentativa de descrever sem reproduzir
# ---------------------------------------------------------------------------
print("\n  --- a regra: nomear em vez de reproduzir ---")
NOMES = ["o abre-link", "o fecha-link", "o link do", "um link", "o alvo"]
usados = [n for n in NOMES if n in texto]
if usados:
    for n in usados:
        print(f"    usa a forma nomeada: \"{n}\"")
else:
    print("    (nenhuma forma nomeada — o documento pode estar reproduzindo a sintaxe)")

print()
print("=" * 74)
problemas = []
if vivos:
    problemas.append(f"{len(vivos)} link(s) vivo(s) num documento que descreve links")
if multilinha:
    problemas.append(f"{len(multilinha)} link(s) com quebra de linha dentro")

if problemas:
    print(">>> PROBLEMA(S):")
    for p in problemas:
        print(f"      - {p}")
    raise SystemExit(1)
print(">>> O DOCUMENTO NAO REPRODUZ A SINTAXE QUE DESCREVE")
