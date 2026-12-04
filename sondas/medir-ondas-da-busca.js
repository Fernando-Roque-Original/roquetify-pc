// Codigo de NAVEGADOR: a busca CHEGA EM ONDAS? (mede a linha do tempo)
// Arquivo separado de proposito: codigo de browser dentro de template literal
// quebra na crase.
//
// ===========================================================================
// DUAS MEDICOES QUE SE CONTRADIZEM
// ===========================================================================
//   medir-fontes-na-busca : 32 cards · 4 fontes · "Ver tudo (45)" PRESENTE
//   medir-audius-pelo-app : 12 cards · TODOS deezer · "Ver tudo" AUSENTE
//
// **A mesma busca, na mesma versao do app.** A diferenca entre as duas:
//
//   a `medir-fontes-na-busca`  espera 1500 ms A MAIS depois do conteudo
//   a `medir-audius-pelo-app`  clica assim que ve o primeiro card
//
// > **Quando duas verificacoes do mesmo instrumento se contradizem, e sinal —
// > nao ruido.**
//
// ===========================================================================
// A HIPOTESE
// ===========================================================================
// **A busca chega em ONDAS.** O servidor responde os provedores em paralelo, e
// cada um chega quando fica pronto:
//
//     ~0,3 s  ->  deezer (o mais rapido)
//     ~0,8 s  ->  itunes
//     ~1,5 s  ->  audius, youtube-music
//     ~2,5 s  ->  internet-archive, musicbrainz
//
// **Se for isso, nao ha defeito nenhum** — e uma tela progressiva, e quem clica
// no primeiro card pega o que ja chegou.
//
// **Se NAO for isso**, alguma fonte esta sendo perdida depois.
//
// ===========================================================================
// O QUE ESTE SCRIPT MEDE
// ===========================================================================
// Ele AMOSTRA o DOM a cada 250 ms por 12 s, e registra por fonte:
//   - quantos cards existem
//   - quais fontes apareceram
//   - quando cada fonte apareceu PELA PRIMEIRA VEZ
//
// **A tabela da linha do tempo e a prova.** Se as fontes aparecerem em ordem,
// e progressivo. Se aparecerem todas juntas e depois sumirem, e defeito.

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

const relatorio = { amostras: [], fontesVistasPorPrimeiro: {} };

try {
  relatorio.chavesAntes = Object.keys(localStorage);
  try { localStorage.clear(); } catch { /* storage indisponivel */ }

  const campo = document.getElementById('search-input');
  if (!campo) return { __erro: 'sem #search-input' };

  /** A fonte de um card, lida do id do botao de favorito. */
  const fonteDoCard = (el) => {
    const fav = el.querySelector('[data-favorite-id]')?.getAttribute('data-favorite-id');
    return fav ? String(fav).split(':')[0] : '(sem id)';
  };

  /** Um RESULTADO de verdade — nao o esqueleto. */
  const ehResultado = (el) => {
    const texto = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    const temBotao = [...el.querySelectorAll('button')].some((b) => /ouvir/i.test(b.textContent ?? ''));
    return texto.length > 8 && temBotao;
  };

  const retrato = () => {
    const cards = [...document.querySelectorAll('article')].filter(ehResultado);
    const porFonte = {};
    for (const el of cards) {
      const f = fonteDoCard(el);
      porFonte[f] = (porFonte[f] ?? 0) + 1;
    }
    const verTudo = [...document.querySelectorAll('button, a')]
      .filter((b) => /ver tudo/i.test(b.textContent ?? ''))
      .length;
    return { cards: cards.length, porFonte, verTudo };
  };

  // -------------------------------------------------------------------------
  // 1. Dispara a busca
  // -------------------------------------------------------------------------
  campo.focus();
  campo.value = 'lofi hip hop';
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
  const form = campo.closest('form');
  if (form) form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

  // -------------------------------------------------------------------------
  // 2. AMOSTRA a cada 250 ms por 12 s — a linha do tempo
  // -------------------------------------------------------------------------
  const inicio = Date.now();
  let anterior = '';
  for (let i = 0; i < 48; i += 1) {
    await esperar(250);
    const r = retrato();
    const chave = `${r.cards}|${Object.keys(r.porFonte).sort().join(',')}|${r.verTudo}`;

    // **So registro quando MUDA** — 48 linhas iguais nao informam nada.
    if (chave !== anterior) {
      const ms = Date.now() - inicio;
      relatorio.amostras.push({ ms, ...r });
      // A primeira vez que cada fonte aparece.
      for (const f of Object.keys(r.porFonte)) {
        if (!Object.hasOwn(relatorio.fontesVistasPorPrimeiro, f)) {
          relatorio.fontesVistasPorPrimeiro[f] = ms;
        }
      }
      anterior = chave;
    }
  }

  relatorio.final = retrato();
  relatorio.tempoTotal = Date.now() - inicio;
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
