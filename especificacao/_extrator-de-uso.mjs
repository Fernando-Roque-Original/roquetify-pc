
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
