// Código de NAVEGADOR: a playlist salva TOCA quando se clica numa faixa?
// Arquivo separado de propósito: código de browser dentro de template literal
// quebra na crase — quatro vezes hoje.
//
// ===========================================================================
// O ACHADO ANTERIOR, e o que ele NAO respondia
// ===========================================================================
// A sonda `medir-playlist-salva-e-tocando` provou:
//
//   - a playlist SALVA         100 faixas no storage, saneador aceita   [ok]
//   - a tela DESENHA           100 linhas                                [ok]
//   - a playlist REABRE        depois do reload                          [ok]
//   - o botao TOCAR            DESABILITADO                              [XX]
//     porque `com streamUrl: 0` (`app.js:1762,1773`)
//
// **Mas isto NAO responde o pedido do operador.** Ele pediu "tocar todas as
// musicas" — e o app resolve a faixa SOB DEMANDA, quando se clica nela
// (`playTrack`), nao quando a playlist e gravada.
//
// **A pergunta que falta:** clicar numa faixa de uma playlist importada TOCA?
//
// Se tocar, **o botao desabilitado e incomodo de interface, nao defeito de
// funcao.** Se nao tocar, e defeito — e grande.

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function esperarPor(condicao, ms, passo = 250) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    try { if (condicao()) return true; } catch { /* ainda nao */ }
    await esperar(passo);
  }
  return false;
}

const relatorio = {};
const ID = 'p-operador-2';

