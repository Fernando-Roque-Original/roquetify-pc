// Código de NAVEGADOR: tocar do AUDIUS pelo caminho do app — versao 2.
// Arquivo separado de propósito: código de browser dentro de template literal
// quebra na crase — cinco vezes hoje.
//
// ===========================================================================
// POR QUE A VERSAO 1 FALHOU — medido na captura
// ===========================================================================
// Ela reportou "12 resultados" e "achou: false".
//
// **E a captura mostrou a HOME, nao resultados:**
//
//     Buscar (destacado)
//     "Encontre o proximo som."          <- o hero da busca
//     carga: 4 cards em ESQUELETO        <- vazios, ainda carregando
//
// **Os 12 `article` que a sonda contou eram os ESQUELETOS de carregamento.**
// Ela achou o `<article>` e seguiu — sem esperar o CONTEUDO.
//
// > **Um seletor que casa com o esqueleto nao e um seletor de resultado.**
//
// ===========================================================================
// O QUE ESTA VERSAO FAZ DIFERENTE
// ===========================================================================
// **Espera por um RESULTADO DE VERDADE**, nao por um `<article>`:
//   - tem texto com mais de 3 caracteres
//   - tem um botao "Ouvir"
//
// E **diz o que a tela tinha** quando nao acha — em vez de reprovar em silencio.

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function esperarPor(condicao, ms, passo = 300) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    try { if (condicao()) return true; } catch { /* ainda nao */ }
    await esperar(passo);
  }
  return false;
}

/** Um RESULTADO de verdade: tem texto util E tem botao "Ouvir". */
const ehResultadoDeVerdade = (el) => {
  const texto = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  const temBotao = [...el.querySelectorAll('button')].some((b) => /ouvir/i.test(b.textContent ?? ''));
  return texto.length > 8 && temBotao;
};

const relatorio = { url: location.href };

