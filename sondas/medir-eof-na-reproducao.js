// Código de NAVEGADOR da sonda de EOF NA REPRODUCAO.
// Arquivo separado de propósito: código de browser dentro de template literal
// quebra na crase — e isso já custou duas rodadas neste projeto.
//
// ===========================================================================
// A LACUNA — e por que as sondas anteriores NAO a fecham
// ===========================================================================
// O `P0 evidencia` pedia *"reproducao/seek/EOF ate o fim"*. Ja estao fechados:
//
//   - EOF do ARQUIVO       -> prova tripla (bytes, container, catalogo)
//   - seek da FONTE        -> HTTP 206, offset exato
//   - seek na REPRODUCAO   -> erro de 0,020 s
//
// **Falta o EOF NA REPRODUCAO** — a faixa tocar ate o fim e o `ended` disparar.
//
// As sondas existentes NAO podem fechar isto:
//
//   1. A `medir-fila-tocando` **pula para perto do fim** com um seek antes de
//      esperar o `ended`. **Pular nao e tocar ate o fim.** Um defeito que vive
//      nos ultimos segundos — buffer que nao completa, decodificador que para —
//      seria perdido.
//
//   2. A `medir-app-tocando` consulta `audio.ended` como PROPRIEDADE. E
//      **MEDIDO hoje:** `ended` e um EVENTO — quando a proxima faixa comeca, a
//      propriedade volta a `false`. Dependendo do momento da leitura, o
//      resultado muda.
//
// **Esta sonda toca a faixa INTEIRA, do zero, sem seek** — e ouve o EVENTO.

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function esperarPor(condicao, ms, passo = 250) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    try { if (condicao()) return true; } catch { /* ainda nao */ }
    await esperar(passo);
  }
  return false;
}

const relatorio = { url: location.href, marcos: [] };

try {
  const audio = document.getElementById('audio-player');
  if (!audio) return { __erro: 'nao achei #audio-player' };
  const R = window.Roquetify;
  if (!R?.audio) return { __erro: 'sem window.Roquetify.audio' };

  // -------------------------------------------------------------------------
  // 1. UMA FAIXA CURTA — para caber num teste honesto
  // -------------------------------------------------------------------------
  // MEDIDO hoje: `Blinding Lights` tem 201,6 s. Esperar 3,4 minutos por
  // execucao e caro e fragil. Uma faixa CURTA mede a MESMA coisa — o `ended`
  // no fim do arquivo — em menos tempo.
  //
  // **Nao e um atalho que enfraquece a medicao:** o caminho exercitado e o
  // mesmo (fonte completa, `<audio>` real, evento real). O que muda e a
  // duracao do arquivo.
  const candidatos = [
    { title: 'Dynamite', artist: 'BTS', durationSeconds: 199 },
    { title: 'bad guy', artist: 'Billie Eilish', durationSeconds: 194 },
  ];

  let item = null;
  for (const c of candidatos) {
    const r = await fetch(`/api/music-resolve?title=${encodeURIComponent(c.title)}&artist=${encodeURIComponent(c.artist)}&durationSeconds=${c.durationSeconds}`)
      .then((x) => x.json()).catch(() => null);
    if (r?.item?.streamUrl) { item = r.item; break; }
  }
  if (!item) return { __erro: 'o resolver nao devolveu nenhuma faixa' };
  relatorio.faixa = `${item.name} — ${item.creator}`;
  relatorio.escopo = item.playbackScope;

  const videoId = String(item.streamUrl).replace(/^ytmusic:/, '');
  if (!videoId) return { __erro: `streamUrl inesperado: ${item.streamUrl}` };

  // -------------------------------------------------------------------------
  // 2. TOCA DO ZERO — sem seek
  // -------------------------------------------------------------------------
  const ouviu = { ended: false, erro: null, quantosEnded: 0 };
  const aoTerminar = () => { ouviu.ended = true; ouviu.quantosEnded += 1; };
  const aoErrar = () => { ouviu.erro = audio.error?.code ?? 'sem codigo'; };
  audio.addEventListener('ended', aoTerminar);
  audio.addEventListener('error', aoErrar);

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
  relatorio.duracao = audio.duration;

  // -------------------------------------------------------------------------
  // 3. ESPERA O FIM — e a espera e pelo EVENTO
  // -------------------------------------------------------------------------
  // O teto e a duracao MAIS folga. Se `duration` estiver errada para baixo, o
  // `ended` ainda e esperado; se para cima, a folga cobre.
  const teto = (audio.duration + 20) * 1000;
  const comecou = Date.now();
  const terminou = await esperarPor(() => ouviu.ended, teto, 500);
  relatorio.msAteOFim = Date.now() - comecou;

  // -------------------------------------------------------------------------
  // 4. O ESTADO NO INSTANTE DO FIM — antes de qualquer troca de faixa
  // -------------------------------------------------------------------------
  relatorio.fim = {
    eventoDisparou: ouviu.ended,
    quantasVezes: ouviu.quantosEnded,
    propriedadeEnded: audio.ended,
    currentTime: audio.currentTime,
    duracao: audio.duration,
    // A DIFERENCA entre o `currentTime` final e a duracao declarada. Um valor
    // grande significaria que o `ended` veio antes do fim do arquivo — e isso
    // seria um corte, nao um fim.
    diferenca: Math.abs(audio.duration - audio.currentTime),
    erroDeMidia: audio.error?.code ?? null,
    erroCapturado: ouviu.erro,
    rede: audio.networkState,
  };

  // -------------------------------------------------------------------------
  // 5. A PROVA DE COMPLETUDE — a mesma avaliacao que o app faz
  // -------------------------------------------------------------------------
  // O app tem `assessPlaybackCompletion`, que compara a posicao final com a
  // duracao esperada. Aqui se reproduz o NUMERO, nao a funcao (que nao e
  // exportada): a razao `posicao / duracao` no instante do `ended`.
  relatorio.razaoFinal = audio.duration > 0 ? audio.currentTime / audio.duration : null;

  // -------------------------------------------------------------------------
  // 6. O APP SOBREVIVE AO FIM?
  // -------------------------------------------------------------------------
  await esperar(1500);
  relatorio.depoisDoFim = {
    readyState: audio.readyState,
    paused: audio.paused,
    currentTime: audio.currentTime,
    // Se o app tentou avancar a fila e nao havia proxima, ele pode recarregar
    // a mesma faixa. Isto registra o que aconteceu.
    srcMudou: !audio.src.includes(videoId),
  };

  // -------------------------------------------------------------------------
  // 7. O CROSSFADE NAO MEXEU EM NADA
  // -------------------------------------------------------------------------
  const retrato = R.audio();
  relatorio.crossfade = {
    disponivel: retrato.disponivel,
    ganhoMestre: retrato.ganhoMestre,
    emFade: retrato.emFade,
  };

  audio.removeEventListener('ended', aoTerminar);
  audio.removeEventListener('error', aoErrar);
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
