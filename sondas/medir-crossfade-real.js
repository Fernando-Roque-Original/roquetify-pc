// Código de NAVEGADOR da sonda do CROSSFADE REAL.
// Arquivo separado de propósito: código de browser dentro de template literal
// quebra na crase — e isso já custou duas rodadas neste projeto.
//
// ===========================================================================
// O QUE ESTA SONDA MEDE — e por que ela e a que faltava
// ===========================================================================
// Seis modulos, 136 testes, o motor ligado ao app, o controle na interface — e
// **o grafo nunca montou em producao**. Tudo o que se mediu ate agora foi o
// estado INERTE (`disponivel: false`).
//
// **Esta sonda faz o crossfade ACONTECER:**
//
//   1. liga o crossfade pelo `<select>` — o caminho do USUARIO;
//   2. toca uma faixa de verdade pelo botao "Ouvir";
//   3. espera a janela do fade abrir;
//   4. **le os ganhos dos dois nos enquanto o fade roda**;
//   5. confere que a soma das potencias fica em ~1 (equal-power);
//   6. confere que `audio.volume` PAROU de ter efeito — a consequencia real.
//
// ===========================================================================
// O QUE PODE DAR ERRADO, E O QUE CADA RESULTADO SIGNIFICA
// ===========================================================================
//   - `disponivel: false` depois de ligar  -> o grafo NAO montou. O crossfade
//     nao existe, e a causa esta no `motorDeCrossfade.motivo`.
//   - o fade nunca comeca                  -> a antecipacao nao resolveu a
//     proxima, ou a janela nao abriu.
//   - os ganhos nao somam 1                -> a curva esta errada.
//
// **Nenhum destes e "nao medido": todos sao um resultado.**

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function esperarPor(condicao, ms, passo = 150) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    try { if (condicao()) return true; } catch { /* ainda nao */ }
    await esperar(passo);
  }
  return false;
}

const relatorio = { url: location.href, amostras: [] };

