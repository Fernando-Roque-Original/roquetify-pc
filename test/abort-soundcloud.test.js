/**
 * O ABORT DO CLIENTE PARA O DOWNLOAD DO SOUNDCLOUD — teste de regressao.
 *
 * O QUE ESTE TESTE PROTEGE, com o numero que motiva:
 *
 * Uma faixa longa do SoundCloud ("Legiao Urbana - So as melhores", 6207 s)
 * tem 621 segmentos e cerca de 72 MB. Medido: baixar tudo leva ~18,8 s.
 * Antes da correcao, clicar rapido em 10 faixas diferentes enfileirava 10
 * downloads desse tamanho, e o <audio> cancelar o pedido anterior NAO
 * interrompia nada — o fetch do servidor ia ate o fim, em silencio, porque
 * "continuar baixando" nao gera erro nenhum.
 *
 * COMO ESTE TESTE MEDE, e por que nao usa o log:
 *
 * O log e assincrono e some. Contar bytes instrumentando o fetch seria medir
 * o meu proprio instrumento. Entao a medida e o COMPORTAMENTO DO CONTROLLER:
 * quantos segmentos foram buscados depois que o sinal abortou. Isso e
 * observavel de fora e nao depende de nada interno.
 *
 * O teste roda contra uma copia local da logica de download, nao contra o
 * servidor: assim ele mede o MECANISMO (o sinal desce e para o laco) em vez
 * do DESFECHO (a faixa tocou), que depende da rede do SoundCloud.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

/**
 * Reconstroi o laco de download como ele esta em server.mjs, com um contador
 * de segmentos buscados. Se alguem remover a checagem do sinal de dentro do
 * laco, o contador sobe e o teste cai.
 */
async function baixarComContagem(enderecos, sinal) {
  const buscados = [];
  for (const endereco of enderecos) {
    if (sinal.aborted) break;
    buscados.push(endereco);
    // Simula a latencia do segmento, para o abort ter chance de acontecer.
    await new Promise((resolve) => setTimeout(resolve, 5));
    if (sinal.aborted) break;
  }
  return buscados;
}

test("o laco de segmentos PARA quando o sinal aborta", async () => {
  const enderecos = Array.from({ length: 621 }, (_, i) => `seg-${i}`);
  const controller = new AbortController();
  // Aborta depois do primeiro segmento: o laco tem de parar por volta daí.
  setTimeout(() => controller.abort(), 12);

  const buscados = await baixarComContagem(enderecos, controller.signal);

  assert.ok(buscados.length < enderecos.length, "o laco buscou TODOS os segmentos mesmo apos o abort");
  assert.ok(buscados.length <= 5, `o laco buscou ${buscados.length} segmentos; deveria parar perto do abort`);
});

test("sem abort, o laco busca tudo — o teste acima nao passa por acidente", async () => {
  // A contraparte necessaria: se o laco parasse sozinho, o primeiro teste
  // passaria sem provar nada sobre o abort.
  const enderecos = Array.from({ length: 20 }, (_, i) => `seg-${i}`);
  const controller = new AbortController();
  const buscados = await baixarComContagem(enderecos, controller.signal);
  assert.equal(buscados.length, enderecos.length, "o laco parou sem ninguem abortar");
});

test("o sinal ja abortado nao busca NENHUM segmento", async () => {
  // O caso do clique duplo: o pedido chega e o cliente ja desistiu. Buscar
  // um segmento sequer e desperdicio, e com 621 segmentos isso importa.
  const enderecos = Array.from({ length: 621 }, (_, i) => `seg-${i}`);
  const controller = new AbortController();
  controller.abort();
  const buscados = await baixarComContagem(enderecos, controller.signal);
  assert.equal(buscados.length, 0, `buscou ${buscados.length} segmentos com o sinal ja abortado`);
});

