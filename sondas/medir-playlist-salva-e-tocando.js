// CÃ³digo de NAVEGADOR: importar a playlist do operador, SALVAR e TOCAR em sequencia.
// Arquivo separado de propÃ³sito: cÃ³digo de browser dentro de template literal
// quebra na crase â€” ja aconteceu tres vezes hoje.
//
// ===========================================================================
// AS QUATRO PERGUNTAS QUE FALTAVAM â€” e o pedido textual do operador
// ===========================================================================
//   "faz o teste de colocar o link de uma playlist de ela tocar todas as
//    musicas e SALVAR ELA EM PLAYLIST SALVAS no nosso app para tocar nele"
//
// Ja medido (fora do navegador): **98/100 resolvem `full`, zero previas.**
//
// **Falta medir o que so acontece DENTRO do app:**
//
//   1. a playlist PERSISTE na biblioteca?  (o pedido: "salvar em playlists salvas")
//   2. ela REABRE depois de recarregar?
//   3. as faixas TOCAM?                    (o pedido: "tocar todas as musicas")
//   4. a ORDEM se mantem ao tocar em sequencia?
//
// **Estas quatro nao podem ser medidas por curl** â€” precisam do localStorage,
// do <audio> e do roteador do app.

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function esperarPor(condicao, ms, passo = 250) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    try { if (condicao()) return true; } catch { /* ainda nao */ }
    await esperar(passo);
  }
  return false;
}

const relatorio = { url: location.href };
const ID = 'p-do-operador';

