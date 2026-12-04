// O embed publico do Spotify permite PAGINAR?
//
// ===========================================================================
// A PERGUNTA — e de onde ela veio
// ===========================================================================
// O Jockie Music tem a opcao `--page` no comando `p`:
//
//     --page  Select which page you want to load for a Spotify playlist
//
// **Essa opcao so existe se a playlist VEM EM PAGINAS.** E o numero medido hoje
// no Roquetify e **100** — o mesmo `EMBED_LIMIT = 100` que o `tarang` (GPL-3.0)
// tem como constante NOMEADA (`spotify.rs:16`).
//
// **Tres fontes independentes, o mesmo 100.**
//
// ===========================================================================
// O QUE O ROQUETIFY FAZ HOJE — e o que falta
// ===========================================================================
// `playlist-import-providers.mjs:176` reporta `pages: 1` e **nunca tenta a
// pagina 2**. E o `L254` tem uma condicao que **nunca e alcancada**:
//
//     if (provider === 'spotify' && Object.hasOwn(data, 'offset') && ...)
//
// **O codigo JA verifica se o Spotify devolve `offset`** — mas so no caminho
// paginado, que o Spotify nao percorre.
//
// **A pergunta que ninguem fez:** o `__NEXT_DATA__` do embed traz `offset`?
//
//   - SE TRAZER  -> ha pagina 2, e o Roquetify pode pegar a playlist inteira
//   - SE NAO     -> 100 e o teto do embed publico, e o aviso atual esta certo
//
// **Este script responde. Nao estima.**
//
// Roda com: node sondas/medir-paginacao-do-embed.mjs
const ID = process.argv[2] ?? '2Bu09mvyrvbfTGmcc6qKbm';
const URL = `https://open.spotify.com/embed/playlist/${ID}`;

console.log('='.repeat(92));
console.log('O EMBED PUBLICO DO SPOTIFY PERMITE PAGINAR?');
console.log('='.repeat(92));
console.log();
console.log(`  playlist : ${ID}`);
console.log();

const resposta = await fetch(URL, { headers: { accept: 'text/html' }, redirect: 'error' });
console.log(`  HTTP     : ${resposta.status}`);
const html = await resposta.text();
console.log(`  bytes    : ${html.length}`);
console.log();

const match = html.match(/<script\b[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/);
if (!match) {
  console.log('  [XX] sem __NEXT_DATA__ — o embed mudou de formato');
  process.exit(1);
}

const dados = JSON.parse(match[1]);
const entidade = dados?.props?.pageProps?.state?.data?.entity;
if (!entidade) {
  console.log('  [XX] sem entity');
  process.exit(1);
}

console.log('-'.repeat(92));
console.log('1. A ENTIDADE — o que ela traz');
console.log('-'.repeat(92));
console.log(`  type       : ${entidade.type}`);
console.log(`  name       : ${entidade.name ?? entidade.title}`);
console.log(`  trackList  : ${entidade.trackList?.length}`);
console.log(`  chaves     : ${Object.keys(entidade).join(', ')}`);
console.log();

// ---------------------------------------------------------------------------
// 2. PROCURA POR OFFSET/LIMIT/TOTAL EM TODA A ARVORE
// ---------------------------------------------------------------------------
// Nao se procura so na raiz: o Spotify pode aninhar o `offset` em
// `entity.trackList.offset` ou em um objeto de pagina. **Varrer a arvore inteira
// e a unica medida honesta.**
console.log('-'.repeat(92));
console.log('2. HA OFFSET/LIMIT/TOTAL EM ALGUM LUGAR DA ARVORE?');
console.log('-'.repeat(92));

const chavesDePaginacao = /^(offset|limit|total|totalCount|trackCount|nextPage|hasMore|next)$/i;
const achados = [];
const visitados = new Set();

(function varrer(no, caminho, profundidade) {
  if (no === null || typeof no !== 'object' || profundidade > 10) return;
  if (visitados.has(no)) return;
  visitados.add(no);
  for (const chave of Object.keys(no)) {
    const valor = no[chave];
    const caminhoNovo = `${caminho}.${chave}`;
    if (chavesDePaginacao.test(chave)) {
      achados.push({ caminho: caminhoNovo, valor: JSON.stringify(valor)?.slice(0, 80) });
    }
    if (typeof valor === 'object') varrer(valor, caminhoNovo, profundidade + 1);
  }
})(dados, '', 0);

if (achados.length === 0) {
  console.log('  (NENHUM) — o embed NAO declara offset, limit nem total');
} else {
  for (const a of achados.slice(0, 30)) console.log(`  ${a.caminho} = ${a.valor}`);
  if (achados.length > 30) console.log(`  ... e mais ${achados.length - 30}`);
}
console.log();

// ---------------------------------------------------------------------------
// 3. A PROVA DIRETA — a pagina 2 existe?
// ---------------------------------------------------------------------------
// O Jockie chama isso de `--page`. Se o embed aceitar um parametro de pagina,
// ele responde diferente. **Testar e a unica prova.**
console.log('-'.repeat(92));
console.log('3. A PAGINA 2 EXISTE?  (a prova direta)');
console.log('-'.repeat(92));

const tentativas = [
  { nome: 'page=2', url: `${URL}?page=2` },
  { nome: 'offset=100', url: `${URL}?offset=100` },
  { nome: 'offset=1', url: `${URL}?offset=1` },
];

const primeiroId = entidade.trackList?.[0]?.uri ?? null;
console.log(`  primeira faixa da pagina 1 : ${primeiroId}`);
console.log();

for (const t of tentativas) {
  try {
    const r = await fetch(t.url, { headers: { accept: 'text/html' }, redirect: 'error' });
    const corpo = await r.text();
    const m = corpo.match(/<script\b[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/);
    const e = m ? JSON.parse(m[1])?.props?.pageProps?.state?.data?.entity : null;
    const n = e?.trackList?.length ?? null;
    const primeiro = e?.trackList?.[0]?.uri ?? null;
    const mudou = primeiro !== null && primeiro !== primeiroId;
    console.log(`  ${t.nome.padEnd(12)} HTTP ${r.status}  faixas=${n ?? '(sem entity)'}  primeira=${primeiro ?? '-'}  ${mudou ? '*** MUDOU ***' : ''}`);
  } catch (erro) {
    console.log(`  ${t.nome.padEnd(12)} ERRO: ${erro.message}`);
  }
}

console.log();
console.log('='.repeat(92));
console.log('A LEITURA');
console.log('='.repeat(92));
// NOTA: sem crase dentro do texto — ela FECHA o template literal. Foi o erro
// que quebrou este arquivo na primeira versao, e ja aconteceu TRES vezes hoje.
// Ha um teste que pega isto: `test/sondas-sintaxe.test.js`.
console.log([
  '  Se NENHUMA das tentativas mudou a primeira faixa, entao o embed publico',
  '  nao pagina por parametro de URL — e o limite de 100 e o teto real dele.',
  '',
  '  O que isso significa para o Roquetify: o aviso que ele ja mostra',
  '  ("podem faltar faixas") esta CERTO, e o caminho para a playlist inteira',
  '  exige outra fonte — a API oficial com token, ou um arquivo exportado.',
  '',
  '  E o que isso significa sobre o Jockie: o --page dele pode nao ser',
  '  paginacao de URL — pode ser paginacao INTERNA dele, que ja tem todas as',
  '  faixas em memoria e mostra de 100 em 100 no Discord. As duas coisas sao',
  '  diferentes, e eu nao vou confundir uma com a outra.',
].join('\n'));
console.log('='.repeat(92));
