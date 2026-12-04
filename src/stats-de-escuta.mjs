// language: JavaScript, file: stats-de-escuta.mjs
//
// ESTATISTICAS DE ESCUTA — o que o Nuclear mostra e o Roquetify nao
// ===========================================================================
// O README do Nuclear lista, entre as funcionalidades:
//
//     "Listening history" e "Listening stats"  — duas telas, nao uma
//
// O Roquetify grava historico desde cedo (`HISTORY_KEY`) e mostra **uma lista
// linear**. O usuario nao consegue responder a pergunta que um app de musica
// mais recebe: *"qual eu mais ouvi?"*.
//
// ===========================================================================
// O QUE ESTE MODULO FAZ, E O QUE ELE **NAO** FAZ
// ===========================================================================
// Ele AGREGA o que ja existe. Nao coleta nada novo, nao envia nada, nao tem
// rede. O dado nunca sai do aparelho — e privado por construcao, nao por
// politica.
//
// ---------------------------------------------------------------------------
// POR QUE NAO HA "MINUTOS OUVINTES"
// ---------------------------------------------------------------------------
// Seria o numero mais bonito de mostrar, e o historico **nao sustenta** esse
// numero. Ele registra que uma faixa tocou, nao por quanto tempo. Estimar
// minutos a partir da duracao da faixa daria "*voce ouviu 40 horas*" para quem
// pulou 400 musicas no primeiro minuto de cada uma.
//
// **Inventar precisao que o dado nao tem e pior que nao ter o numero.** Se um
// dia o app gravar tempo efetivamente ouvido, este modulo muda — e a mudanca
// sera honesta porque o dado vai existir.

/** Teto do que se agrega, para o historico grande nao travar a interface. */
export const LIMITE_DE_HISTORICO = 5000;

/**
 * A chave de uma faixa no historico.
 *
 * Prefere `id`, cai para `videoId`, e por fim para titulo+criador. A ORDEM
 * importa: agregar por titulo juntaria duas gravacoes diferentes, e agregar
 * por `id` mantem "Live" e "estudio" separados — que e o que o usuario espera
 * quando pergunta "qual eu mais ouvi".
 */
export function chaveDaFaixa(item) {
  if (!item) return null;
  if (item.id) return `id:${item.id}`;
  if (item.videoId) return `videoId:${item.videoId}`;
  const titulo = String(item.name ?? "").trim().toLowerCase();
  const criador = String(item.creator ?? "").trim().toLowerCase();
  if (!titulo) return null;
  return `texto:${titulo}::${criador}`;
}

/**
 * `playedAt` em milissegundos, aceitando as DUAS formas que existem no projeto.
 *
 * Acrescentado em 2026-10-25, e o defeito que ele conserta foi medido:
 *
 *   `app.js:1220` (`readPlaybackHistory`) entrega `quando.getTime()` — NUMERO
 *   `test/stats-de-escuta.test.js:30` injeta `'2026-10-01T10:00:00Z'` — ISO
 *
 * O codigo antigo fazia `String(item.playedAt ?? "")` e comparava como STRING.
 * Com ISO puro funciona (a ordem lexicografica coincide com a cronologica), e
 * por isso o teste nunca acusou. Mas com os DOIS formatos no mesmo historico —
 * o caso de um historico gravado antes desta versao e continuado depois — a
 * comparacao de texto poe o numero SEMPRE abaixo do ISO, porque `'1' < '2'`.
 * Resultado: todas as entradas novas ficavam por ultimo, e a "recencia" que
 * desempata a lista ficava invertida entre geracoes de dado.
 *
 * `null`/`''`/data invalida -> `0`, que e' o menor valor possivel: a entrada
 * sem data vai para o fim do desempate, em vez de ganhar por acidente.
 */
