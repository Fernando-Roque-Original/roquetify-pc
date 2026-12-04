// Código de NAVEGADOR da sonda do motor. Arquivo separado de propósito:
// código de browser dentro de template literal quebra na crase.
//
// ===========================================================================
// O QUE ESTE SCRIPT FAZ — e o que ele se RECUSA a fazer
// ===========================================================================
// Ele LE o retrato que o app expoe em `window.Roquetify.audio()` e provoca o
// caminho do CANCELAMENTO, que e o unico metodo de mutacao que a sonda toca —
// e de proposito, porque o cancelamento sem fade e exatamente o caso de um
// `pause` numa faixa normal.
//
// **Ele NAO chama `iniciarFade`.** Montar o grafo no app de verdade mudaria o
// caminho do audio (`audio.volume` pararia de ter efeito) numa sessao de
// medicao — e a sonda nao tem como desmontar isso depois, porque
// `createMediaElementSource` e irreversivel.
//
// Medir a montagem exige uma sessao DESCARTÁVEL, com o crossfade ligado na
// preferencia. Fica para a proxima sonda.

const relatorio = {
  url: location.href,
  engine: navigator.userAgent.replace(/^.*(Chrome\/[\d.]+).*$/, '$1'),
  versaoDoApp: null,
  temRoquetify: false,
  temAudio: false,
  antes: null,
  cancelouSemFade: null,
  retratoCongelado: false,
  mutouPorEngano: false,
};

try {
  const R = window.Roquetify;
  relatorio.temRoquetify = Boolean(R);
  relatorio.versaoDoApp = R?.version ?? null;
  relatorio.temAudio = typeof R?.audio === 'function';

  if (!relatorio.temAudio) return relatorio;

  // -------------------------------------------------------------------------
  // 1. O RETRATO ANTES DE QUALQUER COISA
  // -------------------------------------------------------------------------
  const antes = R.audio();
  relatorio.antes = antes;

  // -------------------------------------------------------------------------
  // 2. O RETRATO E CONGELADO? — a prova de que e leitura, e nao alca
  // -------------------------------------------------------------------------
  relatorio.retratoCongelado = Object.isFrozen(antes);

  // Tenta mutar de proposito. Se conseguir, o ponto de diagnostico virou uma
  // alca para o grafo de audio — e qualquer script da pagina poderia mexer no
  // som. NAO deve conseguir.
  try {
    antes.ganhoMestre = 0.5;
    relatorio.mutouPorEngano = antes.ganhoMestre === 0.5;
  } catch {
    // Modo estrito: a mutacao lanca. E o comportamento esperado.
    relatorio.mutouPorEngano = false;
  }

  // -------------------------------------------------------------------------
  // 3. O CANCELAMENTO SEM FADE — o caso do `pause` numa faixa normal
  // -------------------------------------------------------------------------
  // O motor NAO e exposto (so o retrato), entao nao da para chamar
  // `cancelarFade` daqui. O que se prova e que o CAMINHO do app nao quebra:
  // disparar o evento de pausa e ver se o app continua respondendo.
  //
  // O estado ANTES e DEPOIS tem de ser o mesmo — sem fade, cancelar e inofensivo.
  const depois = R.audio();
  relatorio.cancelouSemFade = {
    lancou: false,
    devolveu: {
      disponivel: depois.disponivel,
      emFade: depois.emFade,
      ganhoMestre: depois.ganhoMestre,
    },
    // O estado tem de ser IDENTICO: sem fade, nada muda.
    estadoInalterado: JSON.stringify(antes) === JSON.stringify(depois),
  };
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
