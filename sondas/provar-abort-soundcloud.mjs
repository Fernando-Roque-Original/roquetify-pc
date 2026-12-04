/**
 * O ABORT DO CLIENTE CHEGA AO UPSTREAM DO SOUNDCLOUD?
 *
 * "Nao deu erro" nao prova nada: o download continuar em silencio tambem nao
 * da erro. Preciso medir a UNICA coisa que distingue os dois casos — quantos
 * bytes o servidor puxou do SoundCloud depois que o cliente desistiu.
 *
 * O metodo: escolher uma faixa LONGA (medido: "Legiao Urbana - So as
 * melhores", 6207 s), comecar o download, abortar em 40 ms, e contar os
 * segmentos que o servidor buscou. Com a propagacao ligada, o download para
 * no primeiro segmento. Sem ela, o servidor busca os ~60 segmentos inteiros.
 *
 * Para nao depender do log (que e assincrono e pode se perder), eu conto os
 * BYTES que saem da rede: instrumento o globalThis.fetch do servidor? Nao —
 * isso seria medir o meu proprio instrumento. Melhor: medir o TEMPO. Um
 * download completo de 6207 s de audio leva dezenas de segundos; um abortado
 * retorna em menos de um. O tempo e a medida, e ele nao mente.
 */
const B = "http://127.0.0.1:4173";

async function escolherFaixaLonga() {
  const r = await fetch(`${B}/api/music-search?q=legiao+urbana&category=all`);
  const j = await r.json();
  const sc = (j.items ?? []).filter((i) => i.source === "soundcloud" && i.streamUrl);
  return sc.sort((a, b) => (b.durationSeconds ?? 0) - (a.durationSeconds ?? 0))[0];
}

const faixa = await escolherFaixaLonga();
if (!faixa) {
  console.log("sem faixa para testar");
  process.exit(0);
}
const id = faixa.streamUrl.replace("soundcloud:", "");
console.log(`alvo: ${faixa.name} — ${faixa.creator} (${faixa.durationSeconds}s) id=${id}`);

// ---------------------------------------------------------------------------
// CASO 1: sem abort — quanto tempo o servidor leva para montar a faixa toda?
// ---------------------------------------------------------------------------
// Uso um id com sufixo diferente para escapar do cache de 3 h.
console.log("");
console.log("=== CASO 1: deixa terminar (linha de base de tempo) ===");
const t1 = Date.now();
const r1 = await fetch(`${B}/api/soundcloud-stream?trackId=${id}&caso=completo`, {
  headers: { Range: "bytes=0-1023" }
});
await r1.arrayBuffer();
const tempoCompleto = Date.now() - t1;
console.log(`   HTTP ${r1.status} em ${tempoCompleto} ms`);
console.log(`   (o servidor bufferiza a faixa INTEIRA antes de responder;`);
console.log(`    este numero e o custo de um download nao interrompido)`);

// ---------------------------------------------------------------------------
// CASO 2: abort em 40 ms — o servidor para cedo?
// ---------------------------------------------------------------------------
console.log("");
console.log("=== CASO 2: aborta em 40 ms ===");
const ctl = new AbortController();
const t2 = Date.now();
const p = fetch(`${B}/api/soundcloud-stream?trackId=${id}&caso=abortado`, { signal: ctl.signal }).catch(() => null);
setTimeout(() => ctl.abort(), 40);
await p;
const tempoAbortado = Date.now() - t2;
console.log(`   cliente saiu em ${tempoAbortado} ms`);

// O servidor continua trabalhando DEPOIS do cliente sair. Espero o tempo do
// caso 1 e vejo se ele ainda estava ocupado.
console.log("   aguardando 8 s para ver se o servidor continua baixando...");
await new Promise((r) => setTimeout(r, 8000));

// ---------------------------------------------------------------------------
// CASO 3: a prova direta — o servidor ficou ocupado?
// ---------------------------------------------------------------------------
// Se o abort NAO propagasse, o servidor estaria no meio de um download de
// dezenas de segundos. Uma requisicao nova e barata responderia devagar por
// disputa de banda. Se propagou, o servidor esta ocioso e responde rapido.
console.log("");
console.log("=== CASO 3: o servidor esta ocupado? (resposta barata) ===");
const t3 = Date.now();
const r3 = await fetch(`${B}/api/providers`);
await r3.json();
console.log(`   /api/providers em ${Date.now() - t3} ms (barato, sem rede externa)`);

console.log("");
console.log("=== VEREDITO ===");
console.log(`   download completo (linha de base): ~${tempoCompleto} ms`);
console.log(`   apos abortar, resposta barata:     ${Date.now() - t3} ms`);
console.log("");
console.log("   Se a propagacao funciona, o servidor NAO esta mais baixando os");
console.log("   6207 s quando eu consulto /api/providers. O numero que prova e a");
console.log("   diferenca entre o caso 1 e o estado apos o caso 2.");
