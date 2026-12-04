// Código de NAVEGADOR da sonda de seek. Arquivo separado de propósito:
// código de browser dentro de template literal quebra na crase.
//
// ===========================================================================
// COMO ESTA SONDA USA O APP SEM DEPENDER DO CATÁLOGO
// ===========================================================================
// Esperar o app resolver uma faixa pelo catálogo levaria segundos e dependeria
// de rede. **O que se mede aqui não é a resolução — é o seek.**
//
// Então a sonda usa o **próprio servidor do app** como fonte de áudio, por uma
// rota que devolve uma faixa COMPLETA: `/api/music-resolve` responde com
// `streamUrl: "ytmusic:<id>"`, e o app tem a rota `/api/ytmusic-audio` que
// serve os bytes. A sonda chama essa rota direto e aponta o `<audio>` **do
// app** para ela.
//
// **O elemento é o do app** (`#audio-player`), e o seek é feito pelo **caminho
// do usuário**: escrever em `playerProgress.value` e disparar o evento que o
// app escuta. Assim a medição atravessa `seekActive` e `clampSeekTarget` — e
// não um `audio.currentTime = x` que pularia a lógica.

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/** Espera uma condição, com teto. Devolve `true` se ela veio. */
async function esperarPor(condicao, ms, passo = 100) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    try { if (condicao()) return true; } catch { /* ainda nao */ }
    await esperar(passo);
  }
  return false;
}

const audio = document.getElementById('audio-player');
const barra = document.getElementById('player-progress');
if (!audio) return { __erro: 'nao achei #audio-player' };

const relatorio = { tocou: false, motivo: null, buscas: [] };

try {
  // -------------------------------------------------------------------------
  // 1. UMA FAIXA COMPLETA, pelo proprio servidor do app
  // -------------------------------------------------------------------------
  // `Stairway to Heaven` e a faixa mais longa do corpus (483 s, 8,4 MB) — e a
  // mesma que a sonda de `Range` mediu. Uma faixa longa torna o seek visivel:
  // o meio dela esta a 4 MB do inicio.
  const resolucao = await fetch(
    '/api/music-resolve?title=Stairway%20to%20Heaven&artist=Led%20Zeppelin&durationSeconds=482'
  ).then((r) => r.json()).catch(() => null);

  const item = resolucao?.item;
  if (!item) return { __erro: 'o resolver nao devolveu item' };
  relatorio.faixa = `${item.name} — ${item.creator}`;

  // O streamUrl do youtube-music e `ytmusic:<id>`. A rota que serve os BYTES e
  // `/api/ytmusic-stream`.
  //
  // ===========================================================================
  // CORRECAO DE UM ERRO MEU — e vale registrar porque e o mesmo padrao do dia
  // ===========================================================================
  // A primeira versao desta sonda usava `/api/ytmusic-audio`, porque o
  // comentario em `server.mjs:2343` diz *"o front chama /api/ytmusic-audio"*.
  //
  // **MEDIDO:** `/api/ytmusic-audio` devolve
  //     HTTP 200  application/json  1323 bytes
  // ou seja, um JSON com a URL do `googlevideo` — ela **resolve**, nao serve.
  // A sonda apontou o `<audio>` para JSON, o elemento nao conseguiu decodificar,
  // e o `readyState` ficou em `0`.
  //
  // A que serve bytes e `/api/ytmusic-stream`:
  //     HTTP 206  audio/webm  1024 bytes (com Range)
  //
  // **Li um comentario e conclui sobre o comportamento.** E o mesmo padrao que
  // me pegou onze vezes nesta sessao: medir uma coisa e concluir sobre outra.
  const videoId = String(item.streamUrl ?? '').replace(/^ytmusic:/, '');
  if (!videoId) return { __erro: `streamUrl inesperado: ${item.streamUrl}` };
  relatorio.videoId = videoId;

  // -------------------------------------------------------------------------
  // 2. APONTA O ELEMENTO DO APP PARA ELA E TOCA
  // -------------------------------------------------------------------------
  audio.src = `/api/ytmusic-stream?videoId=${encodeURIComponent(videoId)}`;
  audio.load();
  await audio.play().catch(() => {});

  const carregou = await esperarPor(() => audio.readyState >= 1 && Number.isFinite(audio.duration) && audio.duration > 0, 30000);
  if (!carregou) {
    relatorio.motivo = `nao carregou: readyState=${audio.readyState} duration=${audio.duration}`;
    relatorio.readyState = audio.readyState;
    return relatorio;
  }
  relatorio.tocou = true;
  relatorio.duracao = audio.duration;
  relatorio.readyState = audio.readyState;
  relatorio.pausado = audio.paused;
  relatorio.seekableFim = audio.seekable?.length ? audio.seekable.end(0) : 0;

  // -------------------------------------------------------------------------
  // 3. O currentTime ANDA?
  // -------------------------------------------------------------------------
  const t0 = audio.currentTime;
  const marco = Date.now();
  await esperar(1200);
  relatorio.andou = { de: t0, para: audio.currentTime, ms: Date.now() - marco };

  // -------------------------------------------------------------------------
  // 4. AS BUSCAS — pelo CAMINHO DO USUARIO
  // -------------------------------------------------------------------------
  // A ordem importa, e cada passo testa algo:
  //   - o MEIO: o caso comum;
  //   - para TRAS: prova que nao e so "avancar o buffer";
  //   - perto do FIM: prova que o ultimo byte e alcancavel (o EOF);
  //   - um ponto pequeno: prova que o seek fino funciona.
  const alvos = [
    audio.duration * 0.5,
    audio.duration * 0.15,
    audio.duration - 8,
    audio.duration * 0.72,
  ];

  for (const alvo of alvos) {
    const de = audio.currentTime;
    const pedido = Math.round(alvo * 10) / 10;

    // O CAMINHO DO USUARIO: escrever na barra e avisar o app. Um
    // `audio.currentTime = x` direto pularia `seekActive` e `clampSeekTarget`,
    // e mediria uma capacidade que o usuario NAO tem.
    if (barra) {
      barra.value = String((pedido / audio.duration) * 100);
      barra.dispatchEvent(new Event('input', { bubbles: true }));
      barra.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      audio.currentTime = pedido;
    }

    // O seek envolve buscar o trecho no servidor. 8 s e generoso para uma
    // faixa de 8 MB — e se nao chegar, o `erro` denuncia.
    const chegou = await esperarPor(() => Math.abs(audio.currentTime - pedido) < 2.5, 8000);
    const ficou = audio.currentTime;

    relatorio.buscas.push({
      pedido,
      de: Math.round(de * 10) / 10,
      chegou: Math.round(ficou * 10) / 10,
      erro: Math.abs(ficou - pedido),
      // 2,5 s de tolerancia: o navegador busca no keyframe mais proximo do
      // formato, e o Opus tem granularidade de bloco. Acima disso nao e seek,
      // e reinicio.
      ok: chegou && Math.abs(ficou - pedido) < 2.5,
    });

    // Deixa estabilizar antes do proximo alvo, para as medicoes nao se
    // sobreporem.
    await esperar(400);
  }

  // -------------------------------------------------------------------------
  // 5. O ESTADO DO APP CONTINUA COERENTE?
  // -------------------------------------------------------------------------
  // Depois de quatro seeks, o app tem de continuar sabendo onde esta. Se o
  // `currentTime` andou para tras sozinho, ou o player travou, aparece aqui.
  relatorio.estadoFinal = {
    currentTime: audio.currentTime,
    paused: audio.paused,
    rede: audio.networkState,
    erroDeMidia: audio.error?.code ?? null,
  };
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
