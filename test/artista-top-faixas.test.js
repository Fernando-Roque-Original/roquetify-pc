/**
 * As FAIXAS MAIS FAMOSAS DO ARTISTA — o defeito "buscar bk nao acha o BK'".
 *
 * O relato do usuario, textual:
 *
 *   "pesquise por exemplo somente bk la no app e nao apareceu nenhuma musica
 *    do author BK como no spotify que ao buscar o nome do author aparece as
 *    musicas mais famosas"
 *
 * Ele pediu o comportamento do Spotify. Este arquivo guarda o mecanismo.
 *
 * O que foi medido antes de escrever isto:
 *
 *   Deezer  search/artist?q=BK  ->  Bk(65 fas) | BK(38) | bk(52) | BK(31)
 *                                   | BK'(427.010 fas)  <== 5o lugar
 *   iTunes  term=BK             ->  5 artistas "BK" antes do "Bk'" correto
 *   Spotify api.spotify.com     ->  HTTP 429 QUOTA_EXCEEDED
 *
 * A fonte NAO ordena por popularidade: ordena por semelhanca textual, e "BK"
 * casa melhor com "BK" do que com "BK'". Sao 6.570x de diferenca em fas e o
 * homonimo de 65 fas vem primeiro.
 *
 * O caminho que funciona e o YouTube Music por InnerTube, medido: buscar
 * "BK" devolve as faixas do canal do artista nos primeiros lugares.
 */

import test from "node:test";
import assert from "node:assert/strict";

import { topTracksDoArtista } from "../src/youtube-music.mjs";

/** Resposta do InnerTube com o formato que o `collectTracks` le. */
function respostaCom(faixas) {
  return {
    contents: {
      sectionListRenderer: {
        contents: faixas.map((faixa) => ({
          musicResponsiveListItemRenderer: {
            videoId: faixa.videoId,
            flexColumns: [
              { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: faixa.title }] } } },
              {
                musicResponsiveListItemFlexColumnRenderer: {
                  text: { runs: [{ text: `${faixa.artist} • Album • ${faixa.tempo ?? "3:30"}` }] }
                }
              }
            ]
          }
        }))
      }
    }
  };
}

/** Instala um fetch falso devolvendo estas faixas e restaura depois. */
function comFaixas(faixas, corpo) {
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => respostaCom(faixas) });
  return Promise.resolve()
    .then(corpo)
    .finally(() => { globalThis.fetch = original; });
}

// O caso central. As faixas sao as que o InnerTube devolveu de verdade para
// "BK", na ordem medida — a terceira e de TERCEIRO ('Nectar Gang' cita o BK
// no titulo) e tem de ser descartada.
const FAIXAS_REAIS_DE_BK = [
  { videoId: "MVeoG6Au4zE", artist: "BK, Nansy Silvvz & Gigantes", title: "Amanhecer" },
  { videoId: "nE68Wd1sbKE", artist: "BK & Kolo", title: "Cacos De Vidro" },
  { videoId: "DC0q-TbjPR0", artist: "Nectar Gang", title: "Lugares (feat. BK)" },
  { videoId: "Vfryu4DeWrc", artist: "BK", title: "Still missing you" },
  { videoId: "5VRiWIpWmZE", artist: "HorizonTunes", title: "BK HEESTA SOOYAAL" },
  { videoId: "38B5C3Zs9Cc", artist: "BK", title: "MOTION" }
];

test("topTracksDoArtista acha as faixas de 'BK' — o caso do artista de duas letras", async () => {
  await comFaixas(FAIXAS_REAIS_DE_BK, async () => {
    const faixas = await topTracksDoArtista("BK", "", 10);
    assert.equal(faixas.length, 4, "esperava as 4 faixas creditadas ao BK");
    assert.deepEqual(
      faixas.map((f) => f.videoId),
      ["MVeoG6Au4zE", "nE68Wd1sbKE", "Vfryu4DeWrc", "38B5C3Zs9Cc"]
    );
  });
});

test("topTracksDoArtista descarta quem apenas CITA o artista no titulo", async () => {
  await comFaixas(FAIXAS_REAIS_DE_BK, async () => {
    const faixas = await topTracksDoArtista("BK", "", 10);
    const ids = faixas.map((f) => f.videoId);
    // 'Nectar Gang - Lugares (feat. BK)' tem BK no TITULO, nao no credito.
    assert.ok(!ids.includes("DC0q-TbjPR0"), "'Nectar Gang' nao e o artista BK");
    // 'HorizonTunes' tem "BK" no titulo e nada no credito.
    assert.ok(!ids.includes("5VRiWIpWmZE"), "'HorizonTunes' nao e o artista BK");
  });
});