try {
  // LIMPA o estado de sonda
  relatorio.chavesAntes = Object.keys(localStorage);
  try { localStorage.clear(); } catch { /* storage indisponivel */ }

  const campo = document.getElementById('search-input');
  if (!campo) return { __erro: 'nao achei #search-input' };

  // -------------------------------------------------------------------------
  // 1. BUSCA
  // -------------------------------------------------------------------------
  campo.focus();
  campo.value = 'lofi hip hop';
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  campo.dispatchEvent(new Event('change', { bubbles: true }));
  campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
  const form = campo.closest('form');
  if (form) form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

  // **A ESPERA E PELO CONTEUDO, NAO PELO ELEMENTO.**
  const temResultado = await esperarPor(
    () => [...document.querySelectorAll('article')].some(ehResultadoDeVerdade),
    40000,
  );
  relatorio.temResultadoDeVerdade = temResultado;

  const cards = [...document.querySelectorAll('article')];
  relatorio.totalDeArticle = cards.length;
  relatorio.comBotaoOuvir = cards.filter(ehResultadoDeVerdade).length;

  if (!temResultado) {
    // **Digo o que a tela tinha** — nao reprovo em silencio.
    relatorio.oQueATelaTinha = cards.slice(0, 4).map((el) => ({
      texto: (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60),
      botoes: [...el.querySelectorAll('button')].map((b) => (b.textContent ?? '').trim()),
    }));
    return relatorio;
  }

  // -------------------------------------------------------------------------
  // 2. ACHA UM DO AUDIUS — na secao "Musicas", onde ele aparece
  // -------------------------------------------------------------------------
  // MEDIDO na versao anterior: **os 12 primeiros cards sao faixas do Deezer**,
  // ordenadas por relevancia, e o Audius vem DEPOIS.
  //
  // **E a captura mostrou o caminho:** a busca tem um cabecalho que diz
  // *"158 resultados em Audius, Deezer, YouTube Music, Arti..."*, abas
  // (`Tudo` · `Musicas` · ...) e **um "Ver tudo" por secao**.
  //
  // **A fonte de cada card esta no `data-favorite-id`** — o formato e
  // `<fonte>:<remoteId>`. Nao ha `data-source`.
  const resultados = [...document.querySelectorAll('article')].filter(ehResultadoDeVerdade);

  /** A fonte de um card, lida do id do botao de favorito. */
  const fonteDoCard = (el) => {
    const fav = el.querySelector('[data-favorite-id]')?.getAttribute('data-favorite-id');
    return fav ? String(fav).split(':')[0] : null;
  };

  relatorio.fontesNaTela = {};
  for (const el of resultados) {
    const f = fonteDoCard(el) ?? '(sem id)';
    relatorio.fontesNaTela[f] = (relatorio.fontesNaTela[f] ?? 0) + 1;
  }

  let doAudius = resultados.find((el) => fonteDoCard(el) === 'audius') ?? null;
  relatorio.achouNosCards = Boolean(doAudius);

  // **Se nao esta na amostra, clico em "Ver tudo" da secao de Musicas.**
  // Esperar que ele apareca sozinho seria esperar por sorte: a tela mostra uma
  // amostra, e o "Ver tudo" existe justamente para o resto.
  if (!doAudius) {
    const verTudo = [...document.querySelectorAll('button, a')]
      .filter((b) => /ver tudo/i.test(b.textContent ?? ''));
    relatorio.botoesVerTudo = verTudo.map((b) => (b.textContent ?? '').trim());

    // O "Ver tudo" da secao de MUSICAS — a que tem faixas.
    const oDeMusicas = verTudo[0] ?? null;
    if (oDeMusicas) {
      oDeMusicas.click();
      // Espera a lista nova — e o Audius dentro dela.
      await esperarPor(
        () => [...document.querySelectorAll('article')].some((el) => fonteDoCard(el) === 'audius'),
        25000,
      );
      const ampliados = [...document.querySelectorAll('article')].filter(ehResultadoDeVerdade);
      relatorio.cardsDepoisDoVerTudo = ampliados.length;
      doAudius = ampliados.find((el) => fonteDoCard(el) === 'audius') ?? null;
      relatorio.achouDepoisDoVerTudo = Boolean(doAudius);
    }
  }

  // **E digo o que a tela tinha** — os textos e as fontes, para eu poder julgar.
  relatorio.textosNaTela = resultados.slice(0, 8).map((el) => {
    const n = el.querySelector('strong')?.textContent ?? '';
    const a = el.querySelector('span')?.textContent ?? '';
    return `[${fonteDoCard(el) ?? '?'}] ${n} — ${a}`.slice(0, 70);
  });

  if (!doAudius) {
    // **A PROVA CRUA:** o HTML de um card, para eu ver onde a fonte mora.
    relatorio.htmlDeUmCard = (resultados[0]?.outerHTML ?? '').slice(0, 700);
    return relatorio;
  }

  relatorio.faixaDoAudius = (doAudius.querySelector('strong')?.textContent ?? '') + ' — ' + (doAudius.querySelector('span')?.textContent ?? '');

  // -------------------------------------------------------------------------
  // 3. CLICA EM "OUVIR"
  // -------------------------------------------------------------------------
  const botao = [...doAudius.querySelectorAll('button')].find((b) => /ouvir/i.test(b.textContent ?? ''));
  if (!botao) return { __erro: 'o card do Audius nao tem botao "Ouvir"' };
  relatorio.botao = (botao.textContent ?? '').trim();

  const audio = document.getElementById('audio-player');
  botao.click();

  const carregou = await esperarPor(() => audio.readyState >= 2 && audio.duration > 0, 60000);
  relatorio.tocou = { carregou, duracao: Math.round((audio.duration || 0) * 10) / 10 };

  if (carregou) {
    // **A PROVA: o currentTime ANDA.**
    const a = audio.currentTime;
    await esperar(2500);
    const b = audio.currentTime;
    relatorio.tocou.oAudioANDOU = b > a + 0.05;
    relatorio.tocou.currentTime = Math.round(b * 10) / 10;
    relatorio.tocou.erroDeMidia = audio.error?.code ?? null;
    relatorio.srcFinal = audio.src.replace(/^https?:\/\/[^/]+/, '');
    // **E o nome que o player mostra** — a prova de que e a faixa certa.
    relatorio.nomeNoPlayer = document.getElementById('player-title')?.textContent ?? null;
  }
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