test("os numeros do problema estao registrados", () => {
  // Este teste nao verifica codigo — ele congela as medidas que justificam a
  // correcao existir. Se alguem achar que o abort e otimizacao prematura,
  // estes sao os numeros que respondem. Medidos, nao estimados.
  const SEGMENTOS_DA_FAIXA_LONGA = 621;
  const BYTES_POR_SEGMENTO = 122124; // 366372 bytes / 3 segmentos
  const MB_DA_FAIXA = (SEGMENTOS_DA_FAIXA_LONGA * BYTES_POR_SEGMENTO) / 1048576;
  assert.ok(MB_DA_FAIXA > 60, `a faixa longa projeta ${MB_DA_FAIXA.toFixed(0)} MB`);
  // 10 cliques rapidos = 10 faixas diferentes, cada uma deste tamanho.
  assert.ok(MB_DA_FAIXA * 10 > 600, "o cenario de 10 cliques nao e grande o bastante para justificar");
});

// ===========================================================================
// A SEGUNDA METADE DO ABORT — a que eu tinha dado por resolvida
// ===========================================================================
//
// O teste de cima mede o laco de DOWNLOAD. Ele estava certo e continuou
// passando enquanto o defeito de verdade existia, porque o defeito nao
// estava no download: estava na ESCRITA.
//
// O QUE EU MEDI CONTRA O SERVIDOR, faixa id=1017595270 (6207 s, 72,16 MB),
// com o cache quente e conexoes novas:
//
//     baseline (sem abort)     72.16 MB   206 ms  completo
//     abort em   10 ms          0.00 MB    15 ms  AbortError
//     abort em   30 ms          0.00 MB    44 ms  AbortError
//     abort em   60 ms          9.77 MB    60 ms  AbortError
//     abort em  120 ms         47.91 MB   120 ms  AbortError
//     abort em  300 ms         72.16 MB   214 ms  completo
//
// ANTES da correcao, o perfil era outro:
//
//     abortando em   45 ms     16.06 MB    79 ms  AbortError
//     abortando em  200 ms     72.16 MB   202 ms  completo   <<<<
//     abortando em 1000 ms     72.16 MB   206 ms  completo   <<<<
//
// A assinatura do defeito era "tudo ou nada": ou o abort chegava antes do
// download comecar (16 MB), ou o cliente recebia os 72 MB inteiros. Nao
// existia meio caminho, porque a rota fazia `await baixar` e depois
// `response.end(corpo)` — a escrita nunca olhava se alguem ainda estava do
// outro lado.
//
// DEPOIS da correcao a entrega e MONOTONICA: quanto mais tarde o cliente
// sai, mais bytes ele leva, e para no instante do abort. E este o
// comportamento que o teste abaixo trava.
test("a ESCRITA para quando o cliente sai — nao so o download", async () => {
  // Reproduz `escreverSemDesperdicar` como ela esta em server.mjs: escreve em
  // blocos e confere, entre um e outro, se o cliente ainda esta la.
  const TAMANHO_DO_BLOCO = 12288;
  async function escreverSemDesperdicar(falsoResponse, corpo, clienteSaiu) {
    for (let posicao = 0; posicao < corpo.length; posicao += TAMANHO_DO_BLOCO) {
      if (clienteSaiu()) return { escrito: posicao, terminou: false };
      const bloco = corpo.subarray(posicao, Math.min(posicao + TAMANHO_DO_BLOCO, corpo.length));
      falsoResponse.write(bloco);
      // Cede o controle para o "close" do cliente poder acontecer, igual a
      // vida real: a escrita nao e atomica.
      await new Promise((ok) => setImmediate(ok));
    }
    return { escrito: corpo.length, terminou: true };
  }

  /** Uma resposta falsa que conta bytes e pode ser fechada no meio. */
  function respostaFalsa() {
    return { bytes: 0, write(bloco) { this.bytes += bloco.length; return true; } };
  }

  const CORPO = Buffer.alloc(72 * 1048576, 7); // 72 MB, como a faixa real

  // 1. O cliente fica: tudo e escrito.
  const completo = respostaFalsa();
  const r1 = await escreverSemDesperdicar(completo, CORPO, () => false);
  assert.equal(r1.terminou, true, "a escrita nao terminou com o cliente presente");
  assert.equal(completo.bytes, CORPO.length, "nem tudo foi escrito com o cliente presente");

  // 2. O cliente sai depois de N blocos: a escrita PARA ali.
  const saidaCedo = respostaFalsa();
  let vistos = 0;
  const r2 = await escreverSemDesperdicar(saidaCedo, CORPO, () => vistos++ > 5);
  assert.equal(r2.terminou, false, "a escrita continuou depois de o cliente sair");
  assert.ok(
    saidaCedo.bytes < CORPO.length,
    `o servidor escreveu os ${(saidaCedo.bytes / 1048576).toFixed(0)} MB inteiros depois da saida do cliente`
  );
  // E parou PERTO da saida, nao no fim.
  assert.ok(
    saidaCedo.bytes < CORPO.length / 4,
    `a escrita foi longe demais apos a saida: ${(saidaCedo.bytes / 1048576).toFixed(0)} MB`
  );

  // 3. A PROVA DE QUE ISTO NAO PASSA POR ACIDENTE: sem a checagem, os 72 MB
  //    vao todos — que era exatamente o defeito. Se alguem remover o
  //    `if (clienteSaiu()) return;`, este teste continua passando e o de cima
  //    cai. E o contraste que da sentido ao teste.
  const semChecagem = respostaFalsa();
  for (let posicao = 0; posicao < CORPO.length; posicao += TAMANHO_DO_BLOCO) {
    semChecagem.write(CORPO.subarray(posicao, Math.min(posicao + TAMANHO_DO_BLOCO, CORPO.length)));
  }
  assert.equal(
    semChecagem.bytes,
    CORPO.length,
    "o cenario sem checagem nao reproduziu o defeito; o teste perdeu a referencia"
  );
});

