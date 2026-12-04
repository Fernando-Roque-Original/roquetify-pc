#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
OS CANARIOS COMPLETOS — entrada literal e saida esperada, prontos para o Kotlin.

===========================================================================
POR QUE SO OS CANARIOS, E COMPLETOS
===========================================================================
O corpus anterior (`rank-corpus.json`) diz **quais casos existem** e o que cada
um cobre. **Nao diz o que eles esperam.**

Os 4 canarios sao diferentes, e por um motivo: eles tem

    entrada LITERAL  ->  um array de faixas com nome, artista e fonte
    saida VERIFICAVEL ->  a ordem e os campos do heroi

**Isso e dado puro.** Nao ha `assert` a traduzir, nao ha `Map` a reconstruir:
o Kotlin le o JSON, roda `ordenarPorIdentidade`, e compara.

===========================================================================
O QUE ESTE SCRIPT EXTRAI
===========================================================================
Para cada canario:
  - o nome
  - a consulta (a string passada a `ordenarPorIdentidade`)
  - as FAIXAS de entrada, com todos os campos
  - a ORDEM esperada, com os campos que os `assert` verificam

**A ordem esperada NAO esta escrita no teste** -- o teste verifica posicoes
especificas ("o heroi", "entre as tres primeiras"). Entao este script
**EXECUTA o codigo** e captura a saida real. O que o Kotlin tem de reproduzir e
o resultado de HOJE, que a suite aprova.

