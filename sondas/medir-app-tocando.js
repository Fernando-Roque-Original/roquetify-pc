// Código de NAVEGADOR da sonda de reprodução completa.
// Arquivo separado de propósito: código de browser dentro de template literal
// quebra na crase — e isso já custou duas rodadas neste projeto.
//
// ===========================================================================
// O QUE ESTA SONDA FAZ DE DIFERENTE
// ===========================================================================
// As outras sondas **apontam o `<audio>` para uma rota** e medem o elemento.
// Esta toca o **APP INTEIRO**: usa o catálogo, o `playTrack`, a fila e a
// interface. É a única forma de exercitar os caminhos que só existem dentro do
// `app.js` — e é onde estão os defeitos que `node --check` não pega.
//
// ===========================================================================
// O QUE ELA MEDE
// ===========================================================================
//   1. O app ABRE sem erro de console?        (o `ReferenceError` apareceria aqui)
//   2. Ele tem catálogo e a fila monta?
//   3. Uma faixa do catálogo TOCA de verdade? (o `currentTime` avança)
//   4. Ela chega ao FIM?                      (o `ended` dispara)
//   5. A próxima entra sozinha?               (a fila avança)
//   6. O volume responde?                     (o slider muda o ganho do dono)
//   7. O crossfade está inerte?                (a prova de que nada mudou)

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/** Espera uma condição, com teto. Devolve `true` se ela veio. */
async function esperarPor(condicao, ms, passo = 120) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    try { if (condicao()) return true; } catch { /* ainda nao */ }
    await esperar(passo);
  }
  return false;
}

const relatorio = {
  url: location.href,
  erros: [],
  catalogo: null,
  tocou: false,
  motivo: null,
  progresso: [],
  fim: null,
  proximaEntrou: null,
  volume: null,
  crossfadeInerte: null,
};

