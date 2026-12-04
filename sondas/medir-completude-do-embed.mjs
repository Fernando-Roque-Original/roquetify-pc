// Medicao: a trackList do embed e COMPLETA? o que a estrutura declara?
//
// ===========================================================================
// A PERGUNTA
// ===========================================================================
// O `__NEXT_DATA__` do embed publico entrega
// `props.pageProps.state.data.entity.trackList = [array de 50]`.
//
// **50 e um numero redondo, e numero redondo e suspeito.** Pode ser:
//   (a) a playlist tem exatamente 50 faixas; ou
//   (b) o embed CORTA em 50, e a playlist tem mais.
//
// As duas produzem uma lista plausivel. **Sem uma contagem declarada, o app nao
// distingue uma da outra** — e o P0 proibe "importar parcial silenciosamente".
//
// ===========================================================================
// O QUE ESTA SONDA PROCURA
// ===========================================================================
// Qualquer campo IRMAO de `trackList` que declare um total: `totalCount`,
// `trackCount`, ou mesmo o tamanho em outro lugar. E compara com o tamanho real
// do array.
//
// **E testa varias playlists de tamanhos diferentes** — porque se o numero 50
// aparecer tambem numa playlist que sabidamente tem 100, ele e um CORTE, nao um
// total.
//
// Roda com: node sondas/medir-completude-do-embed.mjs
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Playlists de tamanhos diferentes, todas publicas e estaveis.
const ALVOS = [
  { id: '37i9dQZF1DXcBWIGoYBM5M', nome: "Today's Top Hits", esperado: '~50' },
  { id: '37i9dQZF1DX0XUsuxWHRQd', nome: 'RapCaviar', esperado: '~50' },
  { id: '37i9dQZF1DWXRqgorJj26U', nome: 'Rock Classics', esperado: '~100+ (candidata a corte)' },
  { id: '37i9dQZF1DX4JAvHpjipBk', nome: 'New Music Friday', esperado: '~100 (candidata a corte)' },
];

async function embedDe(id) {
  const r = await fetch(`https://open.spotify.com/embed/playlist/${id}`, {
    headers: { 'user-agent': UA, accept: 'text/html' },
    signal: AbortSignal.timeout(20000),
  });
  const html = await r.text();
  const m = html.match(/<script[^>]+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
  if (!m) return { erro: 'sem __NEXT_DATA__' };
  let json;
  try { json = JSON.parse(m[1]); } catch (e) { return { erro: 'JSON invalido: ' + e.message }; }
  return { json, html };
}

/** Acha o `entity` da playlist no JSON, sem depender do caminho exato. */
function acharEntity(obj, d = 0) {
  if (d > 8 || !obj || typeof obj !== 'object') return null;
  if (obj.trackList && Array.isArray(obj.trackList)) return obj;
  for (const v of Object.values(obj)) {
    const achou = acharEntity(v, d + 1);
    if (achou) return achou;
  }
  return null;
}

console.log('='.repeat(88));
console.log('A trackList DO EMBED E COMPLETA?');
console.log('='.repeat(88));
console.log();

const linhas = [];

for (const alvo of ALVOS) {
  console.log('-'.repeat(88));
  console.log(`${alvo.nome}   (esperado: ${alvo.esperado})`);
  console.log('-'.repeat(88));

  let r;
  try { r = await embedDe(alvo.id); }
  catch (erro) { console.log(`  FALHA: ${erro?.message ?? erro}`); console.log(); continue; }
  if (r.erro) { console.log(`  FALHA: ${r.erro}`); console.log(); continue; }

  const ent = acharEntity(r.json);
  if (!ent) { console.log('  nao achei trackList'); console.log(); continue; }

  const n = ent.trackList.length;
  console.log(`  trackList tem ${n} itens`);

  // CAMPOS IRMAOS que possam declarar o total.
  const irmaos = Object.entries(ent)
    .filter(([k]) => k !== 'trackList')
    .map(([k, v]) => {
      const s = v && typeof v === 'object' ? (Array.isArray(v) ? `[array de ${v.length}]` : '[objeto]') : String(v);
      return `${k} = ${s.length > 50 ? s.slice(0, 47) + '...' : s}`;
    });
  console.log(`  campos irmaos de trackList (${irmaos.length}):`);
  for (const i of irmaos.slice(0, 14)) console.log(`    ${i}`);

  // ALGUM deles parece contagem?
  const suspeitos = Object.entries(ent)
    .filter(([k, v]) => typeof v === 'number' && /(total|count|number)/i.test(k));
  if (suspeitos.length) {
    console.log(`  CAMPOS DE CONTAGEM: ${suspeitos.map(([k, v]) => `${k}=${v}`).join('  ')}`);
  } else {
    console.log('  NENHUM campo de contagem declarado');
  }

  // A assinatura que denuncia CORTE: primeiro e ultimo item, para ver se a
  // lista termina de forma plausivel ou corta no meio.
  const primeiro = ent.trackList[0];
  const ultimo = ent.trackList[n - 1];
  const nome = (t) => t?.title ?? t?.name ?? t?.track?.name ?? JSON.stringify(t).slice(0, 40);
  console.log(`  primeiro: ${String(nome(primeiro)).slice(0, 50)}`);
  console.log(`  ultimo  : ${String(nome(ultimo)).slice(0, 50)}`);

  linhas.push({ nome: alvo.nome, n, temContagem: suspeitos.length > 0 });
  console.log();
}

console.log('='.repeat(88));
console.log('VEREDITO');
console.log('='.repeat(88));
console.log();

for (const l of linhas) {
  console.log(`  ${l.temContagem ? '[ok]' : '[--]'} ${l.nome.padEnd(24)} ${String(l.n).padStart(4)} itens na trackList`);
}

const todos50 = linhas.length > 1 && linhas.every(l => l.n === 50);
console.log();
if (todos50) {
  console.log('  ==> TODAS as playlists devolveram EXATAMENTE 50 itens,');
  console.log('      incluindo as que sabidamente tem mais que isso.');
  console.log('      Isso caracteriza CORTE em 50, nao total.');
  console.log();
  console.log('      Consequencia para o app: importar do embed publico entrega');
  console.log('      NO MAXIMO 50 faixas, e NAO HA contagem declarada para o app');
  console.log('      saber que cortou. E exatamente o "importar parcial em');
  console.log('      silencio" que o P0 proibe.');
  console.log();
  console.log('      LIMITE REGISTRADO. A alternativa conforme o P0 e: importar o');
  console.log('      que vier E MARCAR a completude como desconhecida, nunca');
  console.log('      substituir a lista existente como se fosse integral.');
} else {
  console.log('  ==> os tamanhos VARIAM entre playlists, entao nao ha corte fixo.');
  console.log('      Mas sem campo de contagem, ainda nao ha como PROVAR completude.');
}
console.log();
