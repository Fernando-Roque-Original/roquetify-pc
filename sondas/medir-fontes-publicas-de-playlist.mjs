// Medicao: quais fontes PUBLICAS entregam metadados de playlist do Spotify?
//
// ===========================================================================
// O QUE O P0 PEDE — e ele e especifico
// ===========================================================================
// `ROQUEFITY/03 - Gestao/Backlog.md`:
//
//   "P0 link sem chaves: investigar e PROVAR obtencao COMPLETA de metadados
//    publicos da playlist alvo, incluindo **contagem/ocorrencias/atualizacoes**.
//    Se nao for possivel no acesso permitido, REGISTRAR O LIMITE e propor
//    alternativa sem obrigar chave ou importar parcial silenciosamente."
//
// E a restricao de escopo:
//
//   "sem depender de chaves de terceiros, cookies extraidos ou API privada
//    contornada"
//
// ===========================================================================
// A PALAVRA QUE DECIDE: CONTAGEM
// ===========================================================================
// Importar faixas e uma coisa. **Saber se a lista esta COMPLETA e outra.**
//
// Sem uma contagem de referencia vinda de fora, o app nao tem como distinguir
// "a playlist tem 50 faixas e eu peguei as 50" de "a playlist tem 300 e eu
// peguei 50 porque a pagina cortou". As duas produzem uma lista plausivel.
//
// E o P0 proibe exatamente isso: **"importar parcial silenciosamente"**.
//
// ===========================================================================
// O QUE ESTA SONDA MEDE
// ===========================================================================
// Para cada fonte publica, ela registra QUAIS CAMPOS vieram — com atencao em
// qualquer coisa que pareca uma contagem: `tracks`, `total`, `track_count`,
// `num_tracks`, `total_tracks`.
//
// Nao raspa a lista de faixas: isso e o passo seguinte, e so faz sentido depois
// de saber se ha contagem para VALIDAR.
//
// Roda com: node sondas/medir-fontes-publicas-de-playlist.mjs
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Uma playlist de referencia. "Today's Top Hits" e grande, publica e estavel —
// se a fonte so devolver as primeiras faixas, a contagem denuncia.
const ALVO = {
  url: 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M',
  id: '37i9dQZF1DXcBWIGoYBM5M',
  nota: "Today's Top Hits (publica, grande)",
};

/** Coleta os nomes de campo de um objeto, recursivamente, com o valor curto. */
function camposDe(obj, prefixo = '', saida = {}, profundidade = 0) {
  if (profundidade > 4 || !obj || typeof obj !== 'object') return saida;
  for (const [k, v] of Object.entries(obj)) {
    const caminho = prefixo ? `${prefixo}.${k}` : k;
    if (v === null || v === undefined) continue;
    if (Array.isArray(v)) {
      saida[caminho] = `[array de ${v.length}]`;
      // Um array curto pode revelar a forma dos itens.
      if (v.length && typeof v[0] === 'object') camposDe(v[0], `${caminho}[0]`, saida, profundidade + 1);
    } else if (typeof v === 'object') {
      camposDe(v, caminho, saida, profundidade + 1);
    } else {
      const s = String(v);
      saida[caminho] = s.length > 60 ? s.slice(0, 57) + '...' : s;
    }
  }
  return saida;
}

/** Procura qualquer campo cujo nome sugira uma CONTAGEM. */
const PARECE_CONTAGEM = /(tracks?|total|count|num|size|length)/i;

async function medirFonte(nome, url, opcoes = {}) {
  console.log('-'.repeat(84));
  console.log(nome);
  console.log('-'.repeat(84));
  console.log(`  ${url}`);

  const inicio = Date.now();
  let r, texto;
  try {
    r = await fetch(url, {
      headers: { 'user-agent': UA, accept: opcoes.accept ?? 'application/json,text/html;q=0.9,*/*;q=0.8' },
      signal: AbortSignal.timeout(15000),
    });
    texto = await r.text();
  } catch (erro) {
    console.log(`  FALHA: ${erro?.name === 'TimeoutError' ? 'timeout 15 s' : (erro?.message ?? erro)}`);
    return { nome, erro: String(erro?.message ?? erro) };
  }
  const ms = Date.now() - inicio;
  const tipo = r.headers.get('content-type') ?? '';
  console.log(`  HTTP ${r.status}  ${tipo.split(';')[0]}  ${texto.length} chars  ${ms} ms`);

  let json = null;
  try { json = JSON.parse(texto); } catch { /* nao e JSON */ }

  if (!json) {
    console.log('  (nao e JSON — HTML ou texto)');
    console.log();
    return { nome, status: r.status, ms, tipo, json: false, chars: texto.length };
  }

  const campos = camposDe(json);
  const contagens = Object.entries(campos).filter(([k]) => PARECE_CONTAGEM.test(k));

  console.log(`  JSON com ${Object.keys(campos).length} campos`);
  if (contagens.length) {
    console.log('  CAMPOS QUE PARECEM CONTAGEM:');
    for (const [k, v] of contagens) console.log(`    ${k.padEnd(40)} ${v}`);
  } else {
    console.log('  NENHUM campo que pareca contagem');
  }
  console.log();

  return { nome, status: r.status, ms, tipo, json: true, campos, contagens: Object.fromEntries(contagens) };
}

console.log('='.repeat(84));
console.log('QUAIS FONTES PUBLICAS ENTREGAM METADADOS DE PLAYLIST?');
console.log('='.repeat(84));
console.log(`  alvo: ${ALVO.nota}`);
console.log(`  id  : ${ALVO.id}`);
console.log();

const resultados = [];
resultados.push(await medirFonte(
  '1. oEmbed da playlist (o que o app usa HOJE)',
  `https://open.spotify.com/oembed?url=${encodeURIComponent(ALVO.url)}`
));
resultados.push(await medirFonte(
  '2. Pagina publica da playlist (HTML)',
  ALVO.url,
  { accept: 'text/html' }
));
resultados.push(await medirFonte(
  '3. Endpoint de embed do Spotify',
  `https://open.spotify.com/embed/playlist/${ALVO.id}`
));
resultados.push(await medirFonte(
  '4. API publica do Deezer por ISRC da playlist (nao existe) — so para provar que nao ha',
  `https://api.deezer.com/playlist/${ALVO.id}`
));

console.log('='.repeat(84));
console.log('VEREDITO');
console.log('='.repeat(84));
console.log();

for (const r of resultados) {
  if (r.erro) { console.log(`  [XX] ${r.nome.padEnd(52)} erro`); continue; }
  const temContagem = r.contagens && Object.keys(r.contagens).length > 0;
  console.log(`  ${temContagem ? '[ok]' : '[--]'} ${r.nome.padEnd(52)} ${temContagem ? Object.entries(r.contagens).map(([k, v]) => `${k}=${v}`).join('  ') : 'sem contagem'}`);
}

console.log();
console.log('  LEITURA: sem uma fonte que declare a CONTAGEM, o app nao consegue');
console.log('  provar que a lista esta completa — e o P0 proibe importar parcial');
console.log('  em silencio. Se nenhuma fonte publica trouxer a contagem, o limite');
console.log('  fica REGISTRADO, e a alternativa e mostrar "completude desconhecida"');
console.log('  em vez de substituir a lista como se fosse integral.');
console.log();
