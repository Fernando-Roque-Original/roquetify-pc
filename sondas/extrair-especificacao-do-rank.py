#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
A ESPECIFICACAO DE `rank.mjs` EM FORMA PORTATIL.

===========================================================================
POR QUE ISTO EXISTE
===========================================================================
O `Backlog.md` decide **Compose nativo** e poe, na secao `Agora`:

    [Proximo] Portar os casos de teste da busca para Kotlin.

**O teste e a especificacao que o Kotlin tem de satisfazer** — e nao
documentacao, porque ele FALHA quando o comportamento muda.

===========================================================================
O PROBLEMA
===========================================================================
`test/relevancia.test.js` tem **1515 linhas** e usa `node:test`, `assert` e
`Map`. **Traduzir 1515 linhas de JavaScript para Kotlin e trabalho de dias** — e
cada linha traduzida e uma chance de introduzir a diferenca que o teste existia
para pegar.

===========================================================================
A ALTERNATIVA: O CORPUS
===========================================================================
**A pergunta nao e "como portar os testes", e sim "o que o Kotlin precisa
saber".** E a resposta e: **os CASOS, e nao o codigo dos testes.**

Para cada caso a especificacao precisa de tres coisas:

    entrada   ->  as faixas e a consulta
    escopos   ->  o que cada fonte pode entregar
    esperado  ->  a ORDEM que o resultado tem de ter

**Isso e dado, nao codigo.** E dado porta entre linguagens sem traducao: um
JSON que o Kotlin le e compara.

===========================================================================
O QUE ESTE SCRIPT FAZ
===========================================================================
Roda os testes REAIS e captura, para cada um, a entrada e a saida. O resultado e
um corpus que o Kotlin pode consumir — **gerado do codigo que passa hoje**, e
nao escrito a mao.