Isso e diferente de "inventar o esperado": se o codigo estiver errado, o corpus
estara errado **do mesmo jeito** -- e os testes continuam sendo a autoridade.
"""
import io
import json
import os
import re
import subprocess
import sys

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"

TESTE = os.path.join(APP, "test", "relevancia.test.js")
SAIDA = os.path.join(APP, "especificacao", "rank-canarios.json")

fonte = io.open(TESTE, encoding="utf-8", errors="surrogateescape").read()

# ---------------------------------------------------------------------------
# 1. Achar os 4 canarios e extrair a entrada
# ---------------------------------------------------------------------------
canarios = []
padrao = re.compile(r"^test\('CANARIO \"([^\"]+)\"([^']*)',\s*\(\)\s*=>\s*\{", re.M)
for m in padrao.finditer(fonte):
    consulta = m.group(1)
    titulo = m.group(2).strip(": ").strip()
    inicio = m.end()
    nivel = 1
    i = inicio
    while i < len(fonte) and nivel > 0:
        if fonte[i] == "{":
            nivel += 1
        elif fonte[i] == "}":
            nivel -= 1
        i += 1
    corpo = fonte[inicio:i - 1]

    # O bloco `const comoVinha = [ ... ];`
    arr = re.search(r"const comoVinha = \[([\s\S]*?)\n  \];", corpo)
    if not arr:
        print(f"  AVISO: {consulta} — nao achei `comoVinha`")
        continue

    # Cada `faixa("nome", "artista", "fonte", { extras })`
    faixas = []
    for f in re.finditer(
        r'faixa\(\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*(?:,\s*(\{[^}]*\}))?\s*\)',
        arr.group(1),
    ):
        extra = {}
        if f.group(4):
            for kv in re.finditer(r'(\w+):\s*("([^"]*)"|\d+|true|false)', f.group(4)):
                v = kv.group(3) if kv.group(3) is not None else kv.group(2)
                extra[kv.group(1)] = v
        faixas.append({
            "name": f.group(1), "creator": f.group(2), "source": f.group(3), **extra,
        })

    # A chamada: `ordenarPorIdentidade("...", comoVinha, ESCOPOS)`
    ch = re.search(r"ordenarPorIdentidade\(\s*\"([^\"]*)\"", corpo)
    canarios.append({
        "nome": consulta,
        "titulo": titulo,
        "consulta": ch.group(1) if ch else consulta,
        "entrada": faixas,
    })

print(f"  canarios encontrados: {len(canarios)}")
for c in canarios:
    print(f"    {c['nome']:28} {len(c['entrada'])} faixas, consulta=\"{c['consulta']}\"")

# ---------------------------------------------------------------------------
# 2. Executar o codigo REAL e capturar a ordem que ele produz hoje
# ---------------------------------------------------------------------------
RUNNER = r'''
import { readFileSync } from "node:fs";
import { ordenarPorIdentidade } from "../src/rank.mjs";

const ESCOPOS = new Map([
  ["soundcloud", { audioScope: "full", seekable: true, truncatedAt: 0 }],
  ["audius", { audioScope: "full", seekable: true, truncatedAt: 0 }],
  ["bandcamp", { audioScope: "full", seekable: true, truncatedAt: 0 }],
  ["internet-archive", { audioScope: "full", seekable: true, truncatedAt: 0 }],
  ["youtube-music", { audioScope: "partial", seekable: false, truncatedAt: 917504 }],
  ["deezer", { audioScope: "preview", seekable: false, truncatedAt: 0 }],
  ["itunes", { audioScope: "preview", seekable: false, truncatedAt: 0 }],
  ["musicbrainz", { audioScope: "metadata", seekable: false, truncatedAt: 0 }]
]);

const entrada = JSON.parse(readFileSync(process.argv[2], "utf8"));
const saida = entrada.map((c) => {
  const faixas = c.entrada.map((f) => ({
    id: `${f.source}:${f.name}:${f.creator}`, type: "tracks",
    durationSeconds: 200, ...f,
  }));
  const ordenado = ordenarPorIdentidade(c.consulta, faixas, ESCOPOS);
  return {
    ...c,
    esperado: ordenado.map((i) => ({
      name: i.name, creator: i.creator, source: i.source,
      variantType: i.variantType ?? null,
    })),
  };
});
console.log(JSON.stringify(saida, null, 2));
'''

RUNNER_PATH = os.path.join(APP, "especificacao", "_rodar-canarios.mjs")
io.open(RUNNER_PATH, "w", encoding="utf-8").write(RUNNER)

entrada_path = os.path.join(APP, "especificacao", "_entrada-canarios.json")
io.open(entrada_path, "w", encoding="utf-8").write(json.dumps(canarios, ensure_ascii=False))

r = subprocess.run(["node", RUNNER_PATH, entrada_path], cwd=APP,
                   capture_output=True, text=True, encoding="utf-8", errors="replace")
if r.returncode != 0:
    print("  FALHA ao rodar o rank sobre os canarios:")
    print("   ", r.stderr[:500])
    sys.exit(1)

comSaida = json.loads(r.stdout)

# ---------------------------------------------------------------------------
# 3. O corpus final
# ---------------------------------------------------------------------------
corpus = {
    "_leia": (
        "Os 4 canarios de rank.mjs com ENTRADA LITERAL e SAIDA ESPERADA. "
        "A saida e o resultado REAL do codigo que a suite aprova -- e nao um "
        "esperado escrito a mao. O Kotlin le este JSON, roda o proprio "
        "`ordenarPorIdentidade`, e compara a ordem."
    ),
    "geradoDe": "test/relevancia.test.js",
    "autoridadeDosTestes": "test/relevancia.test.js — este arquivo e uma traducao, nao a fonte",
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
    "canarios": [],
}

for c in comSaida:
    corpus["canarios"].append({
        "nome": c["nome"],
        "titulo": c["titulo"],
        "consulta": c["consulta"],
        "entrada": c["entrada"],
        "esperado": c["esperado"],
        "oQueProva": [
            "o heroi nao e cover nem remix",
            "a gravacao oficial fica entre as tres primeiras",
        ],
    })

os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
io.open(SAIDA, "w", encoding="utf-8").write(json.dumps(corpus, ensure_ascii=False, indent=2))

# Limpar os temporarios
for tmp in (RUNNER_PATH, entrada_path):
    try:
        os.unlink(tmp)
    except OSError:
        pass

print(f"  corpus dos canarios: {SAIDA}")
for c in corpus["canarios"]:
    h = c["esperado"][0]
    print(f"    {c['nome']:28} heroi -> {h['name'][:26]!r} / {h['creator'][:16]!r} / {h['variantType']}")
