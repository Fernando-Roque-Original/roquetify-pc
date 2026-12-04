/**
 * A PROVA: a gravacao oficial venceu os covers nas buscas-canario?
 *
 * Mesmo script de medicao antes e depois. Compara a posicao da gravacao
 * oficial contra o que o servidor devolvia ANTES do ranqueador.
 *
 * "Oficial" aqui e OPERACIONAL, nao um julgamento de gosto: e o item cujo
 * nome e o titulo da musica E cujo artista e o artista pedido E que nao tem
 * marcador de variante. Se nem isso existir na resposta, o teste diz que nao
 * encontrou — em vez de escolher o menos ruim.
 */
const B = "http://127.0.0.1:4173";

const BUSCAS = [
  { q: "the weeknd blinding lights", titulo: "blinding lights", artista: "the weeknd" },
  { q: "adele hello", titulo: "hello", artista: "adele" },
  { q: "anitta envolver", titulo: "envolver", artista: "anitta" },
  { q: "legiao urbana tempo perdido", titulo: "tempo perdido", artista: "legiao urbana" }
];

const VARIANTE = /\b(cover|remix|mix|edit|live|ao vivo|karaok|instrumental|version|versao|8-?bit|freestyle|sped up|slowed|reverb|mashup|tribute|emulation|originally performed)\b/i;

const norm = (v) => String(v ?? "")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g, " ").trim();

let totalOficialTop3 = 0;
let totalCoversTop10 = 0;

for (const { q, titulo, artista } of BUSCAS) {
  const res = await fetch(`${B}/api/music-search?q=${encodeURIComponent(q)}&category=tracks&limit=25`);
  const j = await res.json();
  const itens = (j.items ?? []).filter((i) => i.type === "tracks");

  console.log(`\n### "${q}"`);
  console.log(`   itens: ${itens.length}   |   provedores: ${j.provider ?? "?"}`);

  // Posicao da gravacao oficial (nome == titulo, artista == artista, sem variante)
  const ehOficial = (i) => norm(i.name) === norm(titulo)
    && norm(i.creator).includes(norm(artista))
    && !VARIANTE.test(`${i.name} ${i.creator}`);
  const posOficial = itens.findIndex(ehOficial);

  const top10 = itens.slice(0, 10);
  const covers = top10.filter((i) => VARIANTE.test(`${i.name} ${i.creator}`));

  console.log(`   GRAVACAO OFICIAL: ${posOficial >= 0 ? `posicao ${posOficial + 1}` : "NAO ENCONTRADA"}`);
  console.log(`   top10 com variante: ${covers.length}/10`);
  if (posOficial >= 0 && posOficial <= 2) totalOficialTop3 += 1;
  totalCoversTop10 += covers.length;

  for (const [n, i] of itens.slice(0, 6).entries()) {
    const v = VARIANTE.test(`${i.name} ${i.creator}`) ? " [VARIANTE]" : "";
    const o = ehOficial(i) ? " <<< OFICIAL" : "";
    const sc = i.identityScore !== undefined ? ` id=${String(i.identityScore).padStart(4)}` : "";
    console.log(`     ${n + 1}. [${i.source}]${sc} ${i.name.slice(0, 42)} — ${String(i.creator).slice(0, 24)}${v}${o}`);
  }
}

console.log("\n" + "=".repeat(68));
console.log(`OFICIAL NO TOP 3: ${totalOficialTop3}/4 buscas`);
console.log(`VARIANTES NO TOP 10: ${totalCoversTop10}/40`);
console.log("=".repeat(68));
console.log("");
console.log("ANTES do ranqueador, medido: 9/10 variantes nas duas primeiras");
console.log("buscas, com um cover em primeiro lugar.");
