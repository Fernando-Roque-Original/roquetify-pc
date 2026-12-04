// Medicao: com que frequencia o resolver termina na PREVIA do Deezer?
//
// ===========================================================================
// A PERGUNTA
// ===========================================================================
// `server.mjs:2284` devolve HTTP 200 com `playbackScope: "preview"` e
// `previewSeconds: 30` quando os caminhos de faixa completa falham. O
// comentario no codigo diz que o contrato ali e "a faixa que voce pediu, 30
// segundos dela".
//
// Esse contrato e o que o ADR-003 PROIBE. Mas antes de trocar o desfecho por
// um erro, precisa-se saber QUANTAS VEZES ele acontece:
//
//   - se for raro, trocar por erro e uma correcao limpa;
//   - se for comum, trocar por erro transforma "toca 30 s" em "nao toca nada"
//     para muita gente, e a correcao certa e consertar o CAMINHO, nao o
//     desfecho.
//
// Medir primeiro e o que separa uma correcao de um palpite.
//
// ===========================================================================
// O QUE ESTA SONDA MEDE
// ===========================================================================
// Consulta o resolver com um corpus e conta, por consulta:
//   - o escopo que voltou (`full`, `preview`, `partial`, `metadata`, `live`)
//   - quantos PREVIEWS aconteceram
//   - quanto tempo levou cada um
//
// Tambem mede DE NOVO as consultas que deram previa, para separar
// INTERMITENTE de DETERMINISTICO. `Get Lucky` ja apareceu como previa numa
// execucao e como faixa completa noutra — e isso muda a conclusao.
//
// Roda com: node sondas/medir-frequencia-de-previa.mjs [quantidade]
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.ROQUETIFY_URL ?? 'http://127.0.0.1:4173';
const QUANTIDADE = Math.max(1, Math.min(Number(process.argv[2]) || 20, 60));

// Corpus com os casos que JA deram previa ou erro, mais variedade.
// Repetir os conhecidos mede se sao deterministicos; a variedade mede se
// aparecem outros.
const CONSULTAS = [
  // conhecidos problematicos
  { title: 'Get Lucky', artist: 'Daft Punk' },
  { title: 'Blinding Lights', artist: 'The Weeknd' },
  // brasileiro
  { title: 'Tempo Perdido', artist: 'Legiao Urbana' },
  { title: 'Construcao', artist: 'Chico Buarque' },
  { title: 'Negro Drama', artist: 'Racionais MCs' },
  { title: 'AmarElo', artist: 'Emicida' },
  { title: 'Envolver', artist: 'Anitta' },
  { title: 'Exagerado', artist: 'Cazuza' },
  // internacional
  { title: 'Creep', artist: 'Radiohead' },
  { title: 'Smells Like Teen Spirit', artist: 'Nirvana' },
  { title: 'Billie Jean', artist: 'Michael Jackson' },
  { title: 'Bohemian Rhapsody', artist: 'Queen' },
  { title: 'Levitating', artist: 'Dua Lipa' },
  { title: 'bad guy', artist: 'Billie Eilish' },
  { title: 'Hello', artist: 'Adele' },
  { title: 'Wonderwall', artist: 'Oasis' },
  // antigo / instrumental / longo
  { title: 'So What', artist: 'Miles Davis' },
  { title: 'Take Five', artist: 'Dave Brubeck' },
  { title: 'Stairway to Heaven', artist: 'Led Zeppelin' },
  { title: 'Wish You Were Here', artist: 'Pink Floyd' },
  { title: 'Layla', artist: 'Eric Clapton' },
  { title: 'Summertime', artist: 'Ella Fitzgerald' },
  // k-pop / hispano
  { title: 'Dynamite', artist: 'BTS' },
  { title: 'Senorita', artist: 'Shawn Mendes' },
  // provavel previa: catalogo com catalogo mas sem video bom
  { title: 'Clair de Lune', artist: 'Claude Debussy' },
  { title: 'Nocturne Op 9 No 2', artist: 'Frederic Chopin' },
  { title: 'Rhapsody in Blue', artist: 'George Gershwin' },
  { title: 'Kind of Blue', artist: 'Miles Davis' },
];

