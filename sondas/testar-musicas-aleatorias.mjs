// language: JavaScript — teste com MUSICAS ALEATORIAS, contra o app rodando
//
// ===========================================================================
// O QUE ESTE SCRIPT FAZ
// ===========================================================================
// O operador pediu: "faca testes no app ligado com musicas aleatorias ate dar
// certo". Este script faz exatamente isso, mas com uma regra a mais: ele
// MEDE, nao so confirma.
//
// Para cada faixa sorteada, ele verifica a REGRA DO ADR-003 — "toda faixa toca
// COMPLETA, nunca previa, nunca truncada":
//
//   1. a busca encontra a faixa?
//   2. em que posicao o resultado certo aparece?
//   3. a fonte escolhida entrega faixa completa, ou previa?
//   4. o audio realmente carrega e responde bytes?
//
// As consultas sao sorteadas de um corpus com artistas e generos variados —
// brasileiro, internacional, antigo, recente, com apostrofo, com acento.
//
// Roda com: node sondas/testar-musicas-aleatorias.mjs [quantidade]
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.ROQUETIFY_URL || 'http://127.0.0.1:4173';
const QUANTIDADE = Math.max(1, Math.min(Number(process.argv[2]) || 12, 60));

// ---------------------------------------------------------------------------
// CORPUS — variado de proposito
// ---------------------------------------------------------------------------
// Mistura linguas, epocas e grafias. Inclui os casos que JA dao problema
// conhecido (apostrofo, acento, homonimo) para que a medicao os inclua em vez
// de esconde-los.
const CORPUS = [
  // brasileiro
  { q: 'Legiao Urbana Tempo Perdido', esperado: 'Tempo Perdido' },
  { q: 'Froid Frans Cafe', esperado: "Fran's Café" },
  { q: 'Djonga Solto', esperado: 'SOLTO' },
  { q: 'Cazuza Exagerado', esperado: 'Exagerado' },
  { q: 'Tim Maia Voce', esperado: 'Você' },
  { q: 'Chico Buarque Construcao', esperado: 'Construção' },
  { q: 'Racionais Negro Drama', esperado: 'Negro Drama' },
  { q: 'Emicida AmarElo', esperado: 'AmarElo' },
  { q: 'Anitta Envolver', esperado: 'Envolver' },
  { q: 'Seu Jorge Amiga da Minha Mulher', esperado: 'Amiga da Minha Mulher' },
  // internacional
  { q: 'The Weeknd Blinding Lights', esperado: 'Blinding Lights' },
  { q: 'Adele Hello', esperado: 'Hello' },
  { q: 'Daft Punk Get Lucky', esperado: 'Get Lucky' },
  { q: 'Radiohead Creep', esperado: 'Creep' },
  { q: 'Nirvana Smells Like Teen Spirit', esperado: 'Smells Like Teen Spirit' },
  { q: 'Michael Jackson Billie Jean', esperado: 'Billie Jean' },
  { q: 'Queen Bohemian Rhapsody', esperado: 'Bohemian Rhapsody' },
  { q: 'Billie Eilish bad guy', esperado: 'bad guy' },
  { q: 'Dua Lipa Levitating', esperado: 'Levitating' },
  { q: 'Pink Floyd Wish You Were Here', esperado: 'Wish You Were Here' },
  // antigo / jazz / classico
  { q: 'Miles Davis So What', esperado: 'So What' },
  { q: 'Beethoven Quinta Sinfonia', esperado: 'Symphony' },
  { q: 'Ella Fitzgerald Summertime', esperado: 'Summertime' },
  { q: 'Louis Armstrong Wonderful World', esperado: 'Wonderful World' },
  // eletronico / indie
  { q: 'Avicii Wake Me Up', esperado: 'Wake Me Up' },
  { q: 'Tame Impala The Less I Know', esperado: 'The Less I Know the Better' },
  { q: 'Gorillaz Feel Good Inc', esperado: 'Feel Good Inc' },
  // com apostrofo e acento (os casos do defeito corrigido)
  { q: "Guns N' Roses Sweet Child", esperado: "Sweet Child O' Mine" },
  { q: 'Ceu Malemolencia', esperado: 'Malemolência' },
  { q: 'Bjork Joga', esperado: 'Jóga' },
  // =========================================================================
  // AMPLIACAO DE 20/10 — as categorias onde o defeito de IDENTIDADE mora
  // =========================================================================
  // O corpus tinha 30 faixas e cobria bem brasileiro, internacional, antigo e
  // eletronico. Faltavam justamente as categorias onde a identidade da
  // gravacao e disputada:
  //
  //   K-pop   — varias versoes OFICIAIS da mesma musica (remix, versao em
  //             ingles, em coreano). MEDIDO em 20/10: o proprio catalogo do
  //             iTunes devolve "Blinding Lights (Major Lazer Remix)" em
  //             PRIMEIRO lugar para a busca da original. Se acontece com o
  //             Weeknd, acontece com BTS.
  //   hispano — til e enie na consulta E no catalogo.
  //   gospel  — "playback" e marcador FORTE de karaoke no Brasil, e foi o caso
  //             que expos a divergencia entre duas listas de variante.
  //   funk / sertanejo — volume enorme de upload nao-oficial, que e onde o
  //             ranking precisa RECUSAR em vez de aceitar.
  //   longas / instrumentais — o filtro de duracao ja reprovou faixa longa.
  //
  // Cada linha e uma consulta REAL de usuario, nao um caso de laboratorio.
  { q: 'BTS Dynamite', esperado: 'Dynamite' },
  { q: 'BLACKPINK How You Like That', esperado: 'How You Like That' },
  { q: 'Twice Fancy', esperado: 'FANCY' },
  { q: 'Shawn Mendes Camila Cabello Senorita', esperado: 'Señorita' },
  { q: 'Bad Bunny Titi Me Pregunto', esperado: 'Pregunt' },
  { q: 'Rosalia Despecha', esperado: 'DESPECH' },
  { q: 'Thalles Roberto Arde Outra Vez', esperado: 'Arde Outra Vez' },
  { q: 'Aline Barros Ressuscita-me', esperado: 'Ressuscita' },
  { q: 'Fernandinho Uma Nova Historia', esperado: 'Nova Hist' },
  { q: 'Anitta Vai Malandra', esperado: 'Vai Malandra' },
  { q: 'Ludmilla Cheguei', esperado: 'Cheguei' },
  { q: 'Marilia Mendonca Infiel', esperado: 'Infiel' },
  { q: 'Jorge e Mateus Os Anjos Cantam', esperado: 'Anjos Cantam' },
  { q: 'Led Zeppelin Stairway to Heaven', esperado: 'Stairway to Heaven' },
  { q: 'Dave Brubeck Take Five', esperado: 'Take Five' },
  { q: 'Eric Clapton Layla', esperado: 'Layla' },
  // Variante NAO pedida: a consulta e limpa e o ranking deve preferir a versao
  // de estudio. A segunda tem "acoustic" NA CONSULTA — ali a variante foi
  // pedida, e recusar seria o defeito.
  { q: 'Oasis Wonderwall', esperado: 'Wonderwall' },
  { q: 'Radiohead Creep acoustic', esperado: 'Creep' },
  { q: 'Adele Easy On Me', esperado: 'Easy On Me' },
  { q: 'Sia Chandelier', esperado: 'Chandelier' },
];

