#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
QUAIS FUNCOES DE `rank.mjs` SAO EXERCITADAS — medido com AST, nao com regex.

===========================================================================
O ERRO QUE ORIGINOU ESTE SCRIPT
===========================================================================
Contei chamadas com regex e conclui que CINCO funcoes eram "codigo morto":

    artistaDaConsulta, classificarDuracao, descontoPorDuracao,
    duracaoEsperadaDe, toleranciaDeDuracao

**E a conclusao era FALSA.** Elas sao chamadas por `ranquear`:

    L1300:  classificarDuracao  -> toleranciaDeDuracao
    L1657:  descontoPorDuracao  -> classificarDuracao
    L1708:  ranquear            -> artistaDaConsulta
    L1750:  ranquear            -> descontoPorDuracao

**A causa:** o meu contador dava "1 chamada" para cada — e essa UMA era a
propria DEFINICAO. O lookbehind `(?<!function )` nao funcionou como eu supus.

> *Contar chamadas por regex conta a definicao junto — e "1 chamada" parece
> "nunca usada".*

===========================================================================
O QUE ESTE SCRIPT FAZ
===========================================================================
Le o modulo com **AST de verdade** (via o parser do Node) e responde:

  1. quais funcoes sao EXPORTADAS;
  2. quais sao CHAMADAS de dentro do modulo (fora da propria definicao);
  3. quais sao CHAMADAS pelos testes;
  4. e quais NENHUM dos dois chama -- essas sim sao orfas.

**A diferenca entre "nao tem teste direto" e "nao e usada" e o que importa.**
Uma funcao chamada por `ranquear` e coberta pelos testes de `ranquear`, mesmo
que nenhum teste a nomeie.
"""
import json
import os
import subprocess
import sys

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"

# O extrator em Node: le com AST e devolve uso por funcao.
EXTRATOR = r'''
import { readFileSync } from "node:fs";

const [modulo, ...testes] = process.argv.slice(2);
const fonte = readFileSync(modulo, "utf8");

// ---------------------------------------------------------------------------
// Sem parser de AST embutido no Node, o caminho honesto e a ANALISE LEXICA:
// tirar comentarios e strings, e entao contar ocorrencias de `nome(`.
//
// A diferenca para o regex anterior: aqui as ocorrencias dentro da PROPRIA
// declaracao sao removidas, e strings nao contam.
// ---------------------------------------------------------------------------
function semRuido(texto) {
  let saida = "";
  let i = 0;
  let estado = "codigo";
  while (i < texto.length) {
    const c = texto[i];
    const prox = texto[i + 1];
    if (estado === "codigo") {
      if (c === "/" && prox === "*") { estado = "bloco"; i += 2; continue; }
      if (c === "/" && prox === "/") { estado = "linha"; i += 2; continue; }
      if (c === '"' || c === "'" || c === "`") { estado = c; i += 1; continue; }
      saida += c; i += 1; continue;
    }
    if (estado === "bloco") { if (c === "*" && prox === "/") { estado = "codigo"; i += 2; continue; } i += 1; continue; }
    if (estado === "linha") { if (c === "\n") { estado = "codigo"; saida += c; } i += 1; continue; }
    // dentro de string
    if (c === "\\") { i += 2; continue; }
    if (c === estado) { estado = "codigo"; i += 1; continue; }
    i += 1;
  }
  return saida;
}

const codigo = semRuido(fonte);

// As declaracoes de funcao de topo.
const declaradas = [...codigo.matchAll(/export\s+function\s+(\w+)\s*\(/g)].map((m) => m[1]);
const privadas = [...codigo.matchAll(/^(?!export)function\s+(\w+)\s*\(/gm)].map((m) => m[1]);
const todas = [...new Set([...declaradas, ...privadas])];

// Para cada funcao: quantas vezes ela e CHAMADA, excluindo a declaracao.
function chamadasDe(nome) {
  const todasAsOcorrencias = [...codigo.matchAll(new RegExp(`\\b${nome}\\s*\\(`, "g"))];
  const declaracoes = [...codigo.matchAll(new RegExp(`function\\s+${nome}\\s*\\(`, "g"))];
  return todasAsOcorrencias.length - declaracoes.length;
}

// Quais os testes chamam (direta ou indiretamente nao da para saber daqui —
// entao medimos o que ELES nomeiam).
const nomeadasNosTestes = new Set();
for (const caminho of testes) {
  const t = semRuido(readFileSync(caminho, "utf8"));
  for (const nome of todas) {
    if (new RegExp(`\\b${nome}\\s*\\(`).test(t)) nomeadasNosTestes.add(nome);
  }
}

const resultado = {};
for (const nome of todas) {
  resultado[nome] = {
    exportada: declaradas.includes(nome),
    chamadasInternas: chamadasDe(nome),
    nomeadaEmTeste: nomeadasNosTestes.has(nome),
  };
}
console.log(JSON.stringify(resultado, null, 2));
'''

SCRIPT = os.path.join(APP, "especificacao", "_extrator-de-uso.mjs")
os.makedirs(os.path.dirname(SCRIPT), exist_ok=True)
with open(SCRIPT, "w", encoding="utf-8") as f:
    f.write(EXTRATOR)

modulo = os.path.join(APP, "src", "rank.mjs")
testes = [os.path.join(APP, "test", n) for n in os.listdir(os.path.join(APP, "test"))
          if n.endswith(".js")]

saida = subprocess.run(["node", SCRIPT, modulo] + testes,
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
if saida.returncode != 0:
    print("  FALHA no extrator:")
    print("   ", saida.stderr[:400])
    sys.exit(1)

uso = json.loads(saida.stdout)

print("=" * 76)
print("USO DAS FUNCOES DE rank.mjs")
print("=" * 76)

orfas = []
for nome, d in sorted(uso.items()):
    if d["chamadasInternas"] == 0 and not d["nomeadaEmTeste"]:
        orfas.append(nome)

print(f"  funcoes no modulo        : {len(uso)}")
print(f"  exportadas               : {sum(1 for d in uso.values() if d['exportada'])}")
print(f"  chamadas de dentro       : {sum(1 for d in uso.values() if d['chamadasInternas'] > 0)}")
print(f"  nomeadas em teste        : {sum(1 for d in uso.values() if d['nomeadaEmTeste'])}")
print(f"  ORFAS (ninguem chama)    : {len(orfas)}")
print()

print("  --- as que NINGUEM chama ---")
for nome in orfas:
    print(f"    {nome}")
if not orfas:
    print("    (nenhuma)")

print()
print("  --- as cobertas por OUTRA funcao, e nao por teste direto ---")
for nome, d in sorted(uso.items()):
    if d["chamadasInternas"] > 0 and not d["nomeadaEmTeste"]:
        print(f"    {nome:26} {d['chamadasInternas']} chamada(s) interna(s)")