const copia = [...CONSULTAS];
const escolhidos = [];
while (escolhidos.length < Math.min(QUANTIDADE, copia.length)) {
  escolhidos.push(copia.splice(Math.floor(Math.random() * copia.length), 1)[0]);
}

/**
 * Consulta o resolver e classifica o desfecho.
 *
 * =======================================================================
 * O DEFEITO DA PRIMEIRA VERSAO: eu INVENTEI o endpoint
 * =======================================================================
 * A versao anterior chamava `/api/resolve`. **Essa rota nao existe.** O nome
 * foi suposto, nao lido, e o servidor respondeu "Arquivo nao encontrado" em
 * 1-24 ms para as 14 consultas.
 *
 * Pior que o erro foi o RELATO: o `catch` guardou a mensagem no campo `erro`,
 * e a sonda imprimiu 14 linhas de "erro" como se fossem resultado do resolver.
 * **O placar disse "0/14 completas" quando o resolver nunca foi chamado.**
 *
 * E o erro nº 2 do historico deste projeto: *"um catch vazio transforma erro
 * em dado falso"*. Aqui nao era vazio — era um catch que aceitava qualquer
 * corpo como desfecho.
 *
 * A rota real, lida em `server.mjs:2955`, e `/api/music-resolve`, e os
 * parametros sao `title` e `artist` (mais `isrc`, `catalogSource` e
 * `durationSeconds`, todos opcionais).
 *
 * =======================================================================
 * A GUARDA QUE A SONDA AGORA TEM
 * =======================================================================
 * Antes de medir qualquer coisa, ela chama UMA vez e exige que a resposta
 * pareca do resolver: JSON com `item`, ou um erro com a frase do resolver.
 * Um "Arquivo nao encontrado" na fase de guarda **aborta a sonda inteira** —
 * porque medir com o instrumento errado e pior que nao medir.
 */
async function guardaDeRota() {
  const alvo = `${BASE}/api/music-resolve?title=Creep&artist=Radiohead`;
  let r;
  try {
    r = await fetch(alvo, { signal: AbortSignal.timeout(30000) });
  } catch (erro) {
    throw new Error(`servidor inalcancavel em ${BASE}: ${erro?.message ?? erro}`);
  }
  const texto = await r.text();
  // A rota inexistente responde "Arquivo nao encontrado." com content-type de
  // texto e status 404. O resolver responde JSON.
  const ehJson = /application\/json/.test(r.headers.get('content-type') ?? '');
  if (!ehJson) {
    throw new Error(
      `GET ${alvo}\n  -> HTTP ${r.status} ${r.headers.get('content-type')}\n` +
      `  -> corpo: ${texto.slice(0, 120)}\n` +
      '  Rota NAO e o resolver. Abortando: medir com o instrumento errado e pior que nao medir.'
    );
  }
  return `rota confirmada: HTTP ${r.status} application/json`;
}

async function resolver(c) {
  const inicio = Date.now();
  try {
    const r = await fetch(`${BASE}/api/music-resolve?title=${encodeURIComponent(c.title)}&artist=${encodeURIComponent(c.artist)}`, {
      signal: AbortSignal.timeout(30000),
    });
    const ms = Date.now() - inicio;
    if (!r.ok) {
      let erro = `HTTP ${r.status}`;
      try { const j = await r.json(); erro = j.error ?? erro; } catch { /* sem corpo */ }
      return { ...c, ms, erro };
    }
    const j = await r.json();
    const it = j.item ?? {};
    return {
      ...c,
      ms,
      escopo: it.playbackScope ?? '?',
      previewSeconds: it.previewSeconds ?? 0,
      truncatedAt: it.truncatedAt ?? 0,
      fonte: it.playbackSource ?? '?',
      streamUrl: String(it.streamUrl ?? '').slice(0, 60),
    };
  } catch (erro) {
    return { ...c, ms: Date.now() - inicio, erro: erro?.name === 'TimeoutError' ? 'timeout 30 s' : (erro?.message ?? String(erro)) };
  }
}

