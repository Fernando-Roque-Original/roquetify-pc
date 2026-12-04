// Código de NAVEGADOR: o fade de 8 s termina antes da faixa acabar?
// Arquivo separado de propósito: código de browser dentro de template literal
// quebra na crase.
//
// ===========================================================================
// O QUE ESTE SCRIPT MEDE — e o que a amostra anterior NAO explicava
// ===========================================================================
// A `medir-crossfade-real` amostrou o fade de t=168.0 ate t=170.1, e ele parou
// em ~26% — com 5,5 s de faixa ainda por tocar.
//
// **Quatro hipoteses, e `medir-timer-do-headless` ja REPROVOU a primeira:**
//
//   A) o laco da sonda e lento      -> REPROVADA (156,4 ms para 150 pedidos)
//   B) o fade comeca tarde          -> mede-se AQUI
//   C) o `timeupdate` para no fim   -> mede-se AQUI
//   D) a sonda amostrou pouco       -> mede-se AQUI, contando os ticks
//
// **A medicao e por EVENTO, nao por polling:** o `timeupdate` e ouvido, e cada
// disparo registra o estado. Assim nenhuma amostra se perde por causa do laco.

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function esperarPor(condicao, ms, passo = 150) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    try { if (condicao()) return true; } catch { /* ainda nao */ }
    await esperar(passo);
  }
  return false;
}

const relatorio = { url: location.href };

