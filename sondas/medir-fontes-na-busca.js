// Codigo de NAVEGADOR: por que a busca mostra 12 resultados e todos de UM provedor?
// Arquivo separado de proposito: codigo de browser dentro de template literal
// quebra na crase.
//
// ===========================================================================
// O ACHADO, medido
// ===========================================================================
//   SERVIDOR: 103 itens
//     youtube-music 20 · itunes 20 · audius 19 · deezer 19
//     musicbrainz 10 · soundcloud 10 · internet-archive 5
//
//   TELA: 12 cards, todos [deezer]
//
// **O `data-favorite-id` do primeiro card era `deezer:4337389322`** — o id
// carrega a fonte. **Os 12 na tela sao do Deezer, e o Audius (19 itens) nao
// aparece.**
//
// ===========================================================================
// AS DUAS HIPOTESES, e elas levam a correcoes OPOSTAS
// ===========================================================================
//   A) **A INTERFACE corta em 12** — o `limit` da tela e menor que o do servidor,
//      e so os primeiros aparecem. Nao e defeito; e pagina.
//   B) **A INTERFACE filtra por fonte** — mostra so um provedor, e o Audius
//      nunca aparece na busca. Isso e defeito.
//
// **Este script mede o DOM, nao o codigo:** le o `data-favorite-id` de TODOS os
// cards e conta as fontes. Se houver mais de uma, nao ha filtro.
//
// **Sem isso eu nao sei se o defeito e da tela ou do servidor.**

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function esperarPor(condicao, ms, passo = 300) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    try { if (condicao()) return true; } catch { /* ainda nao */ }
    await esperar(passo);
  }
  return false;
}

const relatorio = {};

try {
  const campo = document.getElementById('search-input');
  if (!campo) return { __erro: 'sem #search-input' };

  // -------------------------------------------------------------------------
  // 1. Busca
  // -------------------------------------------------------------------------
  campo.focus();
  campo.value = 'lofi hip hop';
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
  const form = campo.closest('form');
  if (form) form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

  // **Espera o CONTEUDO** — nao o `<article>` (a licao da versao 1: os 12
  // "resultados" eram esqueletos).
  await esperarPor(
    () => [...document.querySelectorAll('article')].some((el) => (el.textContent ?? '').trim().length > 8),
    40000,
  );
  await esperar(1500);

  // -------------------------------------------------------------------------
  // 2. LE O `data-favorite-id` DE TODOS — que carrega a FONTE
  // -------------------------------------------------------------------------
  const cards = [...document.querySelectorAll('article')];
  relatorio.cards = cards.length;

  const leitura = cards.map((el, i) => {
    const fav = el.querySelector('[data-favorite-id]')?.getAttribute('data-favorite-id') ?? null;
    // O id e `<fonte>:<remoteId>` — o prefixo E a fonte.
    const fonte = fav ? String(fav).split(':')[0] : '(sem id)';
    return {
      posicao: i + 1,
      fonte,
      id: fav,
      nome: el.querySelector('strong')?.textContent ?? '',
      artista: el.querySelector('span')?.textContent ?? '',
    };
  });

  relatorio.leitura = leitura;
  // **A CONTAGEM POR FONTE** — e o que separa a hipotese A da B.
  const contagem = {};
  for (const l of leitura) contagem[l.fonte] = (contagem[l.fonte] ?? 0) + 1;
  relatorio.fontesNaTela = contagem;
  relatorio.quantasFontesDiferentes = Object.keys(contagem).length;

  // -------------------------------------------------------------------------
  // 3. TODAS AS LINHAS SAO DO MESMO PROVEDOR?
  // -------------------------------------------------------------------------
  relatorio.umProvedorSo = relatorio.quantasFontesDiferentes <= 1;

  // **E o Audius esta NA TELA?**
  relatorio.temAudius = Object.hasOwn(contagem, 'audius');
  relatorio.temArchive = Object.hasOwn(contagem, 'internet-archive');

  // -------------------------------------------------------------------------
  // 4. EXISTE PAGINACAO?  (a outra metade da hipotese A)
  // -------------------------------------------------------------------------
  // Se a tela corta em 12, deve haver um jeito de ver o resto.
  relatorio.paginacao = {
    botoes: [...document.querySelectorAll('button')]
      .map((b) => (b.textContent ?? '').trim())
      .filter((t) => /mais|carregar|ver tudo|próxim|proxim|next|more/i.test(t)),
    // O que a tela DIZ sobre a contagem — o texto do cabecalho da busca.
    cabecalho: document.querySelector('.search-heading')?.textContent?.replace(/\s+/g, ' ').slice(0, 160) ?? null,
  };
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
