// Codigo de NAVEGADOR: a guarda do `fullOnly` RECUSA a previa?
// Arquivo separado de proposito: codigo de browser dentro de template literal
// quebra na crase.
//
// ===========================================================================
// O DEFEITO, e a correcao que precisa ser provada AQUI
// ===========================================================================
// MEDIDO: buscando "funk brasileiro", a faixa **"Funk Brasileiro"**
// (`deezer`, `streamUrl: resolve:USA2P2244778`)** chegou SEM `fullOnly`** — e o
// resolver devolveu `escopo: preview` com `previewSeconds: 30`.
//
// **A previa tocou. Viola o ADR-003.**
//
// **Corrigido em `providers.js`:** os quatro provedores de catalogo agora usam
// `SEM_AUDIO_PROPRIO` = `{ playbackType: "youtube-resolve", fullOnly: true }`.
//
// ===========================================================================
// POR QUE A PROVA TEM DE SER AQUI, NO NAVEGADOR
// ===========================================================================
// A guarda que recusa a previa esta em **`app.js:2931`**:
//
//     if (item.fullOnly && (isPreviewPlayback(...) || isPartialPlayback(...))) {
//       throw new Error("So foi encontrada uma previa...");
//     }
//
// **A sonda `medir-frequencia-do-nenhum` chama `/api/music-resolve` DIRETO e le o
// `playbackScope`** — ela mede o que o RESOLVER devolve, **nao o que o APP faz
// com isso**. Depois da correcao ela continuou reportando `preview`, e eu quase
// declarei *"a correcao nao pegou"*.
//
// > **A sonda media a fonte, nao o app.**
//
// **Esta prova clica no botao "Ouvir" e mede o `<audio>`** — o caminho onde a
// guarda vive.
//
// ===========================================================================
// O QUE ESPERAR
// ===========================================================================
//   - o `audio.src` NAO pode ser o CDN de previa (`cdnt-preview.dzcdn.net`)
//   - a duracao NAO pode ser 30 s
//   - e a mensagem "So foi encontrada uma previa" deve aparecer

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
  // LIMPA o estado de sonda
  relatorio.chavesAntes = Object.keys(localStorage);
  try { localStorage.clear(); } catch { /* storage indisponivel */ }

  // -------------------------------------------------------------------------
  // 1. CONFERE que a faixa da busca TEM `fullOnly` — pelo dado, nao pela tela
  // -------------------------------------------------------------------------
  // **O `window.Roquetify` nao expoe o catalogo da busca**, entao a sonda pede
  // ao servidor a mesma consulta e procura a faixa. **E a prova de que a
  // correcao do `providers.js` chegou ao navegador.**
  const busca = await fetch('/api/music-search?q=funk%20brasileiro&category=tracks&limit=16')
    .then((r) => r.json());
  const alvo = (busca.items ?? []).find((i) => i.source === 'deezer' && /Funk Brasileiro/i.test(i.name ?? ''));

  relatorio.aFaixaDoDefeito = alvo
    ? { nome: alvo.name, fonte: alvo.source, streamUrl: alvo.streamUrl, playbackType: alvo.playbackType, fullOnly: alvo.fullOnly ?? '(VAZIO)' }
    : null;

  if (!alvo) {
    relatorio.erro = 'a faixa "Funk Brasileiro" do defeito nao esta mais na busca';
    return relatorio;
  }

  relatorio.temFullOnly = alvo.fullOnly === true;

  // -------------------------------------------------------------------------
  // 2. A PROVA NO CAMINHO DO APP — pela ROTA, nao digitando no campo
  // -------------------------------------------------------------------------
  // MEDIDO, e custou uma execucao: **digitar no campo e disparar `Enter` NAO
  // navega.** A busca do app e **por rota de hash** (`#/search/<termo>`), e o
  // roteador e quem renderiza — a sonda anterior contou os cards do estado
  // ANTERIOR e reportou "achou o card: false".
  //
  // > **A mesma licao do "esqueleto nao e resultado": esperar pelo caminho
  // > errado da no mesmo que nao esperar.**
  //
  // **Agora a sonda NAVEGA pela rota**, que e o que o app usa.
  location.hash = `#/search/${encodeURIComponent('funk brasileiro')}`;
  await esperar(600);

  // Espera um RESULTADO de verdade — nao o esqueleto.
  const temResultado = await esperarPor(
    () => [...document.querySelectorAll('article')].some((el) =>
      (el.textContent ?? '').trim().length > 8
      && [...el.querySelectorAll('button')].some((b) => /ouvir/i.test(b.textContent ?? ''))),
    40000,
  );
  relatorio.aRotaRenderizou = temResultado;
  if (!temResultado) return relatorio;

  // **Espera a lista ESTABILIZAR** — a `medir-ondas-da-busca` mostrou que ela
  // renderiza de uma vez, mas eu nao quero correr com a medicao.
  await esperar(2000);

  // **Acha o card pelo TEXTO** — o `data-favorite-id` carrega a fonte, e o
  // formato e `<fonte>:<remoteId>`.
  const cards = [...document.querySelectorAll('article')];
  // **Acha o card pelo `data-item-id`, que carrega a fonte E o id** —
  // medido: `<article class="track-row" data-item-id="deezer:1957976397">`.
  // O texto e o fallback, porque nem todo card tem o atributo.
  const card = cards.find((el) => /^deezer:/.test(el.getAttribute('data-item-id') ?? '')
    && /Funk Brasileiro/i.test(el.textContent ?? ''))
    ?? cards.find((el) => /Funk Brasileiro/i.test(el.textContent ?? ''));

  relatorio.achouOCard = Boolean(card);
  relatorio.hash = location.hash;
  if (!card) {
    relatorio.textosNaTela = cards.slice(0, 8).map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 56));
    return relatorio;
  }
  relatorio.itemId = card.getAttribute('data-item-id') ?? '(sem data-item-id)';

  // =========================================================================
  // O BOTAO DE TOCAR E O `track-index` — e o TEXTO dele e o NUMERO
  // =========================================================================
  // MEDIDO: o seletor procurava `/ouvir/i` no `textContent` — e o botao mostra
  // **`"3"`**, o numero da faixa. **O `aria-label` e que diz "Ouvir Funk
  // Brasileiro".**
  //
  //     <button class="track-index" aria-label="Ouvir Funk Brasileiro" data-index="3">3</button>
  //
  // > **Procurar a acao no TEXTO quando ela esta no ROTULO e um seletor que nao
  // > acha o que existe.** Terceira vez hoje que o seletor foi o defeito.
  //
  // **Agora procura nos DOIS** — texto E rotulo — e aceita o `track-index`.
  const botoes = [...card.querySelectorAll('button')];
  const pareceOuvir = (b) => /ouvir|tocar|play/i.test(b.textContent ?? '')
    || /ouvir|tocar|play/i.test(b.getAttribute('aria-label') ?? '')
    || b.classList.contains('track-index');

  const botao = botoes.find(pareceOuvir);

  if (!botao) {
    // **Digo o que o card TEM** — nao so que falta o botao.
    relatorio.anatomiaDoCard = {
      html: card.outerHTML.slice(0, 600),
      botoes: [...card.querySelectorAll('button')].map((b) => ({
        classe: b.className,
        texto: (b.textContent ?? '').trim().slice(0, 20),
        rotulo: b.getAttribute('aria-label'),
        desabilitado: b.disabled,
      })),
      textoDoCard: (card.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 100),
    };
    return relatorio;
  }

  // -------------------------------------------------------------------------
  // 3. OBSERVA O CLIQUE — e o que o `audio` recebe
  // -------------------------------------------------------------------------
  const audio = document.getElementById('audio-player');
  const status = document.getElementById('source-status');
  const antes = audio.src;

  botao.click();

  // **A guarda joga um `Error` que vira mensagem no `sourceStatus`.** Espero
  // OU a mensagem, OU uma fonte NOVA que nao seja previa.
  await esperarPor(
    () => (audio.src !== antes && audio.src) || /previa|preview|completa/i.test(status?.textContent ?? ''),
    30000,
  );
  await esperar(2000);

  const srcFinal = String(audio.src ?? '');
  relatorio.oQueOAudioRecebeu = {
    src: srcFinal.replace(/^https?:\/\/[^/]+/, '').slice(0, 90),
    ehCDNDePrevia: /cdnt-preview\.dzcdn\.net/i.test(srcFinal),
    duracao: Math.round((audio.duration || 0) * 10) / 10,
    readyState: audio.readyState,
    erroDeMidia: audio.error?.code ?? null,
  };

  relatorio.aMensagem = status?.textContent?.slice(0, 160) ?? null;

  // **A PROVA:** a guarda recusou a previa?
  relatorio.aGuardaRecusou = /previa|preview|completa/i.test(relatorio.aMensagem ?? '')
    || (!relatorio.oQueOAudioRecebeu.ehCDNDePrevia && relatorio.oQueOAudioRecebeu.duracao > 45);
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
