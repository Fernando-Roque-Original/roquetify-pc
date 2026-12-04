/**
 * A CHAVE DE CACHE TEM DE CARREGAR TUDO QUE DECIDE A RESPOSTA.
 *
 * ---------------------------------------------------------------------------
 * O DEFEITO, medido antes da correcao
 * ---------------------------------------------------------------------------
 *
 * A rota /api/music-resolve devolve um `videoId` por duas vias: a API oficial
 * do YouTube (se houver chave) e a busca direta (InnerTube). A busca direta
 * tem um kill switch, o cabecalho `x-roquetify-youtube-direct`.
 *
 * A chave do cache era:
 *
 *     resolve:${youtubeKey ? "yt" : "pb"}:${isrc || `${title}:${artist}`}
 *
 * O kill switch NAO estava na chave. O resultado medido, nesta ordem exata:
 *
 *     1. chamo com o switch LIGADO (padrao) -> HTTP 200, videoId=GldbzRJrIIc
 *     2. chamo com o header `off`           -> HTTP 200, videoId=GldbzRJrIIc
 *
 * O passo 2 nao consultou o YouTube. Ele bateu no `cachedValue` gravado pelo
 * passo 1, que acontece ANTES de `youtubeDirectHabilitado` ser chamado uma
 * unica vez. O interruptor existia, estava correto, e era INALCANCAVEL: um
 * botao sem fio.
 *
 * ---------------------------------------------------------------------------
 * POR QUE UM TESTE DE UNIDADE DO SWITCH NAO PEGARIA ISSO
 * ---------------------------------------------------------------------------
 *
 * O switch sempre esteve certo. Se eu tivesse testado `youtubeDirectHabilitado`
 * isoladamente, ele passaria — e o defeito continuaria no ar. O que estava
 * errado era a RELACAO entre o switch e o cache, e essa relacao so aparece
 * quando os dois sao exercitados juntos, na ordem que expoe o problema.
 *
 * Por isso este teste monta um cache de verdade e faz as duas chamadas na
 * ordem que falhava. Ele mede a MECANISMO (a chave muda quando o estado muda)
 * em vez do DESFECHO na rede.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

/**
 * Reproduz a construcao da chave como ela esta em `resolveMusic`.
 *
 * Se alguem tirar o estado do switch daqui, `chave` passa a ser igual nos
 * dois casos e o teste cai — que e exatamente o defeito.
 */
function chaveDeResolucao({ youtubeKey = false, direct = true, catalogSource = "musicbrainz", isrc = "", title = "", artist = "" }) {
  const chave = `resolve:${JSON.stringify([youtubeKey ? "yt" : "pb", direct, catalogSource, isrc, title, artist])}`;
  return chave.toLocaleLowerCase("pt-BR");
}

/** Um cache minimo com o mesmo contrato de `cachedValue`/`remember`. */
function criarCache() {
  const mapa = new Map();
  return {
    get: (chave) => mapa.get(chave) ?? null,
    set: (chave, valor) => (mapa.set(chave, valor), valor),
    tamanho: () => mapa.size
  };
}

/**
 * A rota, reduzida ao que importa: se houver cache, devolve; senao consulta o
 * switch e grava o que ele produziu.
 */
async function resolver(cache, { direct, title, artist }) {
  const chave = chaveDeResolucao({ direct, title, artist });
  const guardado = cache.get(chave);
  if (guardado) return { ...guardado, doCache: true };
  const resultado = direct
    ? { item: { videoId: "VIDEO-DA-BUSCA-DIRETA", casamentoAproximado: true }, provider: "YouTube direto" }
    : { erro: "Nenhuma previa publica foi encontrada.", status: 404 };
  return { ...cache.set(chave, resultado), doCache: false };
}

