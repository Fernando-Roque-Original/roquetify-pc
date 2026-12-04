// A ORDEM REAL DA FILA — nao a que a tela mostra, a que o `currentTrack` e.
//
// ===========================================================================
// O QUE AS DUAS TENTATIVAS MOSTRARAM
// ===========================================================================
// A sonda da playlist inteira parou na MESMA faixa nas duas vezes:
//
//     1. Stephen Marley & Damian Marley - Jah Army     215s   ok
//     2. Medication (feat. Stephen Marley)               0s   ERRO DE MIDIA
//
// **Nenhum dos dois nomes esta na playlist importada.** Medido fora do
// navegador:
//
//     a playlist:  1. Welcome To Jamrock   2. It Was A Good Day   3. FE!N
//     "Medication" NAO esta na playlist — e resolve `full` normalmente
//
// **E o seletor da sonda esta CERTO:** `#player-title` e escrito pelo app em
// `app.js:3071`, com o `item.name` que esta tocando.
//
// ===========================================================================
// A PERGUNTA AGORA
// ===========================================================================
// Se a tela mostra "Medication" e o `#player-title` e fiel, entao **a fila
// entregou "Medication"**. Mas a playlist importada nao tem essa faixa.
//
// **Duas hipoteses:**
//
//   A) **A sessao esta poluida** — o perfil do Chrome acumulou uma playlist
//      antiga, e a sonda toca a fila ERRADA.
//   B) **A fila muda sozinha** — o app adiciona faixas (autoplay,
//      `queueContinuation`) e a sequencia sai do que foi importado.
//
// **Este script usa um perfil NOVO e limpo, e le a fila REAL.** Se a ordem sair
// certa no perfil limpo, a hipotese A esta certa e nao ha defeito.
//
// Roda com: node sondas/medir-ordem-real-da-fila.mjs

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

try {
  // -------------------------------------------------------------------------
  // 1. LIMPA o storage ANTES de semear — a hipotese A
  // -------------------------------------------------------------------------
  // **Se a sonda anterior estava tocando uma fila antiga, e porque o perfil
  // guardou algo.** Aqui o storage e limpo por completo primeiro.
  const chavesAntes = Object.keys(localStorage);
  relatorio.storageAntes = chavesAntes;
  localStorage.clear();
  relatorio.storageLimpo = Object.keys(localStorage).length === 0;

  // -------------------------------------------------------------------------
  // 2. Semeia a playlist importada
  // -------------------------------------------------------------------------
  const r = await fetch('/api/playlist-import', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ provider: 'spotify', id: '2Bu09mvyrvbfTGmcc6qKbm', publicPreview: true }),
  });
  const importado = await r.json();
  const faixas = importado.tracks.slice(0, 5).map((t) => ({
    id: t.id, name: t.name, creator: t.creator,
    ...(t.artistNames ? { artistNames: t.artistNames } : {}),
    durationSeconds: t.durationSeconds, source: t.source, remoteId: t.remoteId,
    streamUrl: t.streamUrl, playbackType: t.playbackType, fullOnly: t.fullOnly,
  }));

  // **A PROVA:** os nomes que EU semeei, na ordem.
  relatorio.oQueEuSemeei = faixas.map((f) => f.name);

  localStorage.setItem('roquetify:playlists', JSON.stringify([
    { id: 'p-ordem', nome: 'Ordem', faixas, criadaEm: new Date().toISOString() },
  ]));

  location.hash = '#/playlist/p-ordem';
  await esperarPor(() => document.querySelectorAll('#playlist-tracks article.library-row').length === 5, 9000);

  // **A PROVA 2:** o que a TELA mostra, na ordem.
  relatorio.oQueATelaMostra = [...document.querySelectorAll('#playlist-tracks article.library-row')]
    .map((linha) => linha.querySelector('strong')?.textContent?.trim() ?? linha.textContent?.trim().slice(0, 40));

  // -------------------------------------------------------------------------
  // 3. TOCA A PRIMEIRA E LE A FILA A CADA PASSO
  // -------------------------------------------------------------------------
  const audio = document.getElementById('audio-player');
  const primeira = document.querySelector('#playlist-tracks article.library-row');
  [...primeira.querySelectorAll('button')].find((b) => /Ouvir/i.test(b.textContent ?? ''))?.click();

  await esperarPor(() => audio.readyState >= 2 && audio.currentTime > 0.8, 45000);

  const nomeNaTela = () => document.getElementById('player-title')?.textContent?.trim() ?? null;
  const botaoProxima = document.getElementById('player-next');

  const passos = [{
    passo: 0,
    nomeNaTela: nomeNaTela(),
    src: audio.src.replace(/^https?:\/\/[^/]+/, ''),
    duracao: Math.round((audio.duration || 0) * 10) / 10,
  }];

  for (let i = 1; i <= 4; i += 1) {
    const antes = nomeNaTela();
    botaoProxima?.click();

    // Espera o nome mudar E a faixa ficar pronta — ou um erro aparecer.
    await esperarPor(
      () => (nomeNaTela() !== antes && audio.readyState >= 3 && audio.duration > 0) || audio.error,
      40000,
    );
    await esperar(500);

    passos.push({
      passo: i,
      nomeNaTela: nomeNaTela(),
      src: audio.src.replace(/^https?:\/\/[^/]+/, ''),
      duracao: Math.round((audio.duration || 0) * 10) / 10,
      erroDeMidia: audio.error?.code ?? null,
    });
    if (audio.error) break;
  }

  relatorio.passos = passos;
  // **A COMPARACAO QUE IMPORTA:** a ordem que a tela seguiu bate com o que eu
  // semeei?
  const oQueTocou = passos.map((p) => p.nomeNaTela);
  relatorio.comparacao = {
    semeei: relatorio.oQueEuSemeei,
    tocou: oQueTocou,
    // Quantos nomes que tocaram estao na playlist?
    quantosEstaoNaPlaylist: oQueTocou.filter((n) => relatorio.oQueEuSemeei.includes(n)).length,
  };
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
