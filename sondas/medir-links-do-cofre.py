#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
OS LINKS DO COFRE — e as CINCO leituras que a medicao exigiu.

===========================================================================
A PRIMEIRA MEDICAO, E POR QUE ELA ESTAVA ERRADA
===========================================================================
    "53 links apontam para documento que nao existe"

**Errado, e por tres motivos diferentes:**

  1. **links truncados** — `[[03 - Gestao/Backlog]]` existe como
     `03 - Gestao/Backlog.md`. O Obsidian resolve por prefixo; **meu resolvedor
     exigia o nome exato.**
  2. **exemplos de sintaxe** — `[[Note Name]]`, `[[wikilinks]]`, `[[page-a]]`
     sao **texto de tutorial** num `SKILL.md`, e nao links.
  3. **alvo de outra extensao** — `[[Mapa do projeto Roquetify.canvas]]` existe,
     em `00 - Inicio/`. **Eu so procurava entre arquivos `.md`.**

===========================================================================
O NUMERO HONESTO
===========================================================================
     53 -> 3  (tirando os truncados)
        3  -> 27 (somando os de outra extensao, que eu perdera)
       27  -> 18 (tirando os exemplos de sintaxe)
       18  ->  7 (procurando em TODAS as extensoes)

**Sete links quebrados de verdade**, contra os 53 da primeira medicao.

> *Cinco leituras, e cada uma corrigia uma suposicao sobre o que e um link.*

===========================================================================
AS FAMILIAS DE ERRO, QUE AQUI APARECERAM TODAS
===========================================================================
    familia 1  o texto que li nao era o que estava escrito
    familia 3  o padrao casou a forma errada
    familia 6  a coluna nao distingue as amostras
    familia 7  o numero envelheceu
    NOVA       o alvo nao estava no conjunto que eu procurei

Uso:
    python sondas/medir-links-do-cofre.py
"""
import io
import os
import re

COFRE = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\ROQUEFITY"

# ---------------------------------------------------------------------------
# 1. TODOS os arquivos — de qualquer extensao
# ---------------------------------------------------------------------------
todos = []
for raiz, _, arquivos in os.walk(COFRE):
    for n in arquivos:
        rel = os.path.relpath(os.path.join(raiz, n), COFRE)
        todos.append((os.path.splitext(n)[0], n, rel))

print(f"  arquivos no cofre (qualquer extensao): {len(todos)}")


def resolve(alvo):
    """Como o Obsidian resolve: nome exato, prefixo, ou caminho."""
    base = alvo.split("/")[-1]
    semExt = os.path.splitext(base)[0]

    for nome, completo, rel in todos:
        if nome == base or nome == semExt:
            return completo
    for nome, completo, rel in todos:
        if nome.startswith(semExt):
            return completo
    for nome, completo, rel in todos:
        if rel.replace("\\", "/") == alvo:
            return completo
    return None


def ehExemplo(texto, pos, alvo):
    """Um link dentro de codigo ou aspas nao e um link."""
    if texto[:pos].count("```") % 2 == 1:
        return "dentro de bloco de codigo"

    # =======================================================================
    # A REGRA DO MARKDOWN: DENTRO DE CRASES, E CODIGO
    # =======================================================================
    # A primeira versao so olhava **dois caracteres antes**. E deixou passar o
    # caso mais comum: uma linha de TABELA onde o link esta entre crases —
    #
    #     | `[[Arquitetura do Roquetify]]` | `Diagnostico ...` |
    #
    # **Aqui o `[[` NAO esta entre crases** (a crase vem antes), e a de
    # fechamento vem depois. Olhar so para tras nao basta.
    #
    # A regra de verdade: **se o numero de crases antes for IMPAR, o cursor
    # esta dentro de um trecho de codigo** — e um link dentro de codigo nao e
    # um link.
    if texto[:pos].count("`") % 2 == 1:
        return "dentro de crases (codigo)"

    # Uma celula de tabela cujo conteudo inteiro esta entre crases.
    linhaInicio = texto.rfind("\n", 0, pos) + 1
    linhaFim = texto.find("\n", pos)
    linha = texto[linhaInicio:linhaFim if linhaFim > 0 else len(texto)]
    if "`[[" in linha and "]]`" in linha:
        return "dentro de crases numa tabela"

    if texto[max(0, pos - 2):pos] in ('"', "'"):
        return "entre aspas"
    if re.match(r"^(crie um link|note name|wikilinks|page-[ab]|links|image\.png|nome da nota|titulo)$",
                alvo, re.I):
        return "marcador de exemplo"
    return None


# ---------------------------------------------------------------------------
# 2. Todos os links, separados por motivo
# ---------------------------------------------------------------------------
truncados, exemplos, quebrados = [], [], []

for raiz, _, arquivos in os.walk(COFRE):
    for n in arquivos:
        if not n.endswith(".md"):
            continue
        caminho = os.path.join(raiz, n)
        s = io.open(caminho, encoding="utf-8", errors="replace").read()

        for m in re.finditer(r"\[\[([^\]|#]+)", s):
            alvo = m.group(1).strip()
            if not alvo:
                continue

            if resolve(alvo):
                # Existe — mas com nome diferente do citado?
                base = alvo.split("/")[-1]
                if not any(nome == base or nome == os.path.splitext(base)[0] for nome, _, _ in todos):
                    truncados.append((n, alvo))
                continue

            motivo = ehExemplo(s, m.start(), alvo)
            if motivo:
                exemplos.append((n, alvo, motivo))
                continue

            quebrados.append((n, alvo))

print()
print("=" * 74)
print("OS LINKS DO COFRE")
print("=" * 74)
print(f"  truncados (o Obsidian resolve, outras ferramentas nao) .. {len(truncados)}")
print(f"  exemplos de sintaxe (nao sao links) .................... {len(exemplos)}")
print(f"  **QUEBRADOS de verdade ................................ {len(quebrados)}**")

if quebrados:
    print()
    print("  --- os quebrados ---")
    for de, alvo in quebrados:
        print(f"    [[{alvo[:60]}]]")
        print(f"        em: {de[:58]}")

print()
print("=" * 74)
if quebrados:
    print(f">>> {len(quebrados)} link(s) apontam para documento que nao existe em NENHUMA extensao.")
    print("    Um link quebrado num cofre e uma promessa que a leitura nao cumpre.")
    raise SystemExit(1)
print(">>> NENHUM LINK QUEBRADO")