function sorteia(n) {
  const copia = [...CORPUS];
  const escolhidos = [];
  while (escolhidos.length < n && copia.length) {
    escolhidos.push(copia.splice(Math.floor(Math.random() * copia.length), 1)[0]);
  }
  return escolhidos;
}

const normalizar = (t) => String(t ?? '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/['\u2019\u00b4`]/g, '')
  .toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, ' ').trim();

async function buscar(consulta) {
  const url = `${BASE}/api/music-search?q=${encodeURIComponent(consulta)}&category=all&limit=10`;
  const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

/** Posicao (1-based) do primeiro item que casa o titulo esperado, ou -1. */
function posicaoDoCerto(itens, esperado) {
  const alvo = normalizar(esperado);
  const i = (itens ?? []).findIndex((it) => normalizar(it.name).includes(alvo) || alvo.includes(normalizar(it.name)));
  return i < 0 ? -1 : i + 1;
}

/** A fonte do item escolhido entrega faixa completa? Consulta /api/providers. */
async function escopoDeProvedores() {
  const r = await fetch(`${BASE}/api/providers`, { signal: AbortSignal.timeout(20000) });
  const { providers } = await r.json();
  const mapa = new Map();
  for (const p of providers) mapa.set(p.id, p);
  return mapa;
}

/**
 * RESOLVE a faixa pelo mesmo caminho do player e mede o AUDIO de verdade.
 *
 * ===========================================================================
 * POR QUE ISTO SUBSTITUIU A MEDICAO ANTERIOR
 * ===========================================================================
 * A primeira versao desta sonda classificava o item pelo `audioScope` da
 * TABELA DE PROVEDORES. Com isso, 10 de 14 faixas apareceram como "previa":
 *
 *     The Weeknd Blinding Lights   fonte=deezer   escopo=preview
 *
 * **Era FALSO.** O item do Deezer nao carrega o audio de 30 s. Ele carrega:
 *
 *     streamUrl    : resolve:USUG11904206    <- o ISRC
 *     playbackType : youtube-resolve          <- vai buscar fonte COMPLETA
 *
 * O Deezer entra como CATALOGO (nome, artista, ISRC, duracao) e o audio e
 * resolvido em outra fonte, completa. E o ADR-003 funcionando.
 *
 * Medir a tabela em vez do ITEM foi o erro. Esta versao segue o
 * `playbackType` real e consulta a URL de audio para ver o que ela entrega.
 */
async function resolverEMedir(item) {
  const info = { tipo: item?.playbackType ?? 'audio', resolvido: null, bytes: 0, mime: '', http: 0 };

  // Catalogo que precisa resolver: segue o caminho do player.
  if (item?.playbackType === 'youtube-resolve') {
    const p = new URLSearchParams({
      title: item.name ?? '', artist: item.creator ?? '',
      isrc: item.isrc ?? '', catalogSource: item.catalogSource ?? item.source ?? '',
      durationSeconds: String(item.durationSeconds ?? 0),
    });
    const r = await fetch(`${BASE}/api/music-resolve?${p}`, { signal: AbortSignal.timeout(90000) });
    info.http = r.status;
    if (!r.ok) { info.erro = 'resolve HTTP ' + r.status; return info; }
    const dados = await r.json();
    info.resolvido = dados.item ?? null;
    info.tipo = info.resolvido?.playbackType ?? 'audio';
    info.fonte = info.resolvido?.playbackSource ?? info.resolvido?.source ?? '(nenhuma)';
    info.escopo = info.resolvido?.playbackScope ?? 'full';
    info.truncatedAt = info.resolvido?.truncatedAt ?? 0;
    info.previewSeconds = info.resolvido?.previewSeconds ?? 0;
  } else {
    info.fonte = item?.source ?? '(nenhuma)';
    info.escopo = item?.playbackScope ?? 'full';
    info.truncatedAt = item?.truncatedAt ?? 0;
    info.previewSeconds = item?.previewSeconds ?? 0;
  }

  // Baixa os PRIMEIROS bytes para provar que o audio existe e responde.
  const alvo = urlDeAudioDe(info.resolvido ?? item);
  if (!alvo) { info.erro = 'sem URL de audio'; return info; }
  try {
    const r = await fetch(alvo, { headers: { range: 'bytes=0-262143' }, signal: AbortSignal.timeout(60000) });
    info.httpAudio = r.status;
    info.mime = r.headers.get('content-type') ?? '';
    info.bytes = (await r.arrayBuffer()).byteLength;
    info.contentLength = Number(r.headers.get('content-length') ?? 0);
  } catch (erro) {
    info.erro = 'audio: ' + (erro?.message ?? erro);
  }
  return info;
}

/** Reproduz a traducao de `streamUrl` que o player faz antes de tocar. */
function urlDeAudioDe(item) {
  const s = String(item?.streamUrl ?? '');
  if (!s) return null;
  if (s.startsWith('ytmusic:')) return `${BASE}/api/ytmusic-stream?videoId=${encodeURIComponent(s.slice(8))}`;
  if (s.startsWith('soundcloud:')) return `${BASE}/api/soundcloud-stream?trackId=${encodeURIComponent(s.slice(11))}`;
  if (s.startsWith('bandcamp:')) {
    const [banda, faixa] = s.slice(9).split(':');
    return `${BASE}/api/bandcamp-stream?bandId=${encodeURIComponent(banda)}&trackId=${encodeURIComponent(faixa)}`;
  }
  if (s.startsWith('audius:')) return `${BASE}/api/music-stream/audius?trackId=${encodeURIComponent(s.slice(7))}`;
  if (s.startsWith('http')) return s;
  return null;
}

console.log('='.repeat(94));
console.log(`TESTE COM MUSICAS ALEATORIAS — ${QUANTIDADE} consultas sorteadas`);
console.log(`servidor: ${BASE}`);
console.log('='.repeat(94));
console.log();

const escopos = await escopoDeProvedores();
const escolhidas = sorteia(QUANTIDADE);

const resultados = [];

for (const caso of escolhidas) {
  const linha = { consulta: caso.q, esperado: caso.esperado };
  try {
    const t0 = Date.now();
    const dados = await buscar(caso.q);
    linha.ms = Date.now() - t0;
    linha.total = dados.items?.length ?? 0;
    linha.posicao = posicaoDoCerto(dados.items, caso.esperado);

    const primeiro = dados.items?.[0];
    linha.fonteCatalogo = primeiro?.source ?? '(nenhuma)';

    // A FAIXA CERTA e resolvida e medida de verdade — nao classificada por tabela.
    const certo = linha.posicao > 0 ? dados.items[linha.posicao - 1] : null;
    if (certo) {
      const m = await resolverEMedir(certo);
      Object.assign(linha, {
        tipo: m.tipo, fonteDoCerto: m.fonte ?? '(nenhuma)', escopoDoCerto: m.escopo ?? '?',
        bytes: m.bytes, mime: m.mime, httpAudio: m.httpAudio,
        truncatedAt: m.truncatedAt, previewSeconds: m.previewSeconds, erroResolve: m.erro ?? null,
      });
    } else {
      linha.fonteDoCerto = '(sem resultado)';
      linha.escopoDoCerto = '(sem resultado)';
    }
  } catch (erro) {
    linha.erro = erro?.message ?? String(erro);
  }
  resultados.push(linha);

  const marcaPos = linha.posicao === 1 ? 'ok ' : linha.posicao > 0 ? `${linha.posicao}o ` : 'XX ';
  // O veredito por caso segue os MESMOS quatro portoes do placar. Antes ele
  // lia o escopo declarado, e por isso "Led Zeppelin" apareceu como "completa"
  // tendo entregue 50 bytes de JSON com HTTP 502.
  const veredito = linha.erroResolve ? 'ERRO'
    : (linha.bytes ?? 0) === 0 ? 'sem bytes'
      : !(Number(linha.httpAudio) >= 200 && Number(linha.httpAudio) < 300) ? `HTTP ${linha.httpAudio}`
        : !/^audio\//i.test(String(linha.mime ?? '')) ? 'nao-audio'
          : linha.escopoDoCerto === 'preview' ? 'PREVIA'
            : linha.escopoDoCerto === 'full' ? 'completa'
              : linha.escopoDoCerto ?? '?';
  console.log(
    `${marcaPos.padEnd(4)} ${String(caso.q).slice(0, 34).padEnd(36)} ` +
    `pos=${String(linha.posicao).padStart(2)}  ` +
    `${String(linha.fonteDoCerto).slice(0, 14).padEnd(15)} ` +
    `${String(veredito).padEnd(9)} ` +
    `${String(linha.bytes ? Math.round(linha.bytes / 1024) + 'KB' : '-').padStart(7)} ` +
    `${String(linha.ms ?? '').padStart(5)}ms` +
    (linha.erroResolve ? '  ' + linha.erroResolve : '')
  );
}

// ---------------------------------------------------------------------------
// PLACAR
// ---------------------------------------------------------------------------
const validas = resultados.filter((r) => !r.erro);
const noTopo = validas.filter((r) => r.posicao === 1).length;
const ate3 = validas.filter((r) => r.posicao > 0 && r.posicao <= 3).length;
const achadas = validas.filter((r) => r.posicao > 0).length;
const semResultado = validas.filter((r) => r.posicao === -1).length;

// ===========================================================================
// O AUDIO TEM DE SER AUDIO — declarar nao e entregar
// ===========================================================================
// A primeira versao contava `bytes > 0` como "tem audio". MEDIDO em 20/10, isso
// deixou passar:
//
//     Led Zeppelin Stairway to Heaven
//     escopoDoCerto : soundcloud -> "full"      (DECLARA faixa completa)
//     httpAudio     : 502                       (ENTREGA erro de servidor)
//     bytes         : 50
//     mime          : application/json          (NAO E AUDIO)
//
// Cinquenta bytes de JSON de erro contavam como "audio entregue", e `full`
// declarado contava como "completa". O caso apareceu no placar como SUCESSO.
//
// O mesmo padrao foi medido de forma independente na cascata InnerTube, no
// mesmo dia: IOS e ANDROID declaram 3.350.747 B e devolvem HTTP 403. **Duas
// ocorrencias do mesmo modo de falha** — e a licao e a mesma: o escopo que o
// provedor DECLARA nao e evidencia de que ele ENTREGA.
//
// Agora um item so conta como audio quando passa por QUATRO portoes, e o
// escopo declarado e o ULTIMO — confirmacao, nunca prova.
const ehAudioDeVerdade = (r) =>
  Number(r.httpAudio) >= 200 && Number(r.httpAudio) < 300   // 1. HTTP 2xx
  && (r.bytes ?? 0) > 1024                                  // 2. bytes, nao um JSON de erro
  && /^audio\//i.test(String(r.mime ?? ''));                // 3. content-type de audio

const comAudio = validas.filter(ehAudioDeVerdade).length;
const comAudioDeclarado = validas.filter((r) => r.bytes > 0).length;

// "Completa" exige as quatro condicoes: audio de verdade E escopo full E sem
// truncamento. A ordem importa — o portao de bytes vem antes do escopo.
const completas = validas.filter((r) =>
  ehAudioDeVerdade(r) && r.escopoDoCerto === 'full' && !(r.truncatedAt > 0)
).length;
const previas = validas.filter((r) => ehAudioDeVerdade(r) && r.escopoDoCerto === 'preview').length;
const truncadas = validas.filter((r) => ehAudioDeVerdade(r) && (r.truncatedAt ?? 0) > 0).length;
const errosDeAudio = validas.filter((r) => r.erroResolve).length;
// Itens que DECLARARAM audio mas nao entregaram — a categoria que a versao
// anterior escondia dentro de "tem audio".
const declarouENaoEntregou = validas.filter((r) => r.bytes > 0 && !ehAudioDeVerdade(r));
const tempos = validas.map((r) => r.ms).filter(Boolean).sort((a, b) => a - b);
const totalBytes = validas.reduce((s, r) => s + (r.bytes ?? 0), 0);

console.log();
console.log('='.repeat(94));
console.log('PLACAR');
console.log('='.repeat(94));
console.log();
console.log(`  consultas              : ${resultados.length} (${validas.length} sem erro)`);
console.log(`  faixa certa em 1o      : ${noTopo}/${validas.length}`);
console.log(`  faixa certa ate 3o     : ${ate3}/${validas.length}`);
console.log(`  faixa certa achada     : ${achadas}/${validas.length}`);
console.log(`  nao achada             : ${semResultado}`);
console.log();
console.log(`  --- REGRA DO ADR-003 (a que importa) ---`);
console.log(`  resolveram e BAIXARAM  : ${comAudio}/${validas.length}`);
console.log(`  faixa COMPLETA         : ${completas}/${validas.length}`);
console.log(`  previa                 : ${previas}   <-- violaria o ADR-003`);
console.log(`  truncada               : ${truncadas}   <-- violaria o ADR-003`);
console.log(`  erro ao resolver/baixar: ${errosDeAudio}`);
console.log(`  DECLAROU e nao entregou: ${declarouENaoEntregou.length}   <-- a categoria que a versao antiga escondia`);
console.log(`  bytes medidos          : ${(totalBytes / 1048576).toFixed(1)} MB no total`);
console.log();
if (comAudioDeclarado !== comAudio) {
  console.log(`  NOTA: ${comAudioDeclarado} itens responderam bytes, mas so ${comAudio} entregaram AUDIO.`);
  console.log('        A diferenca sao corpos de erro com bytes > 0 — ver a lista abaixo.');
  console.log();
}
if (tempos.length) {
  const meio = tempos[Math.floor(tempos.length / 2)];
  console.log(`  tempo de busca         : mediana ${meio} ms | min ${tempos[0]} | max ${tempos[tempos.length - 1]}`);
}

console.log();
const problemas = validas.filter((r) =>
  r.erroResolve                              // nao resolveu
  || r.bytes === 0                           // nao entregou byte nenhum
  || !ehAudioDeVerdade(r)                    // entregou algo que NAO e audio
  || r.escopoDoCerto === 'preview'           // previa: viola o ADR-003
  || (r.truncatedAt ?? 0) > 0                // truncada: viola o ADR-003
);
if (problemas.length) {
  console.log('  CASOS QUE VIOLAM A REGRA (ou nao puderam ser medidos):');
  for (const p of problemas) {
    const motivo = p.erroResolve ? `ERRO=${p.erroResolve}`
      : p.bytes === 0 ? 'nao entregou bytes'
      : !ehAudioDeVerdade(p) ? `declarou "${p.escopoDoCerto}" mas entregou HTTP ${p.httpAudio} ${String(p.mime).slice(0, 30)}`
      : p.escopoDoCerto === 'preview' ? `PREVIA de ${p.previewSeconds}s`
      : `TRUNCADA em ${p.truncatedAt}`;
    console.log(`    "${p.consulta}"`);
    console.log(`        posicao=${p.posicao} fonte=${p.fonteDoCerto} bytes=${p.bytes ?? 0} -> ${motivo}`);
  }
} else {
  console.log('  TODAS as consultas acharam a faixa e BAIXARAM audio completo.');
}

// Salva a evidencia para o cofre.
const destino = join(AQUI, 'musicas-aleatorias-resultado.json');
writeFileSync(destino, JSON.stringify({
  quando: new Date().toISOString(),
  total: resultados.length,
  placar: {
    noTopo, ate3, achadas, semResultado,
    comAudio, comAudioDeclarado, completas, previas, truncadas, errosDeAudio,
    declarouENaoEntregou: declarouENaoEntregou.length,
    totalBytes,
    medianaMs: tempos[Math.floor(tempos.length / 2)] ?? null,
  },
  resultados,
}, null, 2), 'utf8');

console.log();
console.log('  evidencia salva em: sondas/musicas-aleatorias-resultado.json');
console.log();