try {
  // =========================================================================
  // LIMPA O ESTADO DE SONDA ANTES DE SEMEAR — a licao que custou duas execucoes
  // =========================================================================
  // MEDIDO em 20/10/2026: esta sonda reportou **"PAROU EM: faixa 2"** com os
  // nomes "Jah Army" e "Medication" — e **nenhum dos dois esta na playlist
  // importada**, que comeca com "Welcome To Jamrock".
  //
  // **A causa:** as execucoes anteriores deixaram playlists de teste no
  // `localStorage`, e o app **continuava a fila daquele storage acumulado**.
  //
  // **Eu quase registrei "defeito de sequencia na antecipacao do crossfade".**
  // E era lixo do meu proprio teste.
  //
  // > Uma sonda que nao limpa o estado que ela mesma criou mede a soma de
  // > todas as execucoes anteriores.
  const limpeza = localStorage.clear ? { antes: Object.keys(localStorage) } : { antes: [] };
  try { localStorage.clear(); } catch { /* storage indisponivel */ }
  relatorio.limpeza = { chavesAntes: limpeza.antes, limpou: true };

  // -------------------------------------------------------------------------
  // 1. Semeia a playlist — os MESMOS metadados que o import entrega
  // -------------------------------------------------------------------------
  const resposta = await fetch('/api/playlist-import', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ provider: 'spotify', id: '2Bu09mvyrvbfTGmcc6qKbm', publicPreview: true }),
  });
  const importado = await resposta.json();
  if (!importado?.tracks?.length) return { __erro: 'importacao vazia' };

  const playlist = {
    id: ID,
    nome: 'Piratas (sob demanda)',
    faixas: importado.tracks.map((t) => ({
      id: t.id, name: t.name, creator: t.creator,
      ...(t.artistNames ? { artistNames: t.artistNames } : {}),
      durationSeconds: t.durationSeconds,
      artworkUrl: t.artworkUrl, source: t.source, remoteId: t.remoteId,
    })),
    criadaEm: new Date().toISOString(),
  };
  const antes = [];
  localStorage.setItem('roquetify:playlists', JSON.stringify([...[], playlist]));

  // -------------------------------------------------------------------------
  // 2. Abre a tela
  // -------------------------------------------------------------------------
  location.hash = `#/playlist/${ID}`;
  const abriu = await esperarPor(
    () => document.querySelectorAll('#playlist-tracks article.library-row').length > 0,
    8000,
  );
  relatorio.abriu = abriu;
  if (!abriu) return { __erro: 'a tela nao desenhou as linhas' };

  relatorio.linhas = document.querySelectorAll('#playlist-tracks article.library-row').length;

  // -------------------------------------------------------------------------
  // 3. PROCURA O CAMINHO DE TOCAR NUMA LINHA
  // -------------------------------------------------------------------------
  // `renderPlaylist` monta `listaDeFaixas`, e as linhas tem botoes. Deixa eu
  // VER o que ha dentro da primeira linha — em vez de supor o seletor.
  const primeira = document.querySelector('#playlist-tracks article.library-row');
  relatorio.anatomiaDaLinha = {
    html: primeira?.outerHTML?.slice(0, 400) ?? null,
    botoes: [...(primeira?.querySelectorAll('button') ?? [])].map((b) => ({
      classe: b.className, texto: b.textContent?.trim().slice(0, 24),
      rotulo: b.getAttribute('aria-label'), desabilitado: b.disabled,
    })),
  };

  // -------------------------------------------------------------------------
  // 4. CLICA NO QUE PARECE SER O "TOCAR" DA LINHA
  // -------------------------------------------------------------------------
  const audio = document.getElementById('audio-player');
  if (!audio) return { __erro: 'sem #audio-player' };

  const fontes = [];
  const verFonte = () => {
    const s = audio.src.replace(/^https?:\/\/[^/]+/, '');
    if (s && fontes.at(-1) !== s) fontes.push(s);
  };
  const relogio = setInterval(verFonte, 200);
  let erroDeMidia = null;
  const ouvirErro = () => { erroDeMidia = audio.error?.code ?? 'sem codigo'; };
  audio.addEventListener('error', ouvirErro);

  // O primeiro botao da linha que NAO seja "Remover".
  const candidato = [...(primeira?.querySelectorAll('button') ?? [])]
    .find((b) => !/remover/i.test(b.textContent ?? '') && !b.disabled);

  relatorio.clicouEm = candidato
    ? { texto: candidato.textContent?.trim(), classe: candidato.className, rotulo: candidato.getAttribute('aria-label') }
    : null;

  if (!candidato) {
    // Sem botao: tenta o clique na linha inteira.
    primeira?.click();
    relatorio.clicouEm = { texto: '(a linha inteira)', classe: primeira?.className };
  } else {
    candidato.click();
  }

  // -------------------------------------------------------------------------
  // 5. A FAIXA TOCA?
  // -------------------------------------------------------------------------
  // A resolucao e ASSINCRONA — o `playTrack` chama o resolver antes de tocar.
  // Por isso o teto e generoso: **a primeira resolucao paga a rede.**
  const tocou = await esperarPor(() => audio.readyState >= 2 && audio.currentTime > 1.0, 45000);

  clearInterval(relogio);
  await esperar(300);

  relatorio.tocou = {
    comecou: tocou,
    currentTime: Math.round(audio.currentTime * 10) / 10,
    duracao: Math.round((audio.duration || 0) * 10) / 10,
    readyState: audio.readyState,
    fontesDistintas: new Set(fontes).size,
    primeiraFonte: fontes[0] ?? null,
    erroDeMidia,
  };

  // -------------------------------------------------------------------------
  // 6. A PLAYLIST INTEIRA, EM SEQUENCIA — o pedido e "tocar TODAS"
  // -------------------------------------------------------------------------
  // A sonda anterior media 2 faixas. **O pedido do operador e "tocar todas as
  // musicas"** — e 2 nao prova uma sequencia de 100.
  //
  // **Nao se espera as 100 faixas inteiras** (seriam ~6 horas de audio). O que
  // se mede e o que o pedido realmente exige:
  //
  //   - todas as 100 ENTRAM na fila?
  //   - avancar de uma para a outra FUNCIONA, repetidamente?
  //   - alguma trava, repete ou para no meio?
  //   - quantas resolvem COMPLETAS, no caminho real do app?
  //
  // **Avanca pelo botao de proxima** — o caminho do usuario. **Nao se pula por
  // seek**, porque pular nao e a mesma coisa (a licao da sonda de EOF).
  if (tocou) {
    const botaoProxima = document.getElementById('player-next');
    const total = document.querySelectorAll('#playlist-tracks article.library-row').length;

    const percorridas = [];
    const fontesVistas = new Set();
    const MAX = Number(globalThis.__ROQUETIFY_MAX_SEQUENCIA ?? 100);
    const tetoPorFaixa = 45000;

    // =======================================================================
    // A ESPERA ANCORA NO NOME NA TELA, NAO NO `src` — e isto e uma CORRECAO
    // =======================================================================
    // MEDIDO em 20/10/2026: a primeira versao comparava `audio.src` antes e
    // depois do clique e reportava **"PAROU EM: faixa 1"** — com o `src`
    // inalterado e a duracao repetida.
    //
    // **Eu quase registrei "a fila esta presa" como defeito do app.**
    //
    // A sonda de diagnostico mediu as tres camadas e mostrou o contrario:
    //
    //     src antes  : videoId=UmRmikGECjw   (Welcome To Jamrock)
    //     src depois : videoId=v_MZfpnCAYo   (It Was A Good Day)  <- MUDOU
    //     nome na tela: It Was A Good Day
    //
    // **O defeito era meu:** o `playTrack` e ASSINCRONO — ele resolve a faixa
    // antes de atribuir o `src`. A leitura de `srcAntes` acontecia depois do
    // app ja ter trocado a fonte uma vez, e a comparacao seguinte era contra um
    // valor defasado.
    //
    // **A ancora certa e o NOME que o player mostra** — ele so muda quando o
    // =======================================================================
    // A ESPERA TEM DE ANCORAR NA FAIXA, NAO NO `src` — e cada passo tem de
    // ESTABILIZAR antes do proximo
    // =======================================================================
    // MEDIDO em 20/10/2026, em duas tentativas:
    //
    //   1a: comparava `audio.src` -> reportou "PAROU EM: faixa 1" com o `src`
    //       inalterado. **Quase registrei "a fila esta presa" como defeito do app.**
    //   2a: ancorou no nome, mas ainda clicava em RAJADA -> deu
    //       `MEDIA_ERR_ABORTED` na faixa 3.
    //
    // **A causa da 2a:** o `playTrack` e ASSINCRONO. Ele resolve a faixa (rede)
    // antes de atribuir o `src`. Clicar "proxima" enquanto a resolucao anterior
    // esta em curso faz o app **cancelar** o carregamento — e `MEDIA_ERR_ABORTED`
    // e exatamente isso.
    //
    // **E a faixa nao tinha defeito nenhum:** medido fora do navegador, as tres
    // primeiras respondem `HTTP 206`, `audio/webm`, com o container EBML valido
    // (`1a 45 df a3`) e 3,7 MB, 4,1 MB e 3,2 MB.
    //
    // **A medicao correta espera CADA faixa ESTABILIZAR:**
    //   - o nome na tela mudou para o esperado
    //   - e o `readyState >= 3` (dados suficientes para tocar)
    //   - e a duracao parou de ser 0
    //
    // **Sem isso, o que se mede e a paciencia do resolvedor, nao a fila.**
    const nomeNaTela = () => {
      const el = document.getElementById('player-track-name')
        ?? document.querySelector('.player-title')
        ?? document.querySelector('#player-title');
      return el?.textContent?.trim() ?? null;
    };

    /** Espera a faixa ATUAL estabilizar: nome diferente, dados prontos, duracao > 0. */
    const esperarEstabilizar = async (nomeAntes, teto) => {
      const limite = Date.now() + teto;
      while (Date.now() < limite) {
        const nomeAgora = nomeNaTela();
        const mudou = nomeAntes === null ? true : nomeAgora !== null && nomeAgora !== nomeAntes;
        const pronta = audio.readyState >= 3 && audio.duration > 0;
        if (mudou && pronta) return true;
        // Um erro de midia encerra a espera — nao adianta insistir.
        if (audio.error) return false;
        await esperar(200);
      }
      return false;
    };

    for (let i = 0; i < Math.min(MAX, total - 1); i += 1) {
      const nomeAntes = nomeNaTela();
      const srcAntes = audio.src;

      if (!botaoProxima) break;
      botaoProxima.click();

      const estabilizou = await esperarEstabilizar(nomeAntes, tetoPorFaixa);

      const nomeDepois = nomeNaTela();
      const fonte = audio.src.replace(/^https?:\/\/[^/]+/, '');
      fontesVistas.add(fonte);

      percorridas.push({
        indice: i + 1,
        trocou: estabilizou,
        duracao: Math.round((audio.duration || 0) * 10) / 10,
        erroDeMidia: audio.error?.code ?? null,
        nomeAntes,
        nomeDepois,
        nomeMudou: nomeAntes !== null && nomeDepois !== null && nomeDepois !== nomeAntes,
        fonteMudou: fonte !== srcAntes.replace(/^https?:\/\/[^/]+/, ''),
      });

      if (!estabilizou) break;   // travou ou falhou: para e reporta onde
      // **A pausa entre passos existe de proposito:** sem ela o proximo clique
      // chega enquanto o app ainda esta terminando de trocar.
      await esperar(900);
    }

    const duracaoMinima = Math.min(...percorridas.map((p) => p.duracao || Infinity));
    // Os nomes percorridos, na ordem — a prova de que a sequencia ANDOU e nao
    // repetiu a mesma faixa.
    const nomes = percorridas.map((p) => p.nomeDepois ?? p.nomeAntes).filter(Boolean);
    relatorio.sequenciaCompleta = {
      totalNaPlaylist: total,
      percorridas: percorridas.length,
      todasTrocarao: percorridas.every((p) => p.trocou),
      // **A prova mais forte de sequencia:** cada passo mostrou um nome
      // DIFERENTE do anterior. Sem isto, "avancou" poderia ser a mesma faixa.
      nomesDistintos: new Set(nomes).size,
      nomesMudaram: percorridas.filter((p) => p.nomeMudou).length,
      fontesDistintas: fontesVistas.size,
      // **A ASSERCAO DO ADR-003 na sequencia:** nenhuma faixa pode ter duracao
      // de previa. 30 s e o valor medido das amostras Deezer/Spotify.
      menorDuracao: Number.isFinite(duracaoMinima) ? duracaoMinima : null,
      algumaParecePrevia: percorridas.some((p) => p.duracao > 0 && p.duracao < 45),
      errosDeMidia: percorridas.filter((p) => p.erroDeMidia).length,
      // Onde parou, se parou.
      parouEm: percorridas.find((p) => !p.trocou)?.indice ?? null,
      primeirosNomes: nomes.slice(0, 8),
      amostra: percorridas.slice(0, 6),
    };
  }

  audio.removeEventListener('error', ouvirErro);
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