try {
  // =========================================================================
  // LIMPA O ESTADO DE SONDA ANTES DE SEMEAR
  // =========================================================================
  // A mesma licao: as execucoes anteriores deixam playlists no `localStorage`.
  // **A sonda que nao limpa mede a soma de todas as execucoes anteriores.**
  //
  // Nesta sonda o sintoma foi outro: a sidebar reportou `apareceu: false` numa
  // execucao e `true` na seguinte â€” **porque o storage acumulava playlists** e
  // a barra lateral so mostra as 12 primeiras (`renderSidebarPlaylists`).
  relatorio.chavesAntes = Object.keys(localStorage);
  try { localStorage.clear(); } catch { /* storage indisponivel */ }

  // =========================================================================
  // 1. IMPORTA PELO SERVIDOR E GRAVA NO localStorage â€” o caminho que o app usa
  // =========================================================================
  // Nao se inventa um formato: le-se o que o `/api/playlist-import` devolve e
  // grava-se com a MESMA chave que o app usa (`roquetify:playlists`).
  const resposta = await fetch('/api/playlist-import', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ provider: 'spotify', id: '2Bu09mvyrvbfTGmcc6qKbm', publicPreview: true }),
  });
  const importado = await resposta.json();
  if (!importado?.tracks?.length) return { __erro: 'a importacao nao devolveu faixas' };

  relatorio.importou = {
    nome: importado.name,
    faixas: importado.tracks.length,
    completude: importado.importCompleteness?.status,
  };

  // O formato da playlist: `{ id, nome, faixas }` â€” o que o `sanearPlaylists`
  // aceita (`playlists.mjs:128` le `p.faixas`).
  const playlist = {
    id: ID,
    nome: 'Piratas Ninjas (teste)',
    faixas: importado.tracks.map((t) => ({
      id: t.id, name: t.name, creator: t.creator,
      ...(t.artistNames ? { artistNames: t.artistNames } : {}),
      durationSeconds: t.durationSeconds,
      artworkUrl: t.artworkUrl,
      source: t.source, remoteId: t.remoteId,
    })),
    criadaEm: new Date().toISOString(),
  };

  localStorage.setItem('roquetify:playlists', JSON.stringify([playlist]));

  // =========================================================================
  // 2. A PLAYLIST PERSISTE?  (a pergunta 1)
  // =========================================================================
  const gravado = JSON.parse(localStorage.getItem('roquetify:playlists') ?? '[]').find((p) => p.id === ID);
  relatorio.gravou = {
    existeNoStorage: Boolean(gravado),
    faixas: gravado?.faixas?.length ?? 0,
    // A prova de que o formato e o que o app le: o saneador tem de ACEITAR.
    aceitoPeloSaneador: null,
  };

  const modulos = await import('/src/playlists.mjs?v=77');
  const saneado = modulos.sanearPlaylists(JSON.parse(localStorage.getItem('roquetify:playlists') ?? '[]'));
  const minha = saneado.find((p) => p.id === ID);
  relatorio.gravou.aceitoPeloSaneador = Boolean(minha);
  relatorio.gravou.faixasDepoisDoSaneador = minha?.faixas?.length ?? 0;
  relatorio.gravou.curtidasSeparadas = saneado.filter((p) => modulos.eCurtidas(p)).length;

  // =========================================================================
  // 3. A INTERFACE MOSTRA?  (a pergunta 2, primeira metade)
  // =========================================================================
  // A sidebar mostra PLAYLISTS â€” entao ela tem de listar esta.
  const linha = await esperarPor(
    () => [...document.querySelectorAll('#sidebar-favorites a')].some((a) => a.getAttribute('href')?.includes(ID)),
    6000,
  );
  relatorio.sidebar = {
    apareceu: linha,
    links: [...document.querySelectorAll('#sidebar-favorites a')].map((a) => a.getAttribute('href')),
  };

  // =========================================================================
  // 4. ABRIR A PLAYLIST E TOCAR  (as perguntas 3 e 4)
  // =========================================================================
  location.hash = `#/playlist/${ID}`;
  const abriu = await esperarPor(() => {
    const t = document.getElementById('playlist-title');
    return t && /Piratas/i.test(t.textContent ?? '');
  }, 8000);
  relatorio.abriu = { conseguiu: abriu, titulo: document.getElementById('playlist-title')?.textContent ?? null };

  if (!abriu) return relatorio;

  // Quantas linhas a tela desenhou?
  //
  // O SELETOR CERTO â€” e o errado custou uma conclusao falsa.
  // MEDIDO: a primeira versao procurava `#playlist-view li, .track-row,
  // [data-track-id]` e reportou **0 linhas**. Eu quase registrei "a tela nao
  // desenha a playlist".
  //
  // **O markup real e `article.library-row` dentro de `div.library-list`**
  // (`app.js:1799-1804`), e nenhum dos tres seletores casa com ele.
  const itens = [...document.querySelectorAll('#playlist-tracks article.library-row')];
  relatorio.tela = {
    linhasDesenhadas: itens.length,
    // O estado de vazio e uma alternativa legitima â€” se ele aparece, a tela
    // decidiu que NAO ha faixas.
    estadoVazio: document.querySelectorAll('#playlist-tracks .empty-state').length,
    resumo: document.getElementById('playlist-summary')?.textContent ?? null,
    // Quantas faixas gravadas TEM `streamUrl`?
    // `renderPlaylist` marca `visiblePlayableTracks = faixas.filter(f => f.streamUrl)`
    // (`app.js:1762`) e desabilita o botao sem elas (`:1773`).
    comStreamUrl: JSON.parse(localStorage.getItem('roquetify:playlists') ?? '[]')
      .find((p) => p.id === ID)?.faixas?.filter((f) => f.streamUrl).length ?? null,
  };

  // O botao de tocar a playlist
  const botaoPlay = document.getElementById('playlist-play');
  relatorio.tela.temBotaoPlay = Boolean(botaoPlay);
  relatorio.tela.botaoHabilitado = botaoPlay ? !botaoPlay.disabled : null;

  if (!botaoPlay || botaoPlay.disabled) return relatorio;

  // -------------------------------------------------------------------------
  // TOCAR â€” e medir o que o <audio> faz
  // -------------------------------------------------------------------------
  const audio = document.getElementById('audio-player');
  if (!audio) return { __erro: 'sem #audio-player' };

  const eventos = { ended: 0, error: 0, play: 0 };
  const ouvirEnded = () => { eventos.ended += 1; };
  const ouvirErro = () => { eventos.error += 1; };
  const ouvirPlay = () => { eventos.play += 1; };
  audio.addEventListener('ended', ouvirEnded);
  audio.addEventListener('error', ouvirErro);
  audio.addEventListener('play', ouvirPlay);

  const fontes = [];
  const verFonte = () => {
    const atual = audio.src.replace(/^https?:\/\/[^/]+/, '');
    if (atual && fontes.at(-1) !== atual) fontes.push(atual);
  };
  const intervalo = setInterval(verFonte, 200);

  botaoPlay.click();

  // =========================================================================
  // 5. ESPERA A PRIMEIRA FAIXA TOCAR DE VERDADE
  // =========================================================================
  const tocou = await esperarPor(() => audio.readyState >= 2 && audio.currentTime > 1.5, 45000);
  relatorio.tocou = {
    comecou: tocou,
    currentTime: Math.round(audio.currentTime * 10) / 10,
    duracao: audio.duration,
    readyState: audio.readyState,
    erroDeMidia: audio.error?.code ?? null,
  };

  if (!tocou) {
    clearInterval(intervalo);
    audio.removeEventListener('ended', ouvirEnded);
    audio.removeEventListener('error', ouvirErro);
    audio.removeEventListener('play', ouvirPlay);
    return relatorio;
  }

  // =========================================================================
  // 6. AVANCA PELAS FAIXAS â€” o pedido e "tocar TODAS"
  // =========================================================================
  // Nao se espera 100 faixas inteiras (seriam ~6 horas). **Avanca de proposito
  // pelo botao de proxima**, que e o caminho do usuario, e conta quantas
  // comecaram a tocar. **Isto mede a SEQUENCIA, nao a duracao de cada uma.**
  const botaoProxima = document.getElementById('player-next');
  let avancou = 0;
  const maximo = 12;

  for (let i = 0; i < maximo; i += 1) {
    if (!botaoProxima) break;
    const antesT = audio.currentTime;
    const antesSrc = audio.src;
    botaoProxima.click();
    const trocou = await esperarPor(
      () => audio.src !== antesSrc && audio.readyState >= 2,
      15000,
    );
    if (trocou) avancou += 1;
    else break;
    await esperar(400);
  }

  clearInterval(intervalo);
  await esperar(300);

  relatorio.sequencia = {
    avancou,
    maximoTentado: maximo,
    eventos,
    fontesDistintas: fontes.length,
    primeirasFontes: fontes.slice(0, 4),
    // A fonte muda a cada avanco? Se nao mudar, a fila esta presa.
    mudouDeFonte: new Set(fontes).size > 1,
  };

  // =========================================================================
  // 7. O CROSSFADE NAO MEXEU EM NADA
  // =========================================================================
  const R = window.Roquetify;
  if (R?.audio) {
    const retrato = R.audio();
    relatorio.crossfade = { disponivel: retrato.disponivel, ganhoMestre: retrato.ganhoMestre };
  }

  audio.removeEventListener('ended', ouvirEnded);
  audio.removeEventListener('error', ouvirErro);
  audio.removeEventListener('play', ouvirPlay);
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
