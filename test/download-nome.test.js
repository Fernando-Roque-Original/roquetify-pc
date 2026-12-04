// language: JavaScript, file: download-nome.test.js
//
// A FRONTEIRA DE ESCRITA EM DISCO
// ---------------------------------------------------------------------------
// O download em arquivo passa a ser escrito pelo processo principal do
// Electron, a pedido do renderer. O renderer influencia um caminho de escrita
// em disco — e essa e a fronteira que este modulo defende.
//
// Todos os casos abaixo foram escritos como ATAQUE, nao como uso normal:
// travessia de diretorio, nome de dispositivo do Windows, caractere de
// controle, colisao silenciosa.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  nomeDeArquivo,
  limparSegmento,
  extensaoDe,
  validarTamanho,
  nomeSemColisao,
  TAMANHO_MAXIMO,
} from "../src/download-nome.mjs";

// ---------------------------------------------------------------------------
// TRAVESSIA DE DIRETORIO
// ---------------------------------------------------------------------------

test("travessia: separadores nao sobrevivem ao nome", () => {
  const nome = nomeDeArquivo({ artista: "../../etc", titulo: "../../../../passwd", id: "x" });
  assert.ok(nome);
  assert.equal(nome.includes("/"), false, "barra nao pode sobrar");
  assert.equal(nome.includes("\\"), false, "barra invertida nao pode sobrar");
  assert.equal(nome.includes(".."), false, "dois pontos consecutivos nao podem sobrar");
  assert.match(nome, /\.m4a$/);
});

test("travessia: nome relativo nao escapa da pasta", () => {
  // O caso classico: o atacante espera que o nome seja tratado como caminho.
  for (const sujo of ["..", ".", "../", "..\\", "....//", "%2e%2e%2f"]) {
    const limpo = limparSegmento(sujo);
    assert.equal(limpo.includes("/"), false, `${sujo} -> barra`);
    assert.equal(limpo.includes("\\"), false, `${sujo} -> barra invertida`);
    assert.notEqual(limpo, "..", `${sujo} -> virou travessia`);
    assert.notEqual(limpo, ".", `${sujo} -> virou diretorio atual`);
  }
});

// ---------------------------------------------------------------------------
// CARACTERES RESERVADOS E NOMES DE DISPOSITIVO
// ---------------------------------------------------------------------------

test("reservados: os nove caracteres proibidos do Windows sao removidos", () => {
  const nome = nomeDeArquivo({
    artista: 'AC/DC',
    titulo: 'Back <in> "Black": a|b?c*d',
    id: "abc123",
  });
  assert.ok(nome);
  for (const proibido of ['<', '>', ':', '"', '/', '\\', '|', '?', '*']) {
    assert.equal(nome.includes(proibido), false, `sobrou ${proibido}`);
  }
});

test("reservados: caracteres de controle nao passam", () => {
  const nome = nomeDeArquivo({ artista: "A\u0000B", titulo: "C\u001fD\u007fE", id: "x" });
  assert.ok(nome);
  assert.equal(/[\u0000-\u001f\u007f]/.test(nome), false, "caractere de controle sobrou");
});

test("reservados: nome de dispositivo do Windows ganha sufixo", () => {
  // `CON.m4a` nao e criavel no Windows: o SO interpreta como o console.
  for (const reservado of ["CON", "PRN", "NUL", "COM1", "LPT1", "aux"]) {
    const limpo = limparSegmento(reservado);
    assert.notEqual(limpo.toLowerCase(), reservado.toLowerCase(), `${reservado} continua reservado`);
    assert.ok(limpo.length > reservado.length, `${reservado} precisava de sufixo`);
  }
});

test("reservados: ponto e espaco nas pontas nao sobrevivem", () => {
  // No Windows um nome terminado em ponto perde o ponto em silencio — o
  // arquivo grava com nome diferente do que o app acha que gravou.
  assert.equal(limparSegmento("nome."), "nome");
  assert.equal(limparSegmento("nome..."), "nome");
  assert.equal(limparSegmento("  nome  "), "nome");
  assert.equal(limparSegmento(".oculto"), "oculto");
});

// ---------------------------------------------------------------------------
// COLISAO — O DEFEITO MAIS CARO, PORQUE E SILENCIOSO
// ---------------------------------------------------------------------------

test("colisao: duas gravacoes da mesma faixa NAO se sobrescrevem", () => {
  // Ao vivo e estudio tem o mesmo artista e o mesmo titulo. Sem o sufixo de
  // identidade, a segunda apagaria a primeira.
  const aoVivo = nomeDeArquivo({ artista: "Froid", titulo: "Fran's Cafe", id: "youtube:AAA111", mimeType: "audio/mp4" });
  const estudio = nomeDeArquivo({ artista: "Froid", titulo: "Fran's Cafe", id: "youtube:BBB222", mimeType: "audio/mp4" });
  assert.notEqual(aoVivo, estudio, "ids diferentes precisam gerar nomes diferentes");
});