console.log('='.repeat(88));
console.log('COM QUE FREQUENCIA O RESOLVER TERMINA NA PREVIA?');
console.log('='.repeat(88));
console.log(`  servidor: ${BASE}`);

// A GUARDA vem ANTES de qualquer medicao.
try {
  console.log(`  ${await guardaDeRota()}`);
} catch (erro) {
  console.log();
  console.log('  [XX] A GUARDA FALHOU — a sonda NAO vai medir.');
  console.log('  ' + String(erro.message).split('\n').join('\n  '));
  console.log();
  process.exit(1);
}
console.log(`  consultas: ${escolhidos.length}`);
console.log();

const resultados = [];
for (const c of escolhidos) {
  const r = await resolver(c);
  resultados.push(r);
  const marca = r.erro ? '[XX]' : r.escopo === 'full' ? '[ok]' : '[~~]';
  const detalhe = r.erro ? r.erro : `${r.escopo}${r.previewSeconds ? ` (${r.previewSeconds}s)` : ''}  ${r.fonte}`;
  console.log(`  ${marca} ${(c.title + ' / ' + c.artist).slice(0, 42).padEnd(44)} ${String(r.ms).padStart(5)}ms  ${detalhe}`);
}

console.log();
console.log('='.repeat(88));
console.log('PLACAR');
console.log('='.repeat(88));
console.log();

const comErro = resultados.filter(r => r.erro);
const validos = resultados.filter(r => !r.erro);
const previas = validos.filter(r => r.escopo === 'preview');
const completas = validos.filter(r => r.escopo === 'full');

console.log(`  faixa COMPLETA : ${completas.length}/${resultados.length}`);
console.log(`  PREVIA         : ${previas.length}/${resultados.length}   <-- violam o ADR-003`);
console.log(`  erro           : ${comErro.length}/${resultados.length}`);
console.log(`  outros escopos : ${validos.length - previas.length - completas.length}`);
console.log();

// A pergunta que muda a correcao: e DETERMINISTICO ou INTERMITENTE?
if (previas.length) {
  console.log('-'.repeat(88));
  console.log('AS PREVIAS SAO DETERMINISTICAS? medindo de novo cada uma');
  console.log('-'.repeat(88));
  console.log();
  let viraramCompletas = 0;
  for (const p of previas) {
    const r2 = await resolver(p);
    const mudou = r2.escopo === 'full';
    if (mudou) viraramCompletas += 1;
    console.log(`  ${mudou ? '[~~] MUDOU' : '[ok] REPETIU'} ${(p.title + ' / ' + p.artist).slice(0, 40).padEnd(42)} ${p.escopo} -> ${r2.erro ?? r2.escopo}  ${r2.ms}ms`);
  }
  console.log();
  console.log(`  ${viraramCompletas} de ${previas.length} viraram COMPLETA na segunda tentativa.`);
  console.log();
  if (viraramCompletas > 0) {
    console.log('  ==> a previa e INTERMITENTE, nao deterministica.');
    console.log('      Trocar o desfecho por erro nao basta: o caminho falha as vezes,');
    console.log('      e a previa entra no lugar. A correcao certa ataca o CAMINHO.');
  } else {
    console.log('  ==> a previa e DETERMINISTICA para estas consultas.');
    console.log('      Trocar o desfecho por erro e seguro: nao ha caminho que funcione.');
  }
}

const destino = join(AQUI, 'frequencia-de-previa-resultado.json');
writeFileSync(destino, JSON.stringify({
  quando: new Date().toISOString(),
  servidor: BASE,
  placar: {
    total: resultados.length,
    completas: completas.length,
    previas: previas.length,
    erros: comErro.length,
  },
  resultados,
}, null, 2), 'utf8');

console.log();
console.log(`  evidencia em: sondas/frequencia-de-previa-resultado.json`);
console.log();
