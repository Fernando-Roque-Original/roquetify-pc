// AS 2 FAIXAS QUE NAO RESOLVEM — a fonte nao tem, ou a consulta esta malformada?
//
// ===========================================================================
// O NUMERO: 98 de 100 resolvem `full`. Estas duas nao.
// ===========================================================================
//
//   90  DEIXA OS GAROTOS BRIGAR BEAT SÉRIE GOLD              -- Dj Cabide
//   92  Dick do Gramacho (Briga de Rua) - Remasterizado | 2020 -- DJ LEO KGUEY
//
// **As duas sao funk/beat brasileiro de DJ.** E as duas tem marcas:
//
//   - a 90 tem o nome TODO EM MAIUSCULAS
//   - a 92 tem um PIPE (` | `) no nome
//
// ===========================================================================
// O QUE ESTE SCRIPT FAZ — 8 variantes de consulta para cada uma
// ===========================================================================
// **Nao se adivinha qual e o problema. Testa-se cada suspeito:**
//
//   1. como o import monta HOJE
//   2. sem os sufixos de remaster/serie
//   3. com o nome normalizado (Title Case)
//   4. **com o pipe TROCADO** — pode ser lido como operador de busca
//   5. sem parenteses
//   6. so as 3 primeiras palavras
//   7. **com aspas** — forca a frase literal
//   8. sem o artista (so o titulo)
//
// **Se NENHUMA variante achar, a fonte nao tem — e a resposta honesta e
// "nao esta la".** Se UMA achar, a consulta estava malformada, e ha o que
// corrigir.
//
// Roda com: node sondas/medir-as-duas-que-faltam.mjs
const BASE = 'http://127.0.0.1:4173';

const ALVOS = [
  { nome: 'DEIXA OS GAROTOS BRIGAR BEAT SÉRIE GOLD', creator: 'Dj Cabide', dur: 184 },
  { nome: 'Dick do Gramacho (Briga de Rua) - Remasterizado | 2020', creator: 'DJ LEO KGUEY', dur: 128 },
];

/** Tira sufixos de remaster, serie, edicao — o que o YouTube costuma nao ter. */
function semSufixos(t) {
  return String(t)
    .replace(/\s*[-–]\s*(?:remaster\w*|remasterizado|série|serie)\b.*$/gi, '')
    .replace(/\s*[|]\s*\d{4}\s*$/g, '')
    .replace(/\s*\b(?:série|serie)\s+gold\b/gi, '')
    .replace(/\s*[([][^)\]]*[)\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Title Case: "DEIXA OS GAROTOS" -> "Deixa Os Garotos". */
function titleCase(t) {
  return String(t).toLowerCase().replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase());
}

const variantes = (nome, creator) => [
  { rotulo: '1. como o import monta', titulo: nome, artista: creator },
  { rotulo: '2. sem sufixos', titulo: semSufixos(nome), artista: creator },
  { rotulo: '3. sem sufixos + Title Case', titulo: titleCase(semSufixos(nome)), artista: creator },
  { rotulo: '4. PIPE trocado por hifen', titulo: nome.replace(/\s*\|\s*/g, ' - '), artista: creator },
  { rotulo: '5. sem parenteses', titulo: nome.replace(/\s*[([][^)\]]*[)\]]/g, '').trim(), artista: creator },
  { rotulo: '6. so as 3 primeiras palavras', titulo: nome.split(/\s+/).slice(0, 3).join(' '), artista: creator },
  { rotulo: '7. com aspas (frase literal)', titulo: `"${semSufixos(nome)}"`, artista: creator },
  { rotulo: '8. so o titulo, sem artista', titulo: semSufixos(nome), artista: '' },
];

console.log('='.repeat(92));
console.log('AS 2 FAIXAS QUE NAO RESOLVEM — a fonte nao tem, ou a consulta erra?');
console.log('='.repeat(92));
console.log();

for (const alvo of ALVOS) {
  console.log('-'.repeat(92));
  console.log(`"${alvo.nome}"`);
  console.log(`  artista: ${alvo.creator}   duracao: ${alvo.dur}s`);
  console.log('-'.repeat(92));

  let algumaAchou = false;

  for (const v of variantes(alvo.nome, alvo.creator)) {
    const url = new URL(`${BASE}/api/music-resolve`);
    url.searchParams.set('title', v.titulo);
    url.searchParams.set('artist', v.artista);
    url.searchParams.set('durationSeconds', String(alvo.dur));

    const t0 = Date.now();
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      const j = await r.json();
      const item = j?.item;
      const ms = Date.now() - t0;
      const escopo = item?.playbackScope ?? 'NENHUM';
      if (escopo === 'full') algumaAchou = true;

      const marca = escopo === 'full' ? ' ok ' : (escopo === 'preview' ? ' PRV' : '  X ');
      console.log(`  [${marca}] ${String(escopo).padEnd(8)} ${String(ms).padStart(5)}ms  ${v.rotulo}`);
      console.log(`         pedido: "${v.titulo}" / "${v.artista}"`);
      if (item) console.log(`         achou : "${item.name}" — ${item.creator}  (${item.durationSeconds}s)`);
    } catch (erro) {
      console.log(`  [ XX ] ERRO  ${v.rotulo}: ${erro.message}`);
    }
    await new Promise((x) => setTimeout(x, 200));
  }

  console.log();
  console.log(algumaAchou
    ? '  >>> ALGUMA VARIANTE ACHOU — a consulta estava malformada, ha o que corrigir.'
    : '  >>> NENHUMA VARIANTE ACHOU — a fonte NAO TEM esta faixa por este caminho.');
  console.log();
}