test("topTracksDoArtista aceita colaboracao onde o artista e um dos creditos", async () => {
  // 'BK & Kolo' e 'BK, Nansy Silvvz & Gigantes' SAO do artista.
  //
  // Este teste guarda um erro real: eu canonizava ANTES de dividir os
  // creditos, e o `replace(/[^a-z0-9]+/g, " ")` apagava a virgula e o "&" —
  // exatamente os separadores que a divisao precisava. Resultado medido:
  // 'BK & Kolo' virava o credito unico 'bk kolo', nao casava com 'bk', e a
  // colaboracao era DESCARTADA. O BK' caiu de 6 faixas para 3 por causa
  // disso. Dividir primeiro, canonizar cada pedaco depois.
  await comFaixas(FAIXAS_REAIS_DE_BK, async () => {
    const faixas = await topTracksDoArtista("BK", "", 10);
    const ids = faixas.map((f) => f.videoId);
    assert.ok(ids.includes("nE68Wd1sbKE"), "'BK & Kolo' tem de entrar");
    assert.ok(ids.includes("MVeoG6Au4zE"), "'BK, Nansy Silvvz & Gigantes' tem de entrar");
  });
});

test("topTracksDoArtista NAO aplica o piso de 4 caracteres que bloquearia 'BK'", async () => {
  // O `comecaComOArtista` de providers.js tem piso de 4 caracteres, para que
  // "U2" nao case com qualquer coisa. Copiar aquele piso para ca devolvia
  // ZERO para o artista BK', porque canonico("BK") = "bk" tem 2.
  //
  // O piso faz sentido para texto rasgado, onde e preciso ADIVINHAR a
  // identidade. Aqui o YouTube Music ja devolveu o artista resolvido — o
  // trabalho que sobra e separar o artista de quem o cita, e para isso um
  // nome de 2 letras e um credito valido.
  await comFaixas([{ videoId: "Vfryu4DeWrc", artist: "BK", title: "Planos" }], async () => {
    const faixas = await topTracksDoArtista("BK", "", 10);
    assert.equal(faixas.length, 1, "um artista de 2 letras tem de funcionar");
  });
});

test("topTracksDoArtista nao confunde 'Nectar Gang' com o artista procurado", async () => {
  await comFaixas(
    [{ videoId: "DC0q-TbjPR0", artist: "Nectar Gang", title: "Lugares (feat. BK)" }],
    async () => {
      const faixas = await topTracksDoArtista("BK", "", 10);
      assert.equal(faixas.length, 0, "nenhuma faixa e do BK; devolver vazio deixa o chamador cair na busca normal");
    }
  );
});

test("topTracksDoArtista sobe a faixa nomeada e mantem a ordem da fonte no resto", async () => {
  const faixas = [
    { videoId: "aaaaaaaaaaa", artist: "Legiao Urbana", title: "Faroeste Caboclo" },
    { videoId: "bbbbbbbbbbb", artist: "Legiao Urbana", title: "Tempo Perdido" },
    { videoId: "ccccccccccc", artist: "Legiao Urbana", title: "Que Pais E Este" }
  ];
  await comFaixas(faixas, async () => {
    const achadas = await topTracksDoArtista("Legiao Urbana", "Tempo Perdido", 3);
    assert.equal(achadas[0].videoId, "bbbbbbbbbbb", "a faixa nomeada sobe");
    // O resto mantem a ordem da fonte, que ja e ordem de popularidade.
    assert.deepEqual(achadas.slice(1).map((f) => f.videoId), ["aaaaaaaaaaa", "ccccccccccc"]);
  });
});

test("topTracksDoArtista aceita o sufixo '- Topic' do canal de catalogo", async () => {
  // O YouTube Music publica o catalogo do artista no canal '{Artista} - Topic'.
  // O sufixo e rotulo de canal, nao parte do nome.
  await comFaixas([{ videoId: "znx929Md8h4", artist: "BK - Topic", title: "Correria" }], async () => {
    const faixas = await topTracksDoArtista("BK", "", 10);
    assert.equal(faixas.length, 1, "'BK - Topic' e o canal do BK");
  });
});

test("topTracksDoArtista ignora 'feat.' no meio do credito sem quebrar o artista", async () => {
  await comFaixas(
    [{ videoId: "bQDe4H0NIv0", artist: "BK", title: "Sonho das Esquinas (feat. Filipe Ret & Portugal No Beat)" }],
    async () => {
      const faixas = await topTracksDoArtista("BK", "", 10);
      assert.equal(faixas.length, 1, "o 'feat.' esta no TITULO; o credito e so 'BK'");
    }
  );
});

test("topTracksDoArtista devolve vazio para artista curto demais sem chamar a rede", async () => {
  const original = globalThis.fetch;
  let chamou = false;
  globalThis.fetch = async () => { chamou = true; return { ok: true, json: async () => ({}) }; };
  try {
    assert.deepEqual(await topTracksDoArtista("B", "", 10), []);
    assert.deepEqual(await topTracksDoArtista("", "", 10), []);
    assert.equal(chamou, false, "nao deve chamar a rede para consulta invalida");
  } finally { globalThis.fetch = original; }
});
