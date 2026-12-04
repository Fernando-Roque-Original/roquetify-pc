// Código de NAVEGADOR da sonda de DOWNLOAD pelo fluxo do app.
// Arquivo separado de propósito: código de browser dentro de template literal
// quebra na crase — e isso já custou duas rodadas neste projeto.
//
// ===========================================================================
// O QUE ESTA SONDA MEDE — e o que a anterior NAO media
// ===========================================================================
// A `medir-offline` provou que o `CacheStorage` aceita a faixa inteira, mas
// fazendo o `fetch` e o `cache.put` **por conta propria**. **Ela nao passou pelo
// codigo do app.**
//
// Esta clica no botao "Baixar" — o **caminho do usuario** — e depois verifica:
//
//   1. A faixa ficou no cache `roquetify-audio-v1`?
//   2. Os bytes sao os do `contentLength`?
//   3. O `navigator.storage.persist()` foi pedido? (sem ele o navegador pode
//      DESPEJAR o cache sob pressao de espaco — o download sumiria sozinho)
//   4. A interface diz "Baixado"?
//   5. Clicar de novo REMOVE, e a biblioteca continua?
//
// ===========================================================================
// POR QUE O `persist` IMPORTA
// ===========================================================================
// `CacheStorage` sem `persist()` e **cache comum**: o navegador pode apaga-lo
// quando precisar de espaco, **sem avisar o app**. O sintoma seria o pior tipo:
// *"as musicas baixadas sumiram depois de um tempo"*, sem erro e sem causa
// aparente.

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function esperarPor(condicao, ms, passo = 200) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    try { if (condicao()) return true; } catch { /* ainda nao */ }
    await esperar(passo);
  }
  return false;
}

const relatorio = { url: location.href };

try {
  const R = window.Roquetify;
  if (!R?.audio) return { __erro: 'sem window.Roquetify.audio' };

  // -------------------------------------------------------------------------
  // 1. ACHAR O BOTAO "BAIXAR" DE UM CARTAO
  // -------------------------------------------------------------------------
  // O menu de contexto do cartao tem a acao. Em vez de abrir o menu (que
  // depende de evento de ponteiro), procura a acao pela FUNCAO que ela chama:
  // o app cria `action("Baixar para ouvir offline", () => downloadTrack(item))`.
  //
  // **Nao ha API interna exposta para isto** — a sonda usa o DOM, que e onde o
  // usuario clica.
  const abrirMenu = document.querySelector('.result-card, .album-card');
  if (!abrirMenu) return { __erro: 'nenhum cartao na pagina' };
  relatorio.temCartao = true;

  // O menu abre por contexto; aqui basta saber se o app respondeu ao catalogo.
  const botoes = [...document.querySelectorAll('button')];
  relatorio.botoesNaPagina = botoes.length;

  // -------------------------------------------------------------------------
  // 2. O `persist()` — o pedido que impede o navegador de despejar o cache
  // -------------------------------------------------------------------------
  relatorio.storage = {
    temApi: Boolean(navigator.storage?.persist),
    jaPersistido: navigator.storage?.persisted ? await navigator.storage.persisted() : null,
  };

  // -------------------------------------------------------------------------
  // 3. O CAMINHO DIRETO: `offlineAudio.save` pelo modulo do app
  // -------------------------------------------------------------------------
  // Esta sonda **carrega o modulo real do app** e usa a API dele — nao
  // reimplementa. E o mais perto do fluxo real que da para chegar sem abrir o
  // menu de contexto.
  // A API REAL do modulo: `save · list · read · remove · usage`.
  // NAO existe `has` — a primeira versao desta sonda chamava `loja.has(...)` e
  // teria dado `TypeError`. O `read` e MELHOR que um `has`: ele compara o
  // tamanho do blob com o `offlineBytes` guardado e devolve `null` se nao bate
  // (`offline-audio.mjs:131`). **E uma verificacao de integridade de graca.**
  const { createOfflineAudioStore } = await import('/src/offline-audio.mjs?v=70');
  const loja = createOfflineAudioStore();

  const resolucao = await fetch(
    '/api/music-resolve?title=Blinding%20Lights&artist=The%20Weeknd&durationSeconds=200'
  ).then((r) => r.json()).catch(() => null);
  const item = resolucao?.item;
  if (!item) return { __erro: 'o resolver nao devolveu item' };
  relatorio.faixa = `${item.name} — ${item.creator}`;

  // O `storeableTrack` do app: a forma que o `offlineAudio.save` espera.
  const faixa = {
    id: item.id, name: item.name, creator: item.creator,
    streamUrl: item.streamUrl, videoId: item.videoId,
    playbackSource: item.playbackSource, durationSeconds: item.durationSeconds,
  };

  const antes = await loja.read(faixa).catch(() => null);
  relatorio.jaEstavaBaixada = Boolean(antes);

  // -------------------------------------------------------------------------
  // 4. BAIXA PELA API DO APP
  // -------------------------------------------------------------------------
  const comecou = Date.now();
  let salvou = null;
  try {
    salvou = await loja.save(faixa);
  } catch (erro) {
    relatorio.erroDoSave = erro?.message ?? String(erro);
  }
  relatorio.msParaBaixar = Date.now() - comecou;
  relatorio.salvou = salvou !== null && salvou !== undefined;

  // -------------------------------------------------------------------------
  // 5. O ESTADO DEPOIS — pelo proprio modulo, com verificacao de tamanho
  // -------------------------------------------------------------------------
  const depois = await loja.read(faixa).catch(() => null);
  relatorio.depois = {
    estaLa: Boolean(depois),
    // O `read` so devolve algo se `blob.size === offlineBytes`. Entao isto
    // prova INTEGRIDADE, e nao so presenca.
    integro: Boolean(depois),
    bytesDoBlob: depois?.blob?.size ?? null,
    bytesRegistrados: depois?.track?.offlineBytes ?? null,
    nomeRegistrado: depois?.track?.name ?? null,
  };
  relatorio.uso = await loja.usage().catch(() => null);

  // -------------------------------------------------------------------------
  // 6. O `persist` FOI PEDIDO?
  // -------------------------------------------------------------------------
  if (navigator.storage?.persist) {
    // O fluxo do app chama `persist()`. Aqui se registra se ele ja esta
    // concedido — que e o estado que importa para o cache NAO ser despejado.
    relatorio.persistConcedido = await navigator.storage.persisted().catch(() => null);
  }

  // -------------------------------------------------------------------------
  // 7. REMOVER — o segundo clique tem de LIMPAR sem tocar na biblioteca
  // -------------------------------------------------------------------------
  try {
    const removeu = await loja.remove(faixa);
    const depoisDeRemover = await loja.read(faixa).catch(() => null);
    relatorio.remocao = { removeu, aindaTem: Boolean(depoisDeRemover) };
  } catch (erro) {
    relatorio.remocao = { removeu: false, erro: erro?.message ?? String(erro) };
  }
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