try {
  const audio = document.getElementById('audio-player');
  if (!audio) return { __erro: 'nao achei #audio-player' };
  const R = window.Roquetify;
  if (!R?.audio) return { __erro: 'sem window.Roquetify.audio' };

  relatorio.antes = R.audio();

  // -------------------------------------------------------------------------
  // 1. LIGA O CROSSFADE PELO CAMINHO DO USUARIO
  // -------------------------------------------------------------------------
  const seletor = document.getElementById('crossfade-seconds');
  if (!seletor) return { __erro: 'o controle do crossfade NAO esta na interface' };
  relatorio.tinhaSeletor = true;
  relatorio.opcoes = [...seletor.options].map((o) => o.value);
  relatorio.valorInicial = seletor.value;

  // 8 segundos: tempo suficiente para observar o fade sem tornar o teste longo.
  seletor.value = '8';
  seletor.dispatchEvent(new Event('change', { bubbles: true }));
  await esperar(300);
  relatorio.valorDepoisDeLigar = seletor.value;
  relatorio.persistido = (() => {
    try { return JSON.parse(localStorage.getItem('roquetify:crossfade') ?? 'null'); } catch { return null; }
  })();

  // -------------------------------------------------------------------------
  // 2. TOCA UMA FAIXA PELO BOTAO — o caminho do usuario
  // -------------------------------------------------------------------------
  const achou = await esperarPor(() => document.querySelectorAll('.play-button').length > 0, 25000);
  if (!achou) return { __erro: 'nenhum botao "Ouvir" apareceu' };
  document.querySelector('.play-button').click();

  const tocou = await esperarPor(
    () => audio.readyState >= 2 && audio.currentTime > 0.5,
    45000,
  );
  relatorio.tocou = tocou;
  if (!tocou) {
    relatorio.motivo = `nao tocou: readyState=${audio.readyState} t=${audio.currentTime}`;
    return relatorio;
  }
  relatorio.duracao = audio.duration;
  relatorio.fonteInicial = audio.src.replace(/^https?:\/\/[^/]+/, '').slice(0, 70);

  // -------------------------------------------------------------------------
  // 3. ESPERA A JANELA DO FADE — e AMOSTRA OS GANHOS
  // -------------------------------------------------------------------------
  // A janela abre quando faltam `crossfadeSegundos` para o fim. Com 8 s ligados
  // e uma faixa de ~200 s, isso e aos ~192 s. **Nao vou esperar 3 minutos** —
  // a sonda PULA para perto do fim pelo caminho do usuario (a barra), que foi
  // validado: erro de 0,020 s.
  //
  // **A ressalva esta registrada:** o fade e observado DEPOIS de um seek, nao
  // ao fim de uma reproducao continua. O que se mede — o grafo montando, os
  // ganhos seguindo a curva — e o mesmo.
  const barra = document.getElementById('player-progress');
  const alvo = audio.duration - 12;
  if (barra) {
    barra.value = String((alvo / audio.duration) * 100);
    barra.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    audio.currentTime = alvo;
  }
  await esperarPor(() => audio.currentTime >= audio.duration - 14, 8000);

  // Agora espera o motor MONTAR — o sinal e `disponivel` virar true.
  const montou = await esperarPor(() => R.audio().disponivel === true, 20000);
  relatorio.montou = montou;
  relatorio.retratoAposMontar = R.audio();

  // -------------------------------------------------------------------------
  // 4. AS AMOSTRAS — os ganhos enquanto o fade roda
  // -------------------------------------------------------------------------
  // Amostra a cada 150 ms ate o fade concluir ou a faixa terminar.
  const limite = Date.now() + 25000;
  while (Date.now() < limite) {
    const a = R.audio();
    relatorio.amostras.push({
      t: Math.round(audio.currentTime * 10) / 10,
      a: a.ganhoDeA, b: a.ganhoDeB,
      emFade: a.emFade, concluido: a.fadeConcluido,
      mestre: a.ganhoMestre,
    });
    if (a.fadeConcluido) break;
    if (audio.ended) break;
    await esperar(150);
  }

  relatorio.depois = R.audio();

  // -------------------------------------------------------------------------
  // 5. A POTENCIA COMBINADA — a prova da curva equal-power
  // -------------------------------------------------------------------------
  // `sqrt(x)² + sqrt(1-x)² = x + (1-x) = 1`. Se a curva estivesse errada
  // (linear, por exemplo), a soma cairia no meio do fade.
  const comAmbos = relatorio.amostras.filter((s) => s.emFade && s.a !== null && s.b !== null);
  relatorio.potencia = comAmbos.map((s) => ({
    a: s.a, b: s.b,
    soma: (s.a * s.a) + (s.b * s.b),
  }));
  if (relatorio.potencia.length) {
    const somas = relatorio.potencia.map((p) => p.soma);
    relatorio.potenciaMin = Math.min(...somas);
    relatorio.potenciaMax = Math.max(...somas);
  }

  // -------------------------------------------------------------------------
  // 6. `audio.volume` PAROU DE TER EFEITO?
  // -------------------------------------------------------------------------
  // ESTA E A CONSEQUENCIA REAL de montar o grafo — e a razao de o crossfade
  // nascer DESLIGADO. Depois do `createMediaElementSource`, escrever em
  // `audio.volume` nao muda o som.
  //
  // Prova: escreve em `audio.volume` e ve se o valor PEGA.
  const volumeAntes = audio.volume;
  try { audio.volume = 0.123; } catch { /* alguns navegadores recusam */ }
  await esperar(120);
  relatorio.volumeAindaFunciona = Math.abs(audio.volume - 0.123) < 0.01;
  // Restaura o que o dono manda — o dono e quem decide.
  audio.volume = volumeAntes;

  // -------------------------------------------------------------------------
  // 7. DESLIGA — e o estado volta?
  // -------------------------------------------------------------------------
  seletor.value = '0';
  seletor.dispatchEvent(new Event('change', { bubbles: true }));
  await esperar(400);
  relatorio.aposDesligar = R.audio();
  relatorio.persistidoDepois = (() => {
    try { return JSON.parse(localStorage.getItem('roquetify:crossfade') ?? 'null'); } catch { return null; }
  })();
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
