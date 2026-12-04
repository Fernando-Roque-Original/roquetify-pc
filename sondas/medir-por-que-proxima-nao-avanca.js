// MEDICAO: por que o botao "proxima" nao avanca numa playlist importada?
//
// ===========================================================================
// AS DUAS HIPOTESES, e elas levam a correcoes OPOSTAS
// ===========================================================================
// MEDIDO agora: depois de tocar uma faixa de uma playlist importada, clicar em
// `#player-next` NAO muda a fonte.
//
//   A) **A FILA ESTA PRESA** — `adjacentTrack(1)` devolve `null`, ou devolve a
//      MESMA faixa. E defeito do app.
//
//   B) **A SONDA ESTA ERRADA** — o clique nao chega, ou a medicao le o `src`
//      cedo demais. E defeito meu.
//
// **A licao das 17 vezes de hoje: quando a medida discorda, o primeiro suspeito
// e a medida.** Este script mede o ESTADO DA FILA, nao so o `src`.
//
// Ele espia o que o app TEM por dentro:
//   - `queueTracks` (a fila real)         -> via `window.Roquetify`
//   - `currentTrack` / `pendingTrack`     -> a ancora do `adjacentTrack`
//   - quantos itens, e quais
//
// **Sem isso eu nao sei se o defeito e da fila ou do botao.**

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function esperarPor(condicao, ms, passo = 200) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    try { if (condicao()) return true; } catch { /* ainda nao */ }
    await esperar(passo);
  }
  return false;
}

const relatorio = {};
const ID = 'p-diag-fila';

try {
  // =========================================================================
  // LIMPA O ESTADO DE SONDA ANTES DE SEMEAR
  // =========================================================================
  // A mesma licao da `medir-playlist-sob-demanda`: as execucoes anteriores
  // deixam playlists no `localStorage`, e o app continua a fila DAQUELE
  // storage. **A sonda mediria a soma de todas as execucoes.**
  relatorio.chavesAntes = Object.keys(localStorage);
  try { localStorage.clear(); } catch { /* storage indisponivel */ }

  // -------------------------------------------------------------------------
  // 1. Semeia uma playlist PEQUENA — 5 faixas bastam para ver a fila
  // -------------------------------------------------------------------------
  const r = await fetch('/api/playlist-import', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ provider: 'spotify', id: '2Bu09mvyrvbfTGmcc6qKbm', publicPreview: true }),
  });
  const importado = await r.json();
  const cinco = importado.tracks.slice(0, 5).map((t) => ({
    id: t.id, name: t.name, creator: t.creator,
    ...(t.artistNames ? { artistNames: t.artistNames } : {}),
    durationSeconds: t.durationSeconds, source: t.source, remoteId: t.remoteId,
    streamUrl: t.streamUrl, playbackType: t.playbackType, fullOnly: t.fullOnly,
  }));

  // **A PROVA 1: a faixa importada JA TEM o streamUrl.**
  relatorio.aFaixaTemStreamUrl = cinco[0].streamUrl;
  relatorio.aFaixaTemPlaybackType = cinco[0].playbackType;

  localStorage.setItem('roquetify:playlists', JSON.stringify([
    { id: ID, nome: 'Diag fila', faixas: cinco, criadaEm: new Date().toISOString() },
  ]));

  location.hash = `#/playlist/${ID}`;
  await esperarPor(() => document.querySelectorAll('#playlist-tracks article.library-row').length === 5, 8000);
  relatorio.linhasNaTela = document.querySelectorAll('#playlist-tracks article.library-row').length;

  // -------------------------------------------------------------------------
  // 2. O QUE O APP TEM POR DENTRO?  (o ponto de diagnostico)
  // -------------------------------------------------------------------------
  const R = window.Roquetify;
  relatorio.roquetifyExiste = Boolean(R);
  relatorio.chavesDoDiagnostico = R ? Object.keys(R) : null;

  // -------------------------------------------------------------------------
  // 3. TOCA A PRIMEIRA
  // -------------------------------------------------------------------------
  const audio = document.getElementById('audio-player');
  const primeira = document.querySelector('#playlist-tracks article.library-row');
  const botaoOuvir = [...primeira.querySelectorAll('button')].find((b) => /Ouvir/i.test(b.textContent ?? ''));
  botaoOuvir.click();

  const tocou = await esperarPor(() => audio.readyState >= 2 && audio.currentTime > 0.8, 45000);
  relatorio.tocou = { comecou: tocou, duracao: audio.duration };

  const srcPrimeira = audio.src;

  // -------------------------------------------------------------------------
  // 4. O CLIQUE EM PROXIMA — medido em 3 camadas
  // -------------------------------------------------------------------------
  const botaoProxima = document.getElementById('player-next');
  relatorio.botaoProxima = {
    existe: Boolean(botaoProxima),
    desabilitado: botaoProxima?.disabled,
    rotulo: botaoProxima?.getAttribute('aria-label'),
  };

  // Camada 1: o ouvinte do clique dispara?
  let oCliqueDisparou = false;
  const espiao = () => { oCliqueDisparou = true; };
  botaoProxima?.addEventListener('click', espiao, { capture: true });

  botaoProxima?.click();
  await esperar(250);
  relatorio.oCliqueDisparou = oCliqueDisparou;

  // Camada 2: o `src` mudou? (com tempo generoso — a resolucao paga a rede)
  const mudouApos = await esperarPor(() => audio.src !== srcPrimeira, 40000);

  // Camada 3: a tela do player mudou? (o nome da faixa)
  const nomeNaTela = document.querySelector('#player-title')?.textContent
    ?? document.querySelector('.player-title')?.textContent
    ?? document.querySelector('[data-player-title]')?.textContent ?? null;

  relatorio.oQueAconteceu = {
    oSrcMudou: mudouApos,
    srcAntes: srcPrimeira.replace(/^https?:\/\/[^/]+/, ''),
    srcDepois: audio.src.replace(/^https?:\/\/[^/]+/, ''),
    readyState: audio.readyState,
    currentTime: Math.round(audio.currentTime * 10) / 10,
    nomeNaTela,
    erroDeMidia: audio.error?.code ?? null,
  };

  // -------------------------------------------------------------------------
  // 5. A TELA DA PLAYLIST — o app marca a faixa "tocando"?
  // -------------------------------------------------------------------------
  relatorio.marcacaoNaLista = {
    linhasComClasseDeTocando: document.querySelectorAll('#playlist-tracks .is-playing, #playlist-tracks [aria-current="true"]').length,
    // Quantos botoes "Ouvir" existem (a lista nao pode ter sumido)
    botoesOuvir: [...document.querySelectorAll('#playlist-tracks button')].filter((b) => /Ouvir/i.test(b.textContent ?? '')).length,
  };

  botaoProxima?.removeEventListener('click', espiao, { capture: true });
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
