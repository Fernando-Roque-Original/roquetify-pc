// Extrai a estrutura de FILA dos comandos publicos do Jockie Music.
//
// ===========================================================================
// POR QUE ESTE SCRIPT EXISTE
// ===========================================================================
// O operador pediu:
//
//   "o jockie teria a melhor forma de indexar as playlist pois ele toca musicas
//    de acordo a playlist o problema seria como voce conseguiria as informacoes
//    internas do jockie rea ghidra"
//
// **O backend dele e fechado** (Java/JDA, sem repo publico). **Mas a INTERFACE
// e publica** — `jockiemusic.com/api/commands` devolve 135.194 B de JSON com
// todos os comandos e as opcoes de cada um.
//
// **A "forma de indexar" esta ali, nao no backend.** Este script extrai a
// categoria `Queue State` inteira.
//
// MEDIDO: 17 categorias, e `Queue State` tem 7 comandos.
//
// Roda com: node sondas/extrair-fila-do-jockie.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const ARQUIVO = join(RAIZ, '..', 'ROQUEFITY', '02 - Engenharia', 'provas-re', 'jockie', 'commands.json');

const dados = JSON.parse(readFileSync(ARQUIVO, 'utf8'));

console.log('='.repeat(92));
console.log('A ESTRUTURA DE FILA DO JOCKIE — o que a interface publica revela');
console.log('='.repeat(92));
console.log();
console.log(`  categorias : ${dados.categories.length}`);
console.log(`  unknown    : ${Array.isArray(dados.unknown) ? dados.unknown.length : 0}`);
console.log();

/**
 * Um comando pode vir com `name` ou so com `aliases`. O nome legivel e o
 * primeiro alias quando falta o `name` — e o relatorio diz quando foi assim.
 */
const nomeDe = (c) => c.name ?? (Array.isArray(c.aliases) && c.aliases[0]) ?? '(sem nome)';

for (const cat of dados.categories) {
  const comandos = Array.isArray(cat.commands) ? cat.commands : [];
  console.log('-'.repeat(92));
  console.log(`${cat.name?.toUpperCase() ?? '(sem nome)'}  —  ${comandos.length} comando(s)`);
  console.log('-'.repeat(92));
  if (cat.description) console.log(`  ${cat.description}`);
  console.log();

  for (const c of comandos) {
    const nome = nomeDe(c);
    const aliases = (Array.isArray(c.aliases) ? c.aliases : []).filter((a) => a !== nome);
    console.log(`  ▸ ${nome}${aliases.length ? `  (aliases: ${aliases.join(', ')})` : ''}`);
    if (c.description) {
      // A descricao pode ter varias linhas — indentar todas.
      console.log(`      ${String(c.description).replace(/\n/g, '\n      ')}`);
    }
    for (const o of (Array.isArray(c.options) ? c.options : [])) {
      console.log(`      --${o.name}${o.type ? ` <${o.type}>` : ''}  ${o.description ?? ''}`);
    }
    for (const s of (Array.isArray(c.subCommands) ? c.subCommands : [])) {
      console.log(`      /${s.name ?? '(sub)'}  ${s.description ?? ''}`);
      for (const o of (Array.isArray(s.options) ? s.options : [])) {
        console.log(`          --${o.name}${o.type ? ` <${o.type}>` : ''}  ${o.description ?? ''}`);
      }
    }
    console.log();
  }
}

// ---------------------------------------------------------------------------
// O QUE INTERESSA AO ROQUETIFY — a notacao de POSICAO
// ---------------------------------------------------------------------------
console.log('='.repeat(92));
console.log('A NOTACAO DE POSICAO — e por que ela e melhor que um indice');
console.log('='.repeat(92));
console.log();

// Procura em TODAS as categorias as opcoes que descrevem posicao.
const achados = [];
for (const cat of dados.categories) {
  for (const c of (Array.isArray(cat.commands) ? cat.commands : [])) {
    const texto = `${c.description ?? ''} ${(c.options ?? []).map((o) => o.description ?? '').join(' ')}`;
    if (/\bfirst\b|\blast\b|\bcurrent\b|\+\s*number|-\s*number|relative/i.test(texto)) {
      achados.push({ categoria: cat.name, nome: nomeDe(c), trecho: texto.trim().slice(0, 240) });
    }
  }
}

console.log(`  comandos que usam posicao RELATIVA: ${achados.length}`);
for (const a of achados) {
  console.log();
  console.log(`  [${a.categoria}] ${a.nome}`);
  console.log(`      ${a.trecho}`);
}

console.log();
console.log('='.repeat(92));
console.log('A LEITURA');
console.log('='.repeat(92));
console.log(`
  O Jockie NAO usa indice numerico na interface. Ele usa PALAVRAS:

      first · last · current · +N · -N

  **Por que isto e melhor que "posicao 7":**

    - 'current' funciona sem o usuario saber em que numero esta;
    - '+2' continua valendo mesmo se a fila mudou desde a ultima leitura;
    - um indice absoluto aponta para OUTRA faixa quando algo entra ou sai.

  E a mesma razao pela qual o Roquetify escolheu 'a seguir' em vez de
  'posicao indiceAtual + 1' na interface — o calculo fica do lado de dentro.

  **O que o Roquetify ainda NAO tem, e o Jockie tem:**

    - mover para 'first' / 'last' por PALAVRA (o Roquetify so move por indice)
    - 'swap' entre duas faixas
    - 'sort' por title/author/length com --reverse
    - 'order --fair' (alterna entre usuarios)
    - 'shuffle' com restart / keep-position / upcoming
`);