try {
  const audio = document.getElementById('audio-player');
  const R = window.Roquetify;
  if (!audio || !R?.audio) return { __erro: 'sem audio ou sem o ponto de diagnostico' };

  // 1. LIGA O CROSSFADE
  const seletor = document.getElementById('crossfade-seconds');
  if (!seletor) return { __erro: 'sem o controle do crossfade' };
  seletor.value = '8';
  seletor.dispatchEvent(new Event('change', { bubbles: true }));
  await esperar(200);

  // 2. TOCA
  const achou = await esperarPor(() => document.querySelectorAll('.play-button').length > 0, 25000);
  if (!achou) return { __erro: 'sem botao Ouvi' };
  document.querySelector('.play-button').click();
  const tocou = await esperarPor(() => audio.readyState >= 2 && audio.currentTime > 0.5, 45000);
  if (!tocou) return { __erro: `nao tocou: readyState=${audio.readyState}` };
  relatorio.faixa = 'faixa do catalogo';
  relatorio.duracao = audio.duration;

  // =========================================================================
  // 3. OS REGISTROS POR EVENTO — nenhum tick se perde
  // =========================================================================
  let totalTimeupdates = 0;
  let timeupdatesNoFim = 0;
  const deltas = [];
  let ultimoT = null;

  const fade = {
    comecouEm: null, faltavaQuandoComecou: null, duracaoPedida: null,
    ultimoA: null, ultimoB: null, fracaoAlcancada: null, concluiu: false,
    faixaAcabouEm: null,
  };

  let endedDisparou = false;
  let srcNoComeco = audio.src;

  // =========================================================================
  // A TROCA DE FONTE — o que o crossfade faz no FIM do fade
  // =========================================================================
  // O desenho: o `audioB` toca a proxima durante o overlap; ao terminar o
  // fade, **o `audio` de sempre recebe o mesmo `src`**. Esta e a asserção que
  // faltava: **o `src` NOVO e o da proxima faixa?**
  //
  // Sem isso, o crossfade poderia "funcionar" e trocar para a faixa ERRADA.
  let srcDepoisDoFade = null;
  let srcMudouDuranteOFade = false;
  let srcMudouAntesDoEnded = false;
  const srcDoSecundario = () => document.getElementById('audio-player-b')?.src ?? null;
  let srcBSemFade = null;

  const aoTimeupdate = () => {
    totalTimeupdates += 1;
    const faltam = audio.duration - audio.currentTime;
    if (faltam <= 15) timeupdatesNoFim += 1;
    if (ultimoT !== null) deltas.push(audio.currentTime - ultimoT);
    ultimoT = audio.currentTime;

    const a = R.audio();
    if (a.emFade && fade.comecouEm === null) {
      fade.comecouEm = Math.round(audio.currentTime * 100) / 100;
      fade.faltavaQuandoComecou = Math.round(faltam * 100) / 100;
    }
    // Enquanto o fade esta vivo, registra a fonte do SEGUNDO elemento — e dela
    // que o principal deve receber a fonte no fim.
    if (a.emFade && !srcBSemFade) srcBSemFade = srcDoSecundario();
    // O `src` do PRINCIPAL mudou durante o fade?
    if (a.emFade && audio.src !== srcNoComeco) srcMudouDuranteOFade = true;
    if (!endedDisparou && a.fadeConcluido && audio.src !== srcNoComeco) srcMudouAntesDoEnded = true;
    if (a.fadeConcluido && srcDepoisDoFade === null) srcDepoisDoFade = audio.src;
    if (a.emFade || a.fadeConcluido) {
      fade.ultimoA = a.ganhoDeA;
      fade.ultimoB = a.ganhoDeB;
      fade.concluiu = a.fadeConcluido;
    }
  };
  const aoTerminar = () => {
    endedDisparou = true;
    fade.faixaAcabouEm = Math.round(audio.currentTime * 100) / 100;
  };

  audio.addEventListener('timeupdate', aoTimeupdate);
  audio.addEventListener('ended', aoTerminar);

  // 4. PULA PARA PERTO DO FIM — o caminho do usuario
  const barra = document.getElementById('player-progress');
  const alvo = audio.duration - 14;
  if (barra) {
    barra.value = String((alvo / audio.duration) * 100);
    barra.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    audio.currentTime = alvo;
  }
  await esperarPor(() => audio.currentTime >= audio.duration - 15, 10000);

  // 5. ESPERA O FIM — e o teto cobre o fade inteiro MAIS a faixa
  const limite = Date.now() + 40000;
  while (Date.now() < limite) {
    if (endedDisparou) break;
    await esperar(200);
  }
  await esperar(2000);

  relatorio.totalTimeupdates = totalTimeupdates;
  relatorio.timeupdatesNoFim = timeupdatesNoFim;
  // A mediana dos deltas, em ms — `currentTime` anda em segundos.
  if (deltas.length) {
    const ordem = [...deltas].sort((x, y) => x - y);
    relatorio.intervaloMedioMs = Math.round(ordem[Math.floor(ordem.length / 2)] * 1000);
  }
  relatorio.fade = fade;
  relatorio.ultimoCurrentTime = Math.round(audio.currentTime * 100) / 100;
  relatorio.endedDisparou = endedDisparou;
  relatorio.srcMudou = audio.src !== srcNoComeco;

  // ---------------------------------------------------------------------------
  // A TROCA DE FONTE — o `src` novo e o da PROXIMA faixa?
  // ---------------------------------------------------------------------------
  // O desenho diz: no fim do fade, **o `audio` de sempre recebe o `src` que o
  // `audioB` tocou**. Estas tres perguntas fecham isso:
  //
  //   1. o `src` do principal MUDOU?            (sem isso, nada trocou)
  //   2. mudou DURANTE o fade, ou so no `ended`? (o desenho troca no fim do fade)
  //   3. o `src` novo e o MESMO que o `audioB` tocava?
  //
  // A 3 e a que impede a faixa ERRADA — e ela usa a fonte do segundo elemento,
  // registrada enquanto o fade estava vivo.
  const srcFinal = audio.src;
  relatorio.troca = {
    srcMudouDuranteOFade,
    srcMudouAntesDoEnded,
    srcDoSecundarioDuranteOFade: srcBSemFade ? srcBSemFade.replace(/^https?:\/\/[^/]+/, '') : null,
    srcDoPrincipalDepois: srcDepoisDoFade ? srcDepoisDoFade.replace(/^https?:\/\/[^/]+/, '') : null,
    // **A prova:** o principal recebeu o que o secundario tocou?
    principalRecebeuOSecundario: Boolean(srcBSemFade) && srcDepoisDoFade === srcBSemFade,
    srcFinal: srcFinal ? srcFinal.replace(/^https?:\/\/[^/]+/, '') : null,
    // O segundo elemento foi limpo depois da troca?
    secundarioLimpo: !document.getElementById('audio-player-b')?.src,
  };

  // A fracao do fade que foi alcancada — `A` sai de 1 e vai a 0.
  if (fade.ultimoA !== null) {
    fade.fracaoAlcancada = Math.round((1 - fade.ultimoA) * 1000) / 10;
  }

  audio.removeEventListener('timeupdate', aoTimeupdate);
  audio.removeEventListener('ended', aoTerminar);

  // Desliga para nao deixar o app com crossfade ligado.
  seletor.value = '0';
  seletor.dispatchEvent(new Event('change', { bubbles: true }));
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