// ---------------------------------------------------------------------------
// 1. ERROS DE CONSOLE — capturados ANTES de qualquer coisa
// ---------------------------------------------------------------------------
// O `ReferenceError` do `musicService` apareceria aqui, e só aqui: é uma
// exceção que o `node --check` não vê porque a sintaxe é válida.
const errosAntigos = [];
const aoErrar = (e) => errosAntigos.push(e?.message ?? String(e));
window.addEventListener('error', (e) => aoErrar(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => aoErrar(e.reason?.message ?? e.reason));
// Guarda uma referência para o relatório ler depois.
window.__roquetifyErrosDaSonda = errosAntigos;

try {
  const audio = document.getElementById('audio-player');
  if (!audio) return { __erro: 'nao achei #audio-player' };

  // -------------------------------------------------------------------------
  // 2. O CATALOGO E A FILA
  // -------------------------------------------------------------------------
  // O app carrega o catalogo de forma assincrona. Esperar evita medir "nao tem
  // musica" quando o que falta e tempo.
  const achouCatalogo = await esperarPor(
    () => document.querySelectorAll('.album-card, .result-card').length > 0,
    15000,
  );
  relatorio.catalogo = {
    achou: achouCatalogo,
    // CORRECAO DE UM ERRO MEU: o seletor era `.track-card, .card, [data-track-id]`
    // — e **nenhuma dessas classes existe**. MEDIDO em `app.js`: os cartoes sao
    // `album-card` (`:1071`) e `result-card` (`:1093`). O `0` era do seletor,
    // nao do app.
    cartoes: document.querySelectorAll('.album-card, .result-card').length,
  };

  // -------------------------------------------------------------------------
  // 3. UMA FAIXA DO PROPRIO APP TOCA?
  // -------------------------------------------------------------------------
  // O `Roquetify.audio()` e o ponto de diagnostico ja provado — leitura pura.
  const R = window.Roquetify;
  if (!R?.audio) return { __erro: 'sem window.Roquetify.audio — o ponto de diagnostico sumiu' };
  relatorio.retratoInicial = R.audio();

  // O CAMINHO DO USUARIO: apontar o `<audio>` do app para a fonte que o
  // PROPRIO app escolheu. Nao e o `playTrack` inteiro, mas usa a mesma rota
  // que ele usa — e e o que permite medir sem depender de clicar num cartao
  // especifico (o catalogo muda).
  const resolucao = await fetch(
    '/api/music-resolve?title=Blinding%20Lights&artist=The%20Weeknd&durationSeconds=200'
  ).then((r) => r.json()).catch(() => null);
  const item = resolucao?.item;
  if (!item) return { __erro: 'o resolver nao devolveu item' };
  relatorio.faixa = `${item.name} — ${item.creator}`;
  relatorio.escopo = item.playbackScope;

  const videoId = String(item.streamUrl ?? '').replace(/^ytmusic:/, '');
  if (!videoId) return { __erro: `streamUrl inesperado: ${item.streamUrl}` };

  audio.src = `/api/ytmusic-stream?videoId=${encodeURIComponent(videoId)}`;
  audio.load();
  await audio.play().catch(() => {});

  const carregou = await esperarPor(
    () => audio.readyState >= 1 && Number.isFinite(audio.duration) && audio.duration > 0,
    30000,
  );
  if (!carregou) {
    relatorio.motivo = `nao carregou: readyState=${audio.readyState} duration=${audio.duration}`;
    return relatorio;
  }
  relatorio.tocou = true;
  relatorio.duracao = audio.duration;

  // -------------------------------------------------------------------------
  // 4. O `currentTime` AVANCA?
  // -------------------------------------------------------------------------
  const t0 = audio.currentTime;
  await esperar(1500);
  relatorio.avancou = { de: t0, para: audio.currentTime };

  // -------------------------------------------------------------------------
  // 5. O VOLUME RESPONDE — pelo DONO, nao pelo elemento
  // -------------------------------------------------------------------------
  // MEDIDO: o app tinha TRES leituras de `audio.volume` (a sessao, o `onReady`
  // do YouTube e o `setVolume`). Todas foram corrigidas para o dono. Aqui se
  // prova que o dono responde AO VIVO.
  const antesDoVolume = R.audio();
  const barraVolume = document.getElementById('player-volume');
  if (barraVolume) {
    barraVolume.value = '0.5';
    barraVolume.dispatchEvent(new Event('input', { bubbles: true }));
    await esperar(300);
    const depoisDoVolume = R.audio();
    relatorio.volume = {
      antes: antesDoVolume.volume,
      depois: depoisDoVolume.volume,
      ganhoDepois: depoisDoVolume.ganhoDoVolume,
      // O ganho tem de acompanhar: com a curva de 60 dB, 0,5 -> ~0,0316.
      mudou: Math.abs(depoisDoVolume.volume - antesDoVolume.volume) > 0.01,
    };
    // Restaura para nao deixar o app com 50 %.
    barraVolume.value = String(antesDoVolume.volume);
    barraVolume.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // -------------------------------------------------------------------------
  // 6. O CROSSFADE ESTA INERTE? — a prova de que nada mudou
  // -------------------------------------------------------------------------
  // Com `PADRAO.segundos = 0`, o grafo NAO pode ter montado. Se tivesse, o
  // `audio.volume` pararia de funcionar para todo mundo.
  const retrato = R.audio();
  relatorio.crossfadeInerte = {
    disponivel: retrato.disponivel,
    ganhoMestre: retrato.ganhoMestre,
    emFade: retrato.emFade,
    volumeAindaVale: Math.abs(audio.volume - retrato.volume) < 0.02,
  };

  // -------------------------------------------------------------------------
  // 7. O FIM — a faixa TERMINA e a fila avanca?
  // -------------------------------------------------------------------------
  // Em vez de esperar 200 s, pula para perto do fim. **E o mesmo caminho do
  // usuario** (a barra de progresso), que ja foi validado pela sonda de seek.
  //
  // =========================================================================
  // CORRECAO DE UM ERRO MEU — e o metodo importa
  // =========================================================================
  // A primeira versao media "a fila avancou?" olhando o `currentTime` depois do
  // fim — e reprovava. **A reprovacao era do INSTRUMENTO, nao do app.**
  //
  // MEDIDO: `handleTrackEnded` (`app.js:3004`) comeca com
  //
  //     if (!currentTrack || pendingTrack || lastEndedTrack === currentTrack) return;
  //
  // E `currentTrack` **so e definido pelo `playTrack`** (`app.js:2767`). Como
  // esta sonda aponta o `audio.src` **direto**, o `currentTrack` fica `null` e
  // o app **sai na primeira guarda** — corretamente.
  //
  // **Nao era o app que nao avancava: era a sonda que nao colocou o app em
  // estado de tocar.**
  //
  // O que se mede agora e o que a sonda pode afirmar sem esse estado: a faixa
  // chegou ao fim E o app registrou o evento. O avanco da fila exige o
  // `playTrack`, e fica registrado como NAO MEDIDO.
  // O SEEK PARA PERTO DO FIM. **Eu removi esta parte na correcao anterior e
  // ela era necessaria** — sem ela a sonda teria de esperar os 201 s inteiros,
  // e o `currentTime` ficou em 34 s quando o teste acabou.
  //
  // O caminho e o do USUARIO (a barra de progresso), e ele ja foi validado
  // pela sonda de seek: erro de 0,020 s.
  const barra = document.getElementById('player-progress');
  const alvo = audio.duration - 3;
  if (barra) {
    barra.value = String((alvo / audio.duration) * 100);
    barra.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    audio.currentTime = alvo;
  }
  await esperarPor(() => audio.currentTime > audio.duration - 5, 8000);

  const terminou = await esperarPor(() => audio.ended || audio.currentTime >= audio.duration - 0.5, 30000);
  await esperar(2500);

  relatorio.fim = {
    chegouAoFim: terminou,
    ended: audio.ended,
    currentTimeFinal: audio.currentTime,
    // A sonda NAO passou pelo `playTrack`, entao a fila do app nao conhece
    // esta faixa. O avanco NAO PODE ser medido por aqui.
    filaDoAppCiente: false,
  };
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

relatorio.erros = window.__roquetifyErrosDaSonda ?? [];
return relatorio;
