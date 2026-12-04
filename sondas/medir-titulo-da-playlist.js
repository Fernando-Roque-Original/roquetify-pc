// Código de NAVEGADOR: por que o titulo da playlist quebra em 3 linhas?
// Arquivo separado de propósito: código de browser dentro de template literal
// quebra na crase.
//
// ===========================================================================
// O QUE A CAPTURA MOSTROU
// ===========================================================================
// O operador mandou uma captura, e eu tirei outra. Nas duas, o titulo da
// playlist aparece assim:
//
//     Playli
//     st de
//     teste
//
// **Quebrado DENTRO das palavras.** O CSS tem `overflow-wrap: anywhere`
// (`styles.css:453`), que permite isso — mas ele so age quando **nao cabe**.
//
// ===========================================================================
// O QUE ESTA SONDA MEDE — as larguras REAIS, nao a conta que eu fiz de cabeca
// ===========================================================================
// A conta de papel dizia: `1384 - 232 - 26 - 64 = 1062 px` de coluna, e o h1
// com `7vw = 96,9 px`. **Caberia.** Mas a captura mostra 3 linhas.
//
// **Quando a conta e a imagem discordam, mede-se — nao se escolhe uma.**
//
// Esta sonda le `getBoundingClientRect()` e `getComputedStyle()` de cada peca
// da cadeia: a janela, o `main`, o `.collection-hero`, o `.collection-art`, o
// `.collection-hero-copy` e o `h1`.

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function esperarPor(condicao, ms, passo = 150) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    try { if (condicao()) return true; } catch { /* ainda nao */ }
    await esperar(passo);
  }
  return false;
}

const caixa = (el) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return {
    largura: Math.round(r.width),
    altura: Math.round(r.height),
    esquerda: Math.round(r.left),
    fontSize: cs.fontSize,
    overflowWrap: cs.overflowWrap,
    display: cs.display,
    gridColunas: cs.gridTemplateColumns,
    minWidth: cs.minWidth,
  };
};

const relatorio = { url: location.href, janela: { largura: window.innerWidth, altura: window.innerHeight } };

try {
  // =========================================================================
  // O ELEMENTO CERTO E `#playlist-title` — e eu procurei o errado por 15 s
  // =========================================================================
  // MEDIDO em 20/10/2026: a primeira versao desta sonda esperava pelo
  // `#collection-title`, que e da tela de COLECAO (`app.js:2036`). A tela de
  // **playlist** usa `#playlist-title` (`index.html:183`).
  //
  // **A sonda esperou por um elemento que nunca existiria ali — e eu quase
  // registrei "a rota nao abre".**
  //
  // Os dois estao dentro de `.collection-hero-copy`, entao **o CSS do titulo
  // gigante se aplica aos dois**:
  //
  //     styles.css:453  .collection-hero-copy h1 {
  //                       font-size: clamp(3rem, 7vw, 6.8rem);
  //                       overflow-wrap: anywhere;   <- quebra DENTRO da palavra
  //                     }
  const titulo = document.getElementById('playlist-title');
  if (!titulo) {
    return { __erro: 'nao estou na tela de playlist — a casca precisa navegar antes' };
  }

  // -------------------------------------------------------------------------
  // AS MEDIDAS — a cadeia inteira, do body ao h1
  // -------------------------------------------------------------------------
  relatorio.cadeia = {
    body: caixa(document.body),
    main: caixa(document.querySelector('main, .app-main, #app, .content')),
    hero: caixa(document.querySelector('#playlist-view .collection-hero')),
    arte: caixa(document.querySelector('#playlist-art')),
    copia: caixa(document.querySelector('#playlist-view .collection-hero-copy')),
    titulo: caixa(titulo),
  };

  // -------------------------------------------------------------------------
  // QUANTAS LINHAS O TITULO OCUPA?
  // -------------------------------------------------------------------------
  // `altura / line-height` e o numero de linhas. Com `line-height: .95` e
  // `font-size` de 96 px, cada linha tem ~91 px.
  {
    const cs = getComputedStyle(titulo);
    const lh = parseFloat(cs.lineHeight);
    const r = titulo.getBoundingClientRect();
    relatorio.titulo = {
      texto: titulo.textContent,
      fontSize: cs.fontSize,
      lineHeight: cs.lineHeight,
      altura: Math.round(r.height),
      // As linhas: altura / line-height, arredondado.
      linhas: lh > 0 ? Math.round(r.height / lh) : null,
      overflowWrap: cs.overflowWrap,
      wordBreak: cs.wordBreak,
    };
  }

  // -------------------------------------------------------------------------
  // A PROVA DIRETA: o titulo CABE numa linha na largura disponivel?
  // -------------------------------------------------------------------------
  // Mede-se a largura NATURAL do texto (sem quebra) e compara com a coluna.
  {
    const cs = getComputedStyle(titulo);
    const sonda = document.createElement('span');
    sonda.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;`
      + `font:${cs.font};letter-spacing:${cs.letterSpacing}`;
    sonda.textContent = titulo.textContent;
    document.body.append(sonda);
    const larguraNatural = Math.round(sonda.getBoundingClientRect().width);
    sonda.remove();

    const copia = document.querySelector('#playlist-view .collection-hero-copy');
    const larguraColuna = copia ? Math.round(copia.getBoundingClientRect().width) : null;
    relatorio.ajuste = {
      larguraNaturalDoTexto: larguraNatural,
      larguraDaColuna: larguraColuna,
      cabeNumaLinha: larguraColuna !== null ? larguraNatural <= larguraColuna : null,
      sobra: larguraColuna !== null ? larguraColuna - larguraNatural : null,
    };
  }
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
