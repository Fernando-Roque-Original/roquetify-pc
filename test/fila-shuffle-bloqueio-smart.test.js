// language: JavaScript
//
// Testes unitarios da Onda 4:
// - fila-shuffle.mjs (Fisher-Yates imparcial, snapshot/restauracao, sincronizacao)
// - lista-bloqueio.mjs (bloqueio de faixas e artistas, creditos, persistencia)
// - playlists-inteligentes.mjs (Em Alta, Joias Esquecidas, Sessao Curta, Offline)
// - stats-de-escuta.mjs (perfilDeEscuta / Retrospectiva Sonora)

import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  chaveItemFila,
  embaralharFilaPreservandoAtual,
  desembaralharFila,
  sincronizarAdicaoNoShuffle,
  sincronizarRemocaoNoShuffle,
} from "../src/fila-shuffle.mjs";

import {
  CHAVE_BLOQUEIO,
  normalizarArtistaBloqueio,
  carregarBloqueios,
  salvarBloqueios,
  bloquearFaixa,
  desbloquearFaixa,
  bloquearArtista,
  desbloquearArtista,
  estaBloqueado,
  filtrarNaoBloqueados,
} from "../src/lista-bloqueio.mjs";

import { gerarPlaylistsInteligentes } from "../src/playlists-inteligentes.mjs";
import { perfilDeEscuta } from "../src/stats-de-escuta.mjs";