function paraMillis(valor) {
  if (valor === null || valor === undefined || valor === "") return 0;
  const n = Number(valor);
  if (Number.isFinite(n) && n > 0) return n;
  const d = Date.parse(String(valor));
  return Number.isFinite(d) ? d : 0;
}

// ---------------------------------------------------------------------------
// O PESO POR RECENCIA — a metade que faltava para "o que eu gosto AGORA"
// ---------------------------------------------------------------------------
// Antes de 2026-10-25 a lista era **contagem pura**: uma faixa ouvida 300 vezes
// em 2024 empatava em peso com uma ouvida ontem, e o desempate por recencia so
// agia quando as contagens eram EXATAMENTE iguais. Medido no codigo: `new Date()`
// nao era chamado uma unica vez neste modulo.
//
// O que o Spotify faz com isso tem nome: `time_range` (`short_term` ~4 semanas,
// `medium_term` ~6 meses, `long_term` ~1 ano). O `long_term` do Spotify e' o que
// aqui era o UNICO comportamento. Este bloco acrescenta o equivalente ao
// `medium_term`.
//
// A formula e' um decaimento exponencial com meia-vida:
//
//     peso = 0.5 ^ (idade_em_dias / MEIA_VIDA_DIAS)
//
//   idade 0            -> 1.0     (conta inteira)
//   idade = meia-vida  -> 0.5     (conta metade)
//   idade = 2 x MV     -> 0.25
//   idade = 6 x MV     -> 0.016   (praticamente nao conta)
//
// E a "meia-vida" e' ESCOLHA, nao medida: nao observei o Spotify a mudar a lista
// dele, logo nao afirmo que ele usa 30 dias. O que sei e' que 30 dias separa
// "este mes" de "ano passado", que e' a distincao que faltava.
//
// E o `long_term` continua acessivel: `meiaVidaDias: Infinity` devolve
// exatamente a contagem pura de antes, o que mantem o comportamento antigo
// disponivel e testavel.
// ---------------------------------------------------------------------------
const MEIA_VIDA_DIAS_PADRAO = 30;
const DIA_EM_MS = 24 * 60 * 60 * 1000;

/**
 * Peso de uma ocorrencia pela idade dela.
 *
 * `agora` e' passado por parametro (em vez de `Date.now()` la dentro) para o
 * teste poder fixar o relogio — sem isso o resultado dependeria do dia em que o
 * teste corre, que e' a familia de defeito que o cofre chama de sonda cega.
 */
export function pesoPorRecencia(quandoMs, agora = Date.now(), meiaVidaDias = MEIA_VIDA_DIAS_PADRAO) {
  const t = Number(quandoMs) || 0;
  if (!t) return 0;                                   // sem data: nao pesa
  if (!(meiaVidaDias > 0)) return 1;                  // Infinity/0: sem decaimento
  const idadeDias = Math.max(0, (agora - t) / DIA_EM_MS);  // futuro conta como agora
  return Math.pow(0.5, idadeDias / meiaVidaDias);
}

/**
 * Conta ocorrencias e devolve a lista ordenada.
 *
 * `historico` e o que `readPlaybackHistory()` devolve: uma lista de itens com
 * `{ id, name, creator, playedAt }`.
 *
 * O VERDADEIRO EMPATE E RESOLVIDO, e nao por sorte: o desempate e a
 * **ultima vez que tocou**. Sem isso, duas faixas com a mesma contagem
 * trocariam de lugar entre duas renderizacoes, e a lista pareceria instavel.
 */