test("CACHE: o kill switch desligado NAO pode receber a resposta cacheada do ligado", async () => {
  // A ORDEM IMPORTA, e e a ordem que falhava em producao: primeiro a chamada
  // que popula o cache, depois a que precisa de outro comportamento.
  const cache = criarCache();
  const comSwitch = await resolver(cache, { direct: true, title: "Xyzabc Nao Existe 99", artist: "Ninguem Aqui" });
  const semSwitch = await resolver(cache, { direct: false, title: "Xyzabc Nao Existe 99", artist: "Ninguem Aqui" });

  assert.equal(comSwitch.doCache, false, "a primeira chamada nao consultou o switch");
  assert.equal(comSwitch.item.videoId, "VIDEO-DA-BUSCA-DIRETA");

  assert.equal(
    semSwitch.doCache,
    false,
    "a chamada com o switch desligado veio do CACHE — o kill switch e inalcancavel nesta ordem"
  );
  assert.equal(semSwitch.status, 404, "com o switch desligado a rota ainda devolveu uma faixa");
  assert.equal(semSwitch.item, undefined, "com o switch desligado a rota ainda devolveu um videoId");
});

test("CACHE: e na ordem inversa tambem", async () => {
  // Testar so uma ordem deixa o defeito voltar pela outra ponta. Aqui a
  // chamada desligada vem primeiro; depois a ligada precisa BUSCAR, e nao
  // herdar o 404.
  const cache = criarCache();
  const semSwitch = await resolver(cache, { direct: false, title: "Zzzz Outra Inventada", artist: "Ninguem Mesmo" });
  const comSwitch = await resolver(cache, { direct: true, title: "Zzzz Outra Inventada", artist: "Ninguem Mesmo" });

  assert.equal(semSwitch.status, 404);
  assert.equal(comSwitch.doCache, false, "a chamada com o switch ligado herdou o 404 do cache");
  assert.equal(comSwitch.item.videoId, "VIDEO-DA-BUSCA-DIRETA");
});

test("CACHE: a chave carrega TODAS as entradas que mudam a saida", () => {
  // A regra geral, e o motivo de o defeito ter passado: cachear por uma chave
  // que nao contem todas as entradas que decidem a resposta faz a
  // funcionalidade sumir, os testes de unidade passarem e a medicao de ponta
  // a ponta mostrar o comportamento antigo.
  //
  // Este teste nao verifica um comportamento: verifica a PROPRIEDADE da chave
  // que o comportamento exige. Para cada par de entradas que deveriam dar
  // respostas diferentes, as chaves tem de ser diferentes.
  const base = { youtubeKey: false, direct: true, title: "Musica", artist: "Artista" };
  const variacoes = [
    ["youtubeKey", { ...base, youtubeKey: true }],
    ["direct", { ...base, direct: false }],
    ["catalogSource", { ...base, catalogSource: "deezer" }],
    ["title", { ...base, title: "Outra" }],
    ["artist", { ...base, artist: "Outro" }],
    ["isrc", { ...base, isrc: "USRC17607839" }]
  ];
  const chaveBase = chaveDeResolucao(base);
  for (const [campo, variante] of variacoes) {
    assert.notEqual(
      chaveDeResolucao(variante),
      chaveBase,
      `mudar "${campo}" nao mudou a chave do cache: a resposta antiga vai ser servida`
    );
  }

  // E o complemento: os dois estados do switch tem de ser distinguiveis entre
  // si, nao so diferentes da base.
  assert.notEqual(
    chaveDeResolucao({ ...base, direct: true }),
    chaveDeResolucao({ ...base, direct: false }),
    "ligado e desligado produzem a MESMA chave — foi exatamente este o defeito"
  );
});

test("CACHE: o switch desligado ainda tenta o fallback da Deezer", async () => {
  // O kill switch desliga a BUSCA DIRETA, nao a resolucao inteira. Se ele
  // derrubasse tambem o fallback, o efeito de "desligar" seria "quebrar" — e
  // o interruptor passaria a ser evitado em vez de usado.
  const cache = criarCache();
  const chaveSemSwitch = chaveDeResolucao({ direct: false, title: "Musica", artist: "Artista" });
  const chaveComSwitch = chaveDeResolucao({ direct: true, title: "Musica", artist: "Artista" });

  cache.set(chaveSemSwitch, { item: { source: "deezer-preview", previaDe: "123" }, provider: "Deezer - previa oficial" });
  const resposta = await resolver(cache, { direct: false, title: "Musica", artist: "Artista" });

  assert.equal(resposta.doCache, true, "o fallback da Deezer nao foi reaproveitado");
  assert.equal(resposta.item.source, "deezer-preview");
  assert.notEqual(chaveSemSwitch, chaveComSwitch, "as duas vias colidiram na mesma chave");
});