/** PRNG deterministico (Mulberry32) para testes reproduziveis de Fisher-Yates. */
function criarPrng(semente = 42) {
  let a = semente >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function criarMockStorage(inicial = {}) {
  const dados = new Map(Object.entries(inicial));
  return {
    getItem(k) {
      return dados.has(k) ? dados.get(k) : null;
    },
    setItem(k, v) {
      dados.set(k, String(v));
    },
    removeItem(k) {
      dados.delete(k);
    },
  };
}

// =========================================================================
// 1. FILA-SHUFFLE (Fisher-Yates + Snapshot + Restauracao + Sincronizacao)
// =========================================================================

describe("fila-shuffle", () => {
  test("chaveItemFila prefere id e cai para title|artist normalizado", () => {
    assert.equal(chaveItemFila({ id: "yt-1", title: "A", artist: "B" }), "yt-1");
    assert.equal(chaveItemFila({ id: 0, title: "A" }), "0");
    assert.equal(
      chaveItemFila({ title: "  Águas de   Março ", artist: "Tom Jobim & Elis" }),
      "aguas de marco|tom jobim & elis"
    );
    assert.equal(
      chaveItemFila({ name: "Evidências", creator: "Chitãozinho" }),
      "evidencias|chitaozinho"
    );
    assert.equal(chaveItemFila(null), "");
    assert.equal(chaveItemFila({}), "");
  });

  test("embaralharFilaPreservandoAtual coloca faixa atual no indice 0 e preserva multiset exato", () => {
    const fila = Array.from({ length: 10 }, (_, i) => ({
      id: `t${i}`,
      title: `Faixa ${i}`,
      artist: `Artista ${i % 3}`,
    }));
    const copiaAntes = fila.slice();

    const { filaOriginal, filaEmbaralhada, novoIndice } = embaralharFilaPreservandoAtual(
      fila,
      4,
      criarPrng(1337)
    );

    assert.equal(novoIndice, 0);
    assert.equal(filaEmbaralhada[0], fila[4], "faixa atual deve ficar no indice 0");
    assert.equal(filaEmbaralhada.length, fila.length);
    assert.deepEqual(filaOriginal, copiaAntes, "snapshot deve preservar ordem original");
    assert.notEqual(filaOriginal, fila, "snapshot deve ser uma nova referencia imutavel");
    assert.deepEqual(fila, copiaAntes, "array de entrada nao deve ser mutado");

    // Multiset identico (sem perdas nem duplicatas)
    const idsOrig = filaOriginal.map((t) => t.id).sort();
    const idsEmb = filaEmbaralhada.map((t) => t.id).sort();
    assert.deepEqual(idsEmb, idsOrig);

    // Ordem das demais 9 faixas nao deve ser identica a ordem original
    const restoOrig = [...fila.slice(0, 4), ...fila.slice(5)].map((t) => t.id);
    const restoEmb = filaEmbaralhada.slice(1).map((t) => t.id);
    assert.notDeepEqual(restoEmb, restoOrig);
  });

  test("Fisher-Yates produz distribuicao nao-trivial entre sementes diferentes", () => {
    const fila = Array.from({ length: 6 }, (_, i) => ({ id: `f${i}` }));
    const permutacoes = new Set();
    const contagemPorPosicao = new Map();

    for (let seed = 1; seed <= 200; seed++) {
      const { filaEmbaralhada, novoIndice } = embaralharFilaPreservandoAtual(
        fila,
        -1,
        criarPrng(seed)
      );
      assert.equal(novoIndice, -1);
      permutacoes.add(filaEmbaralhada.map((t) => t.id).join(","));
      const primeiro = filaEmbaralhada[0].id;
      contagemPorPosicao.set(primeiro, (contagemPorPosicao.get(primeiro) ?? 0) + 1);
    }

    assert.ok(permutacoes.size > 100, `esperava muitas permutacoes distintas, obteve ${permutacoes.size}`);
    // Todos os 6 itens devem aparecer na posicao 0 ao longo de 200 rodadas
    assert.equal(contagemPorPosicao.size, 6);
  });

  test("embaralharFilaPreservandoAtual trata fila vazia, unitaria, nula e indice fora dos limites", () => {
    const vazio = embaralharFilaPreservandoAtual([], 0);
    assert.deepEqual(vazio, { filaOriginal: [], filaEmbaralhada: [], novoIndice: -1 });

    const nulo = embaralharFilaPreservandoAtual(null, 0);
    assert.deepEqual(nulo, { filaOriginal: [], filaEmbaralhada: [], novoIndice: -1 });

    const unica = [{ id: "u1" }];
    const resUnica = embaralharFilaPreservandoAtual(unica, 0);
    assert.deepEqual(resUnica.filaOriginal, unica);
    assert.deepEqual(resUnica.filaEmbaralhada, unica);
    assert.equal(resUnica.novoIndice, 0);

    const resUnicaFora = embaralharFilaPreservandoAtual(unica, 5);
    assert.equal(resUnicaFora.novoIndice, -1);

    // RNG fora de [0, 1) nao gera undefined nem quebra o multiset
    const dois = [{ id: "a" }, { id: "b" }, { id: "c" }];
    const resRngEstranho = embaralharFilaPreservandoAtual(dois, 1, () => 1.5);
    assert.equal(resRngEstranho.filaEmbaralhada.length, 3);
    assert.equal(resRngEstranho.filaEmbaralhada[0].id, "b");
  });

  test("desembaralharFila restaura ordem original e encontra faixa atual por referencia ou chave", () => {
    const a = { id: "a", title: "Alpha", artist: "X" };
    const b = { id: "b", title: "Beta", artist: "Y" };
    const c = { id: "c", title: "Gamma", artist: "Z" };
    const original = [a, b, c];

    // Por referencia
    const rRef = desembaralharFila(original, b);
    assert.deepEqual(rRef.fila, original);
    assert.notEqual(rRef.fila, original);
    assert.equal(rRef.novoIndice, 1);

    // Por chave (objeto clonado com mesmo id)
    const rChave = desembaralharFila(original, { id: "c", title: "Gamma", artist: "Z" });
    assert.equal(rChave.novoIndice, 2);

    // Por fallback title|artist normalizado quando sem id
    const semId = [
      { title: "Tempo Perdido", artist: "Legião Urbana" },
      { title: "Pais e Filhos", artist: "Legião Urbana" },
    ];
    const rNorm = desembaralharFila(semId, { title: "pais e filhos", artist: "legiao urbana" });
    assert.equal(rNorm.novoIndice, 1);

    // Ausente ou nulo
    assert.equal(desembaralharFila(original, { id: "inexistente" }).novoIndice, -1);
    assert.equal(desembaralharFila(original, null).novoIndice, -1);
  });

  test("sincronizarAdicaoNoShuffle e sincronizarRemocaoNoShuffle mantem snapshot imutavel", () => {
    const t1 = { id: "1", title: "Um", artist: "A" };
    const t2 = { id: "2", title: "Dois", artist: "B" };
    const t3 = { id: "3", title: "Tres", artist: "C" };
    const t4 = { id: "4", title: "Quatro", artist: "D" };
    const orig = [t1, t2];

    // Adicao no fim sem duplicar
    const comFim = sincronizarAdicaoNoShuffle(orig, t3, "fim");
    assert.deepEqual(comFim.map((t) => t.id), ["1", "2", "3"]);
    assert.deepEqual(orig.map((t) => t.id), ["1", "2"], "original imutavel");

    const semDup = sincronizarAdicaoNoShuffle(comFim, { id: "3", title: "Tres", artist: "C" }, "fim");
    assert.deepEqual(semDup.map((t) => t.id), ["1", "2", "3"]);

    // Adicao como proxima (no inicio sem indice de referencia, e apos indice quando informado)
    const proxInicio = sincronizarAdicaoNoShuffle(orig, t3, "proxima");
    assert.deepEqual(proxInicio.map((t) => t.id), ["3", "1", "2"]);

    const proxApos = sincronizarAdicaoNoShuffle(orig, t3, "proxima", 0);
    assert.deepEqual(proxApos.map((t) => t.id), ["1", "3", "2"]);

    // Adicao em posicao numerica explicita
    const posNum = sincronizarAdicaoNoShuffle(comFim, t4, 1);
    assert.deepEqual(posNum.map((t) => t.id), ["1", "4", "2", "3"]);

    // Remocao por referencia e por chave
    const semT2 = sincronizarRemocaoNoShuffle(comFim, t2);
    assert.deepEqual(semT2.map((t) => t.id), ["1", "3"]);
    assert.deepEqual(comFim.map((t) => t.id), ["1", "2", "3"]);

    const semT3PorChave = sincronizarRemocaoNoShuffle(semT2, { id: "3" });
    assert.deepEqual(semT3PorChave.map((t) => t.id), ["1"]);
  });
});

// =========================================================================
// 2. LISTA-BLOQUEIO (Faixas, Artistas, Creditos e Persistencia)
// =========================================================================

describe("lista-bloqueio", () => {
  test("normalizarArtistaBloqueio remove acentos, aplica lowercase e colapsa espacos", () => {
    assert.equal(normalizarArtistaBloqueio("  Marília   Mendonça "), "marilia mendonca");
    assert.equal(normalizarArtistaBloqueio("BEYONCÉ"), "beyonce");
    assert.equal(normalizarArtistaBloqueio(null), "");
    assert.equal(normalizarArtistaBloqueio(undefined), "");
  });

  test("bloqueia e desbloqueia faixa por id, chave e fingerprint (incluindo variante Remastered)", () => {
    const agora = 1760000000000;
    let estado = carregarBloqueios(null);

    const faixa = { id: "yt-100", title: "Blinding Lights", artist: "The Weeknd", durationSeconds: 200 };
    estado = bloquearFaixa(estado, faixa, agora);
    assert.equal(estado.faixas.length, 1);
    assert.equal(estado.faixas[0].bloqueadaEm, agora);

    // Nao duplica pela mesma faixa ou por variante remasterizada
    const estadoDup = bloquearFaixa(
      estado,
      { id: "dz-999", title: "Blinding Lights (Remastered 2024)", artist: "The Weeknd" },
      agora + 1000
    );
    assert.equal(estadoDup.faixas.length, 1);

    // Reconhece bloqueio tanto por id quanto por fingerprint canonico
    assert.equal(estaBloqueado(estado, { id: "yt-100", title: "Outro Nome", artist: "Outro" }), true);
    assert.equal(
      estaBloqueado(estado, { id: "outro-id", title: "Blinding Lights (Remastered)", artist: "The Weeknd", duration: 204 }),
      true
    );
    assert.equal(
      estaBloqueado(estado, { id: "outro-id", title: "Starboy", artist: "The Weeknd" }),
      false
    );

    // Desbloqueio por id, chave ou objeto
    assert.equal(desbloquearFaixa(estado, "yt-100").faixas.length, 0);
    assert.equal(desbloquearFaixa(estado, estado.faixas[0].chave).faixas.length, 0);
    assert.equal(
      desbloquearFaixa(estado, { title: "Blinding Lights (Remastered)", artist: "The Weeknd" }).faixas.length,
      0
    );
  });

  test("bloqueio de artista reconhece acentos, maiusculas e creditos com ',', '&', 'feat.', 'ft.' e 'x'", () => {
    let estado = carregarBloqueios(null);
    estado = bloquearArtista(estado, "Marília Mendonça", 1760000000000);
    estado = bloquearArtista(estado, "marilia mendonca", 1760000001000); // sem duplicar
    estado = bloquearArtista(estado, "Rihanna", 1760000002000);
    estado = bloquearArtista(estado, "Peso Pluma", 1760000003000);

    assert.equal(estado.artistas.length, 3);

    // Acento / caixa / colaboracoes variadas
    assert.equal(estaBloqueado(estado, { title: "Infiel", artist: "MARILIA MENDONCA" }), true);
    assert.equal(estaBloqueado(estado, { title: "Festa", artist: "Maiara & Marília Mendonça" }), true);
    assert.equal(estaBloqueado(estado, { title: "Hit", artist: "Drake feat. Rihanna" }), true);
    assert.equal(estaBloqueado(estado, { title: "Hit 2", artist: "Eminem ft. Rihanna" }), true);
    assert.equal(estaBloqueado(estado, { title: "Hit 3 (feat. Rihanna)", artist: "Calvin Harris" }), true);
    assert.equal(estaBloqueado(estado, { title: "Collab", artist: "Anitta x Peso Pluma" }), true);
    assert.equal(estaBloqueado(estado, { title: "Collab 2", artist: "Artista A, Peso Pluma" }), true);

    // Nao deve gerar falso positivo em artista com nome diferente
    assert.equal(estaBloqueado(estado, { title: "Old Town Road", artist: "Lil Nas X" }), false);
    assert.equal(estaBloqueado(estado, { title: "Intro", artist: "The xx" }), false);

    // Desbloqueio normalizado
    estado = desbloquearArtista(estado, "MARILIA MENDONCA");
    assert.equal(estaBloqueado(estado, { title: "Infiel", artist: "Marília Mendonça" }), false);
    assert.equal(estado.artistas.length, 2);
  });

  test("carregarBloqueios e salvarBloqueios persistem no storage e resistem a JSON invalido ou erro", () => {
    const storage = criarMockStorage();
    let estado = bloquearFaixa(null, { id: "f1", title: "Faixa 1", artist: "Art 1" }, 1000);
    estado = bloquearArtista(estado, "Art 2", 2000);

    assert.equal(salvarBloqueios(storage, estado), true);
    assert.ok(storage.getItem(CHAVE_BLOQUEIO));

    const carregado = carregarBloqueios(storage);
    assert.equal(carregado.faixas.length, 1);
    assert.equal(carregado.faixas[0].id, "f1");
    assert.equal(carregado.artistas.length, 1);
    assert.equal(carregado.artistas[0].chave, "art 2");

    // JSON corrompido
    const storageCorrompido = criarMockStorage({ [CHAVE_BLOQUEIO]: "{json quebrado!!" });
    assert.deepEqual(carregarBloqueios(storageCorrompido), { faixas: [], artistas: [] });

    // Storage que lanca erro
    const storageQuebrado = {
      getItem() { throw new Error("quota"); },
      setItem() { throw new Error("quota"); },
    };
    assert.deepEqual(carregarBloqueios(storageQuebrado), { faixas: [], artistas: [] });
    assert.equal(salvarBloqueios(storageQuebrado, estado), false);
    assert.equal(salvarBloqueios(null, estado), false);
  });

  test("filtrarNaoBloqueados remove faixas e artistas bloqueados sem mutar lista original", () => {
    let estado = bloquearFaixa(null, { id: "b1", title: "Bloqueada", artist: "Ok" });
    estado = bloquearArtista(estado, "Artista Banido");

    const lista = [
      { id: "ok1", title: "Livre 1", artist: "Artista Bom" },
      { id: "b1", title: "Bloqueada", artist: "Ok" },
      { id: "b2", title: "Collab", artist: "Artista Bom & Artista Banido" },
      { id: "ok2", title: "Livre 2", artist: "Outro" },
    ];

    const filtrada = filtrarNaoBloqueados(lista, estado);
    assert.deepEqual(filtrada.map((x) => x.id), ["ok1", "ok2"]);
    assert.equal(lista.length, 4);
    assert.deepEqual(filtrarNaoBloqueados(null, estado), []);
  });
});

// =========================================================================
// 3. PLAYLISTS-INTELIGENTES (4 categorias, dedup, blocklist e omissao limpa)
// =========================================================================

describe("playlists-inteligentes", () => {
  const AGORA = Date.parse("2026-12-05T12:00:00Z");
  const DIA = 24 * 60 * 60 * 1000;

  test("gera as 4 playlists inteligentes respeitando janelas, duracao 45..210s, dedup e bloqueios", () => {
    const historico = [
      // Recente (Em Alta): 'hit-1' tocada 3x (com variante remastered deduplicada)
      { id: "h1", title: "Hit Um", artist: "Art A", duration: 180, playedAt: AGORA - 1 * DIA, artworkUrl: "https://img/1.jpg" },
      { id: "h1-rem", title: "Hit Um (Remastered)", artist: "Art A", duration: 180, playedAt: AGORA - 2 * DIA, artworkUrl: "https://img/1.jpg" },
      { id: "h1-b", title: "Hit Um", artist: "Art A", duration: 180, playedAt: AGORA - 3 * DIA },
      // Recente (Em Alta): 'hit-2' tocada 2x, duracao longa (320s -> fora de Sessao Curta)
      { id: "h2", title: "Epico Longo", artist: "Art B", durationSeconds: 320, playedAt: AGORA - 4 * DIA, artworkUrl: "https://img/2.jpg" },
      { id: "h2", title: "Epico Longo", artist: "Art B", durationSeconds: 320, playedAt: AGORA - 5 * DIA, artworkUrl: "https://img/2.jpg" },
      // Antiga (> 21 dias -> entra em Joias Esquecidas, fora de Em Alta)
      { id: "old1", title: "Classico Antigo", artist: "Art C", duration: 205, playedAt: AGORA - 35 * DIA, artworkUrl: "https://img/3.jpg" },
      // Curta invalida (< 45s) e bloqueada
      { id: "intro", title: "Vinheta", artist: "Art D", duration: 30, playedAt: AGORA - 1 * DIA },
      { id: "ban", title: "Bloqueada", artist: "Art Banido", duration: 150, playedAt: AGORA - 1 * DIA },
    ];

    const favoritos = [
      // Favorita nunca ouvida recentemente -> entra em Joias Esquecidas e Sessao Curta (45s exato)
      { id: "fav1", title: "Joia Favorita", artist: "Art E", duration: 45, artworkUrl: "https://img/4.jpg" },
      // Favorita ouvida ontem -> NAO deve entrar em Joias Esquecidas
      { id: "h1", title: "Hit Um", artist: "Art A", duration: 180, artworkUrl: "https://img/1.jpg" },
      // Favorita de 210s (limite superior inclusivo)
      { id: "fav2", title: "No Limite", artist: "Art F", duration: 210, artworkUrl: "https://img/5.jpg" },
      // Favorita de 211s (fora da Sessao Curta)
      { id: "fav3", title: "Passou Um Segundo", artist: "Art F", duration: 211 },
    ];

    const baixadas = [
      { id: "off1", title: "Offline 1", artist: "Art G", duration: 120, artworkUrl: "https://img/6.jpg" },
      { id: "off1-dup", title: "Offline 1 (Remaster)", artist: "Art G", duration: 120 },
      { id: "ban-off", title: "Qualquer", artist: "Art Banido", duration: 130 },
    ];

    const bloqueios = bloquearArtista(null, "Art Banido");

    const playlists = gerarPlaylistsInteligentes({
      historico,
      favoritos,
      baixadas,
      bloqueios,
      agora: AGORA,
    });

    assert.deepEqual(
      playlists.map((p) => p.id),
      ["smart:em-alta", "smart:redescoberta", "smart:sessao-curta", "smart:offline"]
    );

    const porId = Object.fromEntries(playlists.map((p) => [p.id, p]));

    // 1. Em Alta: Hit Um (3x) antes de Epico Longo (2x); Vinheta (1x); sem Antiga nem Bloqueada
    assert.deepEqual(
      porId["smart:em-alta"].tracks.map((t) => t.title),
      ["Hit Um", "Epico Longo", "Vinheta"]
    );
    assert.equal(porId["smart:em-alta"].totalFaixas, 3);
    assert.equal(porId["smart:em-alta"].duracaoTotalSeg, 180 + 320 + 30);
    assert.deepEqual(porId["smart:em-alta"].capas, ["https://img/1.jpg", "https://img/2.jpg"]);

    // 2. Joias Esquecidas: favoritas fora do topo recente + Classico Antigo (>21d); sem Hit Um
    const titulosRedesc = porId["smart:redescoberta"].tracks.map((t) => t.title);
    assert.ok(titulosRedesc.includes("Joia Favorita"));
    assert.ok(titulosRedesc.includes("No Limite"));
    assert.ok(titulosRedesc.includes("Classico Antigo"));
    assert.ok(!titulosRedesc.includes("Hit Um"), "faixa tocada recentemente nao entra em Joias Esquecidas");

    // 3. Sessao Curta: apenas 45..210s, deduplicada e sem bloqueadas
    const titulosCurtas = porId["smart:sessao-curta"].tracks.map((t) => t.title);
    assert.ok(titulosCurtas.includes("Joia Favorita"), "45s inclusivo");
    assert.ok(titulosCurtas.includes("No Limite"), "210s inclusivo");
    assert.ok(titulosCurtas.includes("Hit Um"), "180s valido");
    assert.ok(titulosCurtas.includes("Classico Antigo"), "205s valido");
    assert.ok(titulosCurtas.includes("Offline 1"), "120s valido");
    assert.ok(!titulosCurtas.includes("Vinheta"), "30s < 45s excluido");
    assert.ok(!titulosCurtas.includes("Passou Um Segundo"), "211s > 210s excluido");
    assert.ok(!titulosCurtas.includes("Epico Longo"), "320s excluido");
    assert.ok(!titulosCurtas.includes("Bloqueada"), "bloqueada excluida");
    assert.ok(porId["smart:sessao-curta"].capas.length <= 4, "no maximo 4 capas unicas");

    // 4. Prontas Offline: deduplicada e sem bloqueadas
    assert.deepEqual(porId["smart:offline"].tracks.map((t) => t.title), ["Offline 1"]);
    assert.equal(porId["smart:offline"].totalFaixas, 1);
  });

  test("omite categorias vazias e suporta historico sem timestamps e entradas invalidas", () => {
    assert.deepEqual(gerarPlaylistsInteligentes(), []);
    assert.deepEqual(gerarPlaylistsInteligentes(null), []);

    // Apenas baixadas sem duracao -> gera somente smart:offline
    const soOffline = gerarPlaylistsInteligentes({
      baixadas: [{ id: "o1", title: "Unica", artist: "X", duration: NaN }],
    });
    assert.deepEqual(soOffline.map((p) => p.id), ["smart:offline"]);
    assert.equal(soOffline[0].duracaoTotalSeg, 0);

    // Historico sem timestamp -> fallback por frequencia para Em Alta e fora das 15 recentes para Redescoberta
    const semTs = Array.from({ length: 18 }, (_, i) => ({
      id: `s${i}`,
      title: `Sem Data ${i}`,
      artist: "Art",
      duration: 250,
    }));
    semTs.push({ id: "s2", title: "Sem Data 2", artist: "Art", duration: 250 }); // 2 plays

    const resSemTs = gerarPlaylistsInteligentes({ historico: semTs });
    const porId = Object.fromEntries(resSemTs.map((p) => [p.id, p]));
    assert.equal(porId["smart:em-alta"].tracks[0].id, "s2", "mais frequente fica primeiro no fallback sem timestamp");
    assert.deepEqual(
      porId["smart:redescoberta"].tracks.map((t) => t.id),
      ["s15", "s16", "s17"],
      "faixas fora das 15 mais recentes entram em Joias Esquecidas"
    );
  });
});

// =========================================================================
// 4. STATS-DE-ESCUTA: perfilDeEscuta (Retrospectiva Sonora)
// =========================================================================

describe("perfilDeEscuta", () => {
  test("historico vazio ou invalido retorna estrutura estavel zerada sem lancar erro", () => {
    for (const entrada of [[], null, undefined, "invalido"]) {
      const p = perfilDeEscuta(entrada);
      assert.equal(p.totalReproducoes, 0);
      assert.equal(p.totalMinutos, 0);
      assert.equal(p.faixasUnicas, 0);
      assert.equal(p.artistasUnicos, 0);
      assert.equal(p.diversidadePct, 0);
      assert.equal(p.turnoDominante, null);
      assert.equal(p.distribuicaoTurnos.length, 4);
      assert.ok(p.distribuicaoTurnos.every((t) => t.contagem === 0 && t.percentual === 0));
      assert.deepEqual(p.topFontes, []);
      assert.deepEqual(p.topArtistas, []);
    }
  });

  test("calcula totais, diversidade, turnos, fontes e top artistas proporcionais", () => {
    // Horarios locais deterministicos em qualquer fuso horario
    const madrugada1 = new Date(2026, 9, 1, 2, 15).getTime();
    const madrugada2 = new Date(2026, 9, 2, 4, 30).getTime();
    const manha = new Date(2026, 9, 2, 9, 0).getTime();
    const tarde = new Date(2026, 9, 2, 15, 0).getTime();
    const noite = new Date(2026, 9, 2, 21, 0).getTime();

    const historico = [
      // 3x Artista A (YouTube, 240s = 4min cada -> 12min)
      { id: "a1", name: "Song A1", creator: "Artista A", durationSeconds: 240, playedAt: madrugada1, source: "youtube" },
      { id: "a1", name: "Song A1", creator: "Artista A", duration: 240, timestamp: madrugada2, provider: "youtube" },
      { id: "a2", name: "Song A2", creator: "Artista A", playedAt: madrugada2 + 60000, source: "deezer" }, // fallback 180s = 3min
      // 2x Artista B (Offline + YouTube)
      { id: "b1", name: "Song B1", creator: "Artista B", durationSeconds: 120, lastPlayedAt: manha, source: "offline" }, // 2min
      { id: "b2", title: "Song B2", artist: "Artista B", duration: -10, playedAt: tarde, source: "youtube" }, // negativo -> fallback 180s = 3min
      // 1x Artista C (noite, timestamp invalido no 7o item nao derruba turno)
      { id: "c1", name: "Song C1", creator: "Artista C", durationSeconds: 180, playedAt: noite, source: "deezer" }, // 3min
      { id: "d1", name: "Song D1", creator: "Artista D", duration: NaN, playedAt: "data-invalida", source: "local" }, // fallback 3min
    ];

    const p = perfilDeEscuta(historico);

    assert.equal(p.totalReproducoes, 7);
    // 4 + 4 + 3 + 2 + 3 + 3 + 3 = 22 minutos
    assert.equal(p.totalMinutos, 22);
    // Faixas unicas: a1, a2, b1, b2, c1, d1 -> 6
    assert.equal(p.faixasUnicas, 6);
    assert.equal(p.artistasUnicos, 4);
    // 6 / 7 = 85.71% -> 86
    assert.equal(p.diversidadePct, 86);

    // Turno dominante: madrugada (3 de 6 com timestamp valido = 50%)
    assert.equal(p.turnoDominante.chave, "madrugada");
    assert.equal(p.turnoDominante.rotulo, "Coruja da Madrugada");
    assert.equal(p.turnoDominante.faixaHorario, "00h–05h");
    assert.equal(p.turnoDominante.contagem, 3);
    assert.equal(p.turnoDominante.percentual, 50);

    // Distribuicao completa dos 4 turnos
    assert.deepEqual(
      p.distribuicaoTurnos.map((t) => [t.chave, t.contagem]),
      [
        ["madrugada", 3],
        ["manha", 1],
        ["tarde", 1],
        ["noite", 1],
      ]
    );

    // Fontes: YouTube (3), Deezer (2), Local/Offline (2) -> total 7
    assert.deepEqual(p.topFontes, [
      { fonte: "YouTube", contagem: 3, percentual: 43 },
      { fonte: "Deezer", contagem: 2, percentual: 29 },
      { fonte: "Local/Offline", contagem: 2, percentual: 29 },
    ]);

    // Top artistas: #1 Artista A (3, 100%), #2 Artista B (2, 67%)
    assert.equal(p.topArtistas.length, 4);
    assert.deepEqual(p.topArtistas[0], { artista: "Artista A", contagem: 3, percentualRelativo: 100 });
    assert.deepEqual(p.topArtistas[1], { artista: "Artista B", contagem: 2, percentualRelativo: 67 });
  });

  test("topArtistas limita a 5 artistas mesmo com mais artistas no historico", () => {
    const historico = [];
    for (let i = 1; i <= 8; i++) {
      for (let j = 0; j < i; j++) {
        historico.push({
          id: `t-${i}-${j}`,
          name: `Track ${i}-${j}`,
          creator: `Artista ${i}`,
          playedAt: new Date(2026, 9, 1, 20, 0).getTime(),
        });
      }
    }
    const p = perfilDeEscuta(historico);
    assert.equal(p.artistasUnicos, 8);
    assert.equal(p.topArtistas.length, 5);
    assert.equal(p.topArtistas[0].artista, "Artista 8");
    assert.equal(p.topArtistas[0].percentualRelativo, 100);
    assert.equal(p.topArtistas[4].artista, "Artista 4");
    assert.equal(p.topArtistas[4].percentualRelativo, 50);
  });
});
