// Código de NAVEGADOR da sonda que toca pelo CAMINHO DO USUÁRIO.
// Arquivo separado de propósito: código de browser dentro de template literal
// quebra na crase — e isso já custou duas rodadas neste projeto.
//
// ===========================================================================
// O QUE ESTA SONDA FAZ DE DIFERENTE DA ANTERIOR
// ===========================================================================
// A `medir-app-tocando` apontava o `audio.src` **direto**. Isso mede o elemento,
// mas **deixa `currentTrack` nulo** — e o `handleTrackEnded` sai na primeira
// guarda (`app.js:3004`), corretamente. Por isso ela **não conseguiu medir o
// avanço da fila**.
//
// **Esta clica no botão "Ouvir" do cartão** — o mesmo que o usuário clica
// (`createPlayButton`, `app.js:951-956`). A partir daí o app inteiro funciona:
// `playTrack`, `currentTrack`, `queueTracks`, o `ended`, a antecipação — e a
// guarda do crossfade que eu acabei de ligar.
//
// **Nenhuma API interna é exposta ao navegador por causa desta sonda.**

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function esperarPor(condicao, ms, passo = 120) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    try { if (condicao()) return true; } catch { /* ainda nao */ }
    await esperar(passo);
  }
  return false;
}

const relatorio = { url: location.href, passos: [], motivos: [] };

try {
  const audio = document.getElementById('audio-player');
  if (!audio) return { __erro: 'nao achei #audio-player' };
  const R = window.Roquetify;
  if (!R?.audio) return { __erro: 'sem window.Roquetify.audio' };

  // -------------------------------------------------------------------------
  // 1. O APP ABRIU E TEM CARTOES
  // -------------------------------------------------------------------------
  const achou = await esperarPor(() => document.querySelectorAll('.play-button').length > 0, 20000);
  relatorio.cartoes = document.querySelectorAll('.play-button').length;
  if (!achou) return { __erro: 'nenhum botao "Ouvir" apareceu em 20 s' };

  // -------------------------------------------------------------------------
  // 2. CLICA EM "OUVIR" — o caminho do usuario
  // -------------------------------------------------------------------------
  const botoes = [...document.querySelectorAll('.play-button')];
  relatorio.primeiroBotao = botoes[0]?.textContent?.trim() ?? null;
  botoes[0].click();

  // `pendingTrack` cobre a resolucao; o `currentTime` avancar prova que tocou.
  const tocou = await esperarPor(
    () => audio.readyState >= 2 && audio.currentTime > 0.3,
    45000,
  );
  relatorio.tocou = tocou;
  relatorio.duracao = Number.isFinite(audio.duration) ? audio.duration : null;
  relatorio.fonte = audio.src ? audio.src.replace(/^https?:\/\/[^/]+/, '').slice(0, 80) : null;

  if (!tocou) {
    // O motivo REAL, para o relatorio nao dizer so "nao tocou".
    relatorio.motivos.push(`readyState=${audio.readyState} currentTime=${audio.currentTime} duration=${audio.duration} erro=${audio.error?.code ?? 'nenhum'}`);
    return relatorio;
  }

  // -------------------------------------------------------------------------
  // 3. O AVANCO DA FILA — o que a sonda anterior NAO pode medir
  // -------------------------------------------------------------------------
  // Pula para perto do fim pelo caminho do usuario (a barra). O seek foi
  // validado pela sonda de seek: erro de 0,020 s.
  const barra = document.getElementById('player-progress');
  const alvo = audio.duration - 2;
  if (barra) {
    barra.value = String((alvo / audio.duration) * 100);
    barra.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    audio.currentTime = alvo;
  }
  await esperarPor(() => audio.currentTime >= audio.duration - 4, 8000);

  const posicaoAntesDoFim = audio.currentTime;
  const srcAntesDoFim = audio.src;

  // =========================================================================
  // O `ended` E UM EVENTO, NAO UM ESTADO — e a primeira versao errou isto
  // =========================================================================
  // MEDIDO: a sonda anterior fazia
  //
  //     const terminou = await esperarPor(() => audio.ended, 25000);
  //
  // e reprovava com `terminou: false` — **enquanto o proprio relatorio mostrava
  // `src mudou: true` e `posicao: 173.9 -> 23.1`**. Ou seja: a fila avancou, o
  // que PROVA que o `ended` disparou.
  //
  // **`audio.ended` e `false` de novo depois que a proxima faixa comeca.** Eu
  // medi um estado que o evento ja tinha apagado.
  //
  // A correcao: **ouvir o evento**, e nao consultar a propriedade.
  let disparou = false;
  const aoTerminar = () => { disparou = true; };
  audio.addEventListener('ended', aoTerminar, { once: true });

  const terminou = await esperarPor(() => disparou, 25000);
  // A troca de faixa envolve resolver a proxima (rede) e carregar. 25 s e
  // generoso: o pior caso medido de resolucao e 4,0 s.
  const trocou = await esperarPor(() => audio.src !== srcAntesDoFim, 30000);

  // =========================================================================
  // ESPERAR A NOVA FAIXA **TOCAR**, nao so o `src` mudar
  // =========================================================================
  // MEDIDO: a versao anterior esperava so o `src` mudar, e lia a posicao no
  // instante seguinte — **0.0 s**. O relatorio entao dizia
  //
  //     [XX] a proxima NAO esta tocando      (posicao 0.0)
  //     [ok] o app continua tocando depois da troca   (nao esta pausado)
  //
  // **As duas verificacoes se contradiziam**, e a contradicao era o sinal: a
  // faixa tinha acabado de comecar a carregar, e eu medi no instante zero.
  //
  // A correcao: esperar a POSICAO AVANCAR. Uma faixa que carregou e toca move
  // o `currentTime`; uma que falhou fica em 0 para sempre.
  const avancou = trocou && await esperarPor(
    () => audio.currentTime > 0.3 && !audio.paused,
    25000,
  );

  relatorio.fila = {
    terminouAAtual: terminou,
    posicaoNoFim: posicaoAntesDoFim,
    avancou,
    trocou,
    // A prova do avanco: a fonte mudou E a nova faixa esta tocando.
    srcMudou: audio.src !== srcAntesDoFim,
    posicaoDepois: audio.currentTime,
    novaDuracao: Number.isFinite(audio.duration) ? audio.duration : null,
    tocouDeNovo: audio.currentTime > 0.3 && !audio.paused,
  };
  audio.removeEventListener('ended', aoTerminar);

  // -------------------------------------------------------------------------
  // 4. O CROSSFADE CONTINUA INERTE — a prova de que nada mudou
  // -------------------------------------------------------------------------
  const retrato = R.audio();
  relatorio.crossfade = {
    disponivel: retrato.disponivel,
    ganhoMestre: retrato.ganhoMestre,
    emFade: retrato.emFade,
  };

  // -------------------------------------------------------------------------
  // 5. SE A RESOLUCAO ANTECIPADA APARECEU
  // -------------------------------------------------------------------------
  // Com o crossfade DESLIGADO, a antecipacao nova so faz o que ja fazia. Mas o
  // caminho dela e novo, e um erro ali apareceria no console (capturado pela
  // `.mjs`).
  relatorio.tempoDeTroca = {
    // Nao ha como medir o instante exato do `ended` daqui; o que se registra e
    // que a troca ACONTECEU, e o app segue tocando.
    ficouSemSom: audio.paused,
  };
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
