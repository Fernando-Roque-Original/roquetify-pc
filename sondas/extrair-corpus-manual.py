#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
O CORPUS MANUAL DO USUARIO, EXTRAIDO DO BACKUP.

===========================================================================
A DESCOBERTA
===========================================================================
O plano pede:

    "Capturar casos manuais do usuario e ampliar corpus independente."

**O caminho ja existe, e eu nao tinha visto:**

    usuario escolhe gravacao  ->  recordingChoices.save
    escolhas vao no BACKUP    ->  library-backup.mjs:79
    usuario exporta o backup  ->  library-backup-ui
    **as escolhas estao no JSON exportado**

**O corpus manual nao precisa de funcionalidade nova.** Ele precisa deste
script: ler um backup exportado e transformar as escolhas em casos de corpus.

===========================================================================
POR QUE ISSO E O QUE O PLANO PEDE
===========================================================================
As escolhas tem as duas metades de um caso de corpus:

    identity  ->  o que o usuario PEDIU (id, fonte, nome, artista, isrc, duracao)
    choice    ->  a gravacao CERTA (videoId, nome, artista, duracao)

**E a referencia vem de FORA do resolvedor** — veio da pessoa. E exatamente o
que o corpus de 30 faz a mao.

===========================================================================
O QUE ESTE SCRIPT NAO FAZ
===========================================================================
**Nao ajusta pesos, e nao escreve no corpus de 30.** Ele EXTRAI e CONTA, para o
operador decidir o que incorporar.

Uso:
    python sondas/extrair-corpus-manual.py <backup.json> [saida.json]
"""
import io
import json
import os
import sys

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"

# ---------------------------------------------------------------------------
# 1. Ler o backup
# ---------------------------------------------------------------------------
if len(sys.argv) < 2:
    print(__doc__)
    print("  ERRO: passe o caminho de um backup exportado pelo app.")
    sys.exit(1)

caminho = sys.argv[1]
if not os.path.isfile(caminho):
    print(f"  ERRO: {caminho} nao existe.")
    sys.exit(1)

# `utf-8-sig` remove o BOM se houver. **O arquivo pode vir de qualquer editor**
# — e um backup de 9 KB que falha por causa de tres bytes invisiveis e um
# extrator que culpa o usuario.
with io.open(caminho, encoding="utf-8-sig") as f:
    backup = json.load(f)

if backup.get("format") != "roquetify-library":
    formato = backup.get("format") if isinstance(backup, dict) else type(backup).__name__
    print(f"  ERRO: formato `{formato}` — esperado `roquetify-library`.")
    sys.exit(1)

escolhas = backup.get("recordingChoices")
if escolhas is None:
    print("  Este backup NAO tem escolhas de gravacao.")
    print("  -> o usuario ainda nao corrigiu nenhuma gravacao, ou")
    print("  -> o backup e de antes do recurso existir.")
    sys.exit(0)

print("=" * 76)
print("CORPUS MANUAL — extraido do backup do usuario")
print("=" * 76)
print(f"  backup    : {os.path.basename(caminho)}")
print(f"  escolhas  : {len(escolhas)}")
print()

# ---------------------------------------------------------------------------
# 2. Transformar cada escolha num caso
# ---------------------------------------------------------------------------
casos = []
for entrada in escolhas:
    try:
        ident = json.loads(entrada["identity"])
        esc = entrada["choice"]
    except (KeyError, TypeError, ValueError) as e:
        print(f"  AVISO: entrada invalida ignorada ({e})")
        continue

    # A identidade tem SEIS campos, na ordem que `recordingIdentity` monta.
    id_resultado, fonte, nome, artista, isrc, duracao = (
        list(ident) + ["", "", "", "", "", 0])[:6]

    casos.append({
        "kind": "manual-do-usuario",
        "note": "Correcao feita pelo usuario no dialogo 'Escolher gravacao'.",
        # O que o resolvedor tinha entregue — e que o usuario recusou.
        "pedido": {
            "idDoResultado": id_resultado,
            "fonteDoResultado": fonte,
            "title": nome,
            "artist": artista,
            "isrc": isrc,
            "durationSeconds": duracao,
        },
        # A gravacao que o usuario disse ser a certa. **Referencia externa.**
        "reference": esc.get("videoId", ""),
        "expect": "top1",
        "escolhida": {
            "name": esc.get("name", ""),
            "creator": esc.get("creator", ""),
            "durationSeconds": esc.get("durationSeconds", 0),
        },
    })

print(f"  {len(casos)} caso(s) extraido(s)")
print()
for c in casos[:8]:
    print(f"    pedido : {c['pedido']['title'][:36]!r} / {c['pedido']['artist'][:20]!r}")
    print(f"    certo  : {c['reference']}  ({c['escolhida']['name'][:30]!r})")
    print()

if not casos:
    sys.exit(0)

# ---------------------------------------------------------------------------
# 3. O corpus, no formato do corpus de 30
# ---------------------------------------------------------------------------
corpus = {
    "_leia": (
        "Corpus MANUAL: cada caso e uma correcao feita por uma pessoa no "
        "dialogo 'Escolher gravacao'. A referencia vem de FORA do resolvedor "
        "— e o oposto do corpus de regressao, que e gerado do codigo."
    ),
    "origem": "backup exportado pelo app (library-backup.mjs)",
    "geradoDe": os.path.basename(caminho),
    "rules": [
        "A referencia veio do USUARIO, e nao do resolvedor.",
        "Nenhum peso do ranking foi ajustado para caber nestes casos.",
        "Um caso aqui significa: para ESTE pedido, o usuario disse que a certa e ESTA.",
    ],
    "totalCasos": len(casos),
    "references": casos,
}

saida = sys.argv[2] if len(sys.argv) > 2 else os.path.join(
    APP, "test", "fixtures", "corpus-manual.json")

os.makedirs(os.path.dirname(saida), exist_ok=True)
with io.open(saida, "w", encoding="utf-8") as f:
    json.dump(corpus, f, ensure_ascii=False, indent=2)

print("=" * 76)
print(f"  gravado: {saida}")
print()
print("  AO INCORPORAR AO CORPUS DE 30, confira caso a caso:")
print("    - o pedido descreve a mesma consulta do caso de 30?")
print("    - a referencia concorda com a que ja esta la?")
print("  Se discordar, e um ACHADO: ou o corpus esta errado, ou a correcao foi engano.")