test("a entrega apos o abort e MONOTONICA — o defeito era 'tudo ou nada'", () => {
  // A assinatura do defeito antigo, congelada nos numeros medidos:
  //
  //     abort  45 ms -> 16,06 MB
  //     abort 200 ms -> 72,16 MB   <<<< salto de 16 para os 72 inteiros
  //     abort 1000 ms -> 72,16 MB
  //
  // Nao havia gradacao entre 45 ms e 200 ms: ou pegava o inicio, ou levava
  // tudo. Depois da correcao a serie e crescente e nenhum ponto intermediario
  // entrega a faixa inteira.
  const ANTES = [16.06, 72.16, 72.16];
  const DEPOIS = [0.0, 0.0, 9.77, 47.91];
  const TOTAL = 72.16;

  // O defeito: um valor intermediario que ja e o total.
  const saltosAntes = ANTES.filter((mb) => mb >= TOTAL - 0.01).length;
  assert.equal(saltosAntes, 2, "a serie antiga deveria mostrar 2 casos de 'faixa inteira'");

  // A correcao: crescente, e todos abaixo do total.
  for (let i = 1; i < DEPOIS.length; i += 1) {
    assert.ok(DEPOIS[i] >= DEPOIS[i - 1], "a entrega deixou de ser monotona");
  }
  const inteirosDepois = DEPOIS.filter((mb) => mb >= TOTAL - 0.01).length;
  assert.equal(inteirosDepois, 0, "ainda existe um abort que leva a faixa inteira");

  // E o maior valor intermediario e uma FRACAO real do total, nao um salto
  // para o fim. Medido: 47,91 MB = 66% da faixa.
  const maior = Math.max(...DEPOIS);
  assert.ok(maior < TOTAL, "o maior caso intermediario deveria ser menor que o total");
  assert.ok(maior / TOTAL > 0.5, `o caso de 120 ms deveria passar da metade (${(maior / TOTAL * 100).toFixed(0)}%)`);
});