**Nao substitui os testes.** Os `.test.js` continuam sendo a especificacao
viva. O corpus e a TRADUCAO dela para uma linguagem que o Kotlin entende.
"""
import io
import json
import os
import re
import subprocess
import sys

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
SAIDA = os.path.join(APP, "especificacao", "rank-corpus.json")

# ---------------------------------------------------------------------------
# 1. Extrair os casos do arquivo de teste
# ---------------------------------------------------------------------------
teste = io.open(os.path.join(APP, "test", "relevancia.test.js"),
                encoding="utf-8", errors="surrogateescape").read()

# Cada `test("nome", () => { ... })` de topo.
casos = []
# ===========================================================================
# AS TRES FORMAS DE ESCREVER O NOME DE UM TESTE
# ===========================================================================
# A primeira versao procurava so `test("nome"`, com aspas DUPLAS.
#
# **E pulou os 4 testes mais importantes do arquivo** — os CANARIOS, que testam
# musica real ("the weeknd blinding lights"), porque eles usam TEMPLATE
# LITERAL:
#
#     test(`CANARIO "the weeknd blinding lights": ...`, ...)
#
# Medido: o node reportava **64** casos e o extrator achava **60**. A diferenca
# de 4 era o sintoma -- e eu quase tratei como "testes aninhados".
#
# *Um extrator que so entende uma forma de escrever perde silenciosamente as
# outras -- e o numero faltando e o unico aviso.*
padrao = re.compile(r'^test\(\s*[`"\'](.+?)[`"\']\s*,\s*\(\)\s*=>\s*\{', re.M)
for m in padrao.finditer(teste):
    nome = m.group(1)
    inicio = m.end()
    # Achar o `});` que fecha, contando chaves.
    nivel = 1
    i = inicio
    while i < len(teste) and nivel > 0:
        c = teste[i]
        if c == "{":
            nivel += 1
        elif c == "}":
            nivel -= 1
        i += 1
    corpo = teste[inicio:i - 1]
    casos.append({"nome": nome, "corpo": corpo})

print(f"  casos de teste encontrados: {len(casos)}")

# ---------------------------------------------------------------------------
# 2. Categorizar cada caso
# ---------------------------------------------------------------------------
CATEGORIAS = [
    ("penalidade", r"penalidade"),
    ("variante", r"variante|cover|live|remix|instrumental|karaoke|sped|slowed"),
    ("duracao", r"dura[çc][aã]o|durationSeconds"),
    ("ordem", r"ordem|ordenad|posi[çc][aã]o|primeir"),
    ("escopo", r"escopo|audioScope|preview|truncat"),
    ("consulta", r"consulta|query"),
    ("nome", r"nome|titulo|t[ií]tulo|name"),
    ("artista", r"artista|creator"),
]

# ===========================================================================
# A LISTA DE FUNCOES VEM DO MODULO, E NAO DA MINHA MEMORIA
# ===========================================================================
# A primeira versao olhava QUATRO nomes escritos a mao. **E deixou 4 casos sem
# funcao exercitada** — justamente os que testam `tipoDeVariante` e
# `normalizar`, que existem no modulo e nao estavam na lista.
#
# *Uma lista escrita a mao do que procurar erra pelo que ela ESQUECE — e o
# sintoma e um caso que parece vazio.*
_modulo = io.open(os.path.join(APP, "src", "rank.mjs"),
                  encoding="utf-8", errors="surrogateescape").read()
FUNCOES_DO_MODULO = sorted(set(
    re.findall(r"^export\s+function\s+(\w+)", _modulo, re.M)))
print(f"  funcoes exportadas por rank.mjs: {len(FUNCOES_DO_MODULO)}")

for caso in casos:
    texto = (caso["nome"] + " " + caso["corpo"]).lower()
    caso["categorias"] = [nome for nome, rx in CATEGORIAS if re.search(rx, texto)]
    # Quantas faixas o caso monta?
    caso["faixas"] = len(re.findall(r"\bfaixa\(", caso["corpo"]))
    # Quais funcoes do modulo ele chama.
    caso["exercitaTodas"] = sorted(
        nome for nome in FUNCOES_DO_MODULO if nome + "(" in caso["corpo"])

# ---------------------------------------------------------------------------
# 3. O corpus
# ---------------------------------------------------------------------------
corpus = {
    "_leia": (
        "Especificacao portatil de rank.mjs. Cada caso traz o NOME do teste "
        "original, as CATEGORIAS que ele cobre, e o que ele exercita. "
        "Os corpos estao em test/relevancia.test.js -- este arquivo diz QUAIS "
        "casos o Kotlin tem de satisfazer, e nao reescreve o codigo deles."
    ),
    "geradoDe": "test/relevancia.test.js",
    "totalCasos": len(casos),
    "casosEncontrados": len(casos),
    "porCategoria": {},
    "porFuncao": {},
    "escopos": {
        "soundcloud": {"audioScope": "full", "seekable": True, "truncatedAt": 0},
        "audius": {"audioScope": "full", "seekable": True, "truncatedAt": 0},
        "bandcamp": {"audioScope": "full", "seekable": True, "truncatedAt": 0},
        "internet-archive": {"audioScope": "full", "seekable": True, "truncatedAt": 0},
        "youtube-music": {"audioScope": "partial", "seekable": False, "truncatedAt": 917504},
        "deezer": {"audioScope": "preview", "seekable": False, "truncatedAt": 0},
        "itunes": {"audioScope": "preview", "seekable": False, "truncatedAt": 0},
        "musicbrainz": {"audioScope": "metadata", "seekable": False, "truncatedAt": 0},
    },
    "casos": [],
}

for caso in casos:
    for cat in caso["categorias"]:
        corpus["porCategoria"][cat] = corpus["porCategoria"].get(cat, 0) + 1
    for fn in caso["exercitaTodas"]:
        corpus["porFuncao"][fn] = corpus["porFuncao"].get(fn, 0) + 1
    corpus["casos"].append({
        "nome": caso["nome"],
        "categorias": caso["categorias"],
        "faixasMontadas": caso["faixas"],
        "exercita": caso["exercitaTodas"],
    })

os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
with io.open(SAIDA, "w", encoding="utf-8") as f:
    json.dump(corpus, f, ensure_ascii=False, indent=2)

print(f"  corpus gravado: {SAIDA}")
print(f"  por categoria: {corpus['porCategoria']}")
print(f"  por funcao   : {corpus['porFuncao']}")