export function maisOuvidas(historico, { limite = 20, agora = Date.now(), meiaVidaDias = MEIA_VIDA_DIAS_PADRAO } = {}) {
  const lista = Array.isArray(historico) ? historico.slice(0, LIMITE_DE_HISTORICO) : [];
  const mapa = new Map();

  for (const item of lista) {
    const chave = chaveDaFaixa(item);
    if (!chave) continue;
    const atual = mapa.get(chave);
    const quando = paraMillis(item.playedAt);
    if (atual) {
      atual.contagem += 1;
      atual.peso += pesoPorRecencia(quando, agora, meiaVidaDias);
      if (quando > atual.ultimaVez) atual.ultimaVez = quando;
    } else {
      mapa.set(chave, {
        chave,
        contagem: 1,
        peso: pesoPorRecencia(quando, agora, meiaVidaDias),
        ultimaVez: quando,
        exemplo: { id: item.id, name: item.name, creator: item.creator, artworkUrl: item.artworkUrl },
      });
    }
  }

  // Ordena pelo PESO (com decaimento), cai para a contagem pura no empate de
  // peso, e por fim pela recencia. A contagem continua a ser devolvida no
  // objeto — quem quiser o comportamento antigo passa `meiaVidaDias: Infinity`.
  return [...mapa.values()]
    .sort((a, b) => (b.peso - a.peso) || (b.contagem - a.contagem) || (b.ultimaVez - a.ultimaVez))
    .slice(0, Math.max(0, limite));
}

/**
 * Agrega por ARTISTA.
 *
 * Um item com `artistNames` conta para **cada** artista da lista — e a mesma
 * convencao do ID3 (ponto e virgula) e a mesma correcao que o `creator`
 * recebeu: uma colaboracao aparece nos dois artistas, que e o que o usuario
 * espera ao olhar "meus artistas mais ouvidos".
 */
export function artistasMaisOuvidos(historico, { limite = 20, agora = Date.now(), meiaVidaDias = MEIA_VIDA_DIAS_PADRAO } = {}) {
  const lista = Array.isArray(historico) ? historico.slice(0, LIMITE_DE_HISTORICO) : [];
  const mapa = new Map();

  for (const item of lista) {
    const nomes = Array.isArray(item?.artistNames) && item.artistNames.length
      ? item.artistNames
      : [item?.creator];
    for (const bruto of nomes) {
      const nome = String(bruto ?? "").trim();
      if (!nome) continue;
      const chave = nome.toLowerCase();
      const atual = mapa.get(chave);
      const quando = paraMillis(item.playedAt);
      if (atual) {
        atual.contagem += 1;
        atual.peso += pesoPorRecencia(quando, agora, meiaVidaDias);
        if (quando > atual.ultimaVez) atual.ultimaVez = quando;
      } else {
        mapa.set(chave, { nome, chave, contagem: 1, peso: pesoPorRecencia(quando, agora, meiaVidaDias), ultimaVez: quando });
      }
    }
  }

  return [...mapa.values()]
    .sort((a, b) => (b.peso - a.peso) || (b.contagem - a.contagem) || (b.ultimaVez - a.ultimaVez))
    .slice(0, Math.max(0, limite));
}

/**
 * Um retrato curto do historico: quantas faixas distintas, quantas
 * reproducoes, e o periodo coberto.
 *
 * O periodo sai do proprio historico, e **nao de um contador**. Se o usuario
 * limpar o historico, o periodo some junto — que e o comportamento correto.
 */
export function resumoDoHistorico(historico) {
  const lista = Array.isArray(historico) ? historico.slice(0, LIMITE_DE_HISTORICO) : [];
  const chaves = new Set();
  let primeira = "";
  let ultima = "";

  for (const item of lista) {
    const chave = chaveDaFaixa(item);
    if (chave) chaves.add(chave);
    const quando = String(item?.playedAt ?? "");
    // `playedAt` em ISO ordena lexicograficamente — nao precisa virar Date.
    if (quando) {
      if (!primeira || quando < primeira) primeira = quando;
      if (!ultima || quando > ultima) ultima = quando;
    }
  }

  return {
    reproducoes: lista.length,
    faixasDistintas: chaves.size,
    desde: primeira || null,
    ate: ultima || null,
    truncado: Array.isArray(historico) && historico.length > LIMITE_DE_HISTORICO,
  };
}