test("colisao: nomeSemColisao acrescenta sufixo numerico", () => {
  const usados = new Set(["Froid - Frans Cafe.m4a"]);
  const proximo = nomeSemColisao("Froid - Frans Cafe.m4a", usados);
  assert.equal(proximo, "Froid - Frans Cafe (2).m4a");

  usados.add(proximo);
  assert.equal(nomeSemColisao("Froid - Frans Cafe.m4a", usados), "Froid - Frans Cafe (3).m4a");
});

test("colisao: a comparacao ignora caixa (Windows)", () => {
  const usados = new Set(["FAIXA.M4A"]);
  assert.equal(nomeSemColisao("faixa.m4a", usados), "faixa (2).m4a");
});

test("colisao: nome sem extensao ainda ganha sufixo legivel", () => {
  const usados = new Set(["nome"]);
  assert.equal(nomeSemColisao("nome", usados), "nome (2)");
});

// ---------------------------------------------------------------------------
// TAMANHO
// ---------------------------------------------------------------------------

test("tamanho: recusa vazio, invalido e acima do teto", () => {
  assert.equal(validarTamanho(0).ok, false);
  assert.equal(validarTamanho(-1).ok, false);
  assert.equal(validarTamanho(NaN).ok, false);
  assert.equal(validarTamanho("abc").ok, false);
  assert.equal(validarTamanho(TAMANHO_MAXIMO + 1).ok, false);
});

test("tamanho: aceita o teto exato e valores normais", () => {
  assert.equal(validarTamanho(TAMANHO_MAXIMO).ok, true);
  assert.equal(validarTamanho(4 * 1024 * 1024).ok, true);
  assert.equal(validarTamanho(72 * 1024 * 1024).ok, true, "faixa de 1h em 160 kbps");
});

// ---------------------------------------------------------------------------
// EXTENSAO
// ---------------------------------------------------------------------------

test("extensao: mapeia os tipos reais das fontes do app", () => {
  assert.equal(extensaoDe("audio/mp4"), ".m4a", "SoundCloud e YouTube Music");
  assert.equal(extensaoDe("audio/mpeg"), ".mp3", "Bandcamp");
  assert.equal(extensaoDe("audio/ogg"), ".ogg");
  assert.equal(extensaoDe("audio/webm"), ".webm");
  assert.equal(extensaoDe("audio/mp4; codecs=mp4a.40.2"), ".m4a", "com parametro");
});

test("extensao: tipo desconhecido cai no padrao, nao em texto livre", () => {
  assert.equal(extensaoDe("application/octet-stream"), ".m4a");
  assert.equal(extensaoDe(""), ".m4a");
  assert.equal(extensaoDe(null), ".m4a");
  assert.equal(extensaoDe("text/html"), ".m4a", "a fonte nao entregou audio");
});

// ---------------------------------------------------------------------------
// O NOME FINAL
// ---------------------------------------------------------------------------

test("nome: formula artista - titulo [id].ext", () => {
  const nome = nomeDeArquivo({
    artista: "Froid",
    titulo: "Fran's Cafe",
    id: "youtube:dQw4w9WgXcQ",
    mimeType: "audio/mp4",
  });
  assert.ok(nome.startsWith("Froid - Fran"), nome);
  assert.ok(nome.endsWith(".m4a"), nome);
  assert.ok(nome.includes("["), "o sufixo de identidade precisa estar presente");
});

test("nome: sem titulo devolve null em vez de gravar 'sem-titulo'", () => {
  // Devolver null deixa o chamador ESCOLHER a mensagem. Um arquivo chamado
  // `sem-titulo.m4a` seria pior: o usuario nao saberia qual faixa e.
  assert.equal(nomeDeArquivo({ artista: "X", titulo: "", id: "y" }), null);
  assert.equal(nomeDeArquivo({ artista: "X", titulo: "   ", id: "y" }), null);
  assert.equal(nomeDeArquivo({ artista: "X", titulo: "///", id: "y" }), null);
  assert.equal(nomeDeArquivo({}), null);
  assert.equal(nomeDeArquivo(), null);
});

test("nome: sem artista usa so o titulo", () => {
  const nome = nomeDeArquivo({ titulo: "Faixa Solta", id: "abc" });
  assert.ok(nome.startsWith("Faixa-Solta"), nome);
  assert.equal(nome.includes(" - "), false, "sem artista nao pode sobrar o separador");
});

test("nome: nome muito longo e cortado sem perder a extensao", () => {
  const nome = nomeDeArquivo({ artista: "A".repeat(300), titulo: "B".repeat(300), id: "x", mimeType: "audio/mpeg" });
  assert.ok(nome.length < 200, `nome ficou com ${nome.length} caracteres`);
  assert.ok(nome.endsWith(".mp3"), "a extensao nao pode ser cortada");
});

test("nome: acento e normalizado, nao removido com a palavra", () => {
  const nome = nomeDeArquivo({ artista: "Legião Urbana", titulo: "Tempo Perdido", id: "x" });
  assert.ok(nome.includes("Legiao"), nome);
  assert.ok(nome.includes("Tempo-Perdido"), nome);
});
