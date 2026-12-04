// language: JavaScript, file: soundcloud-paralelo.test.js
//
// REGRESSAO DOS 19 SEGUNDOS DO SOUNDCLOUD
// ---------------------------------------------------------------------------
// O defeito medido (registrado no proprio codigo):
//   faixa de 216 s   -> "22/22 segmentos em 4152 ms"
//   faixa de 6207 s  -> "621 segmentos, 72,16 MB em 19138 ms"
//
// O download era `for (const endereco of enderecos)` — UM POR VEZ, em serie.
// O custo crescia LINEARMENTE com a duracao, e 19 s ate o primeiro byte era o
// resultado numa faixa longa.
//
// A correcao paraleliza com limite de 6 (o mesmo teto que o Chrome usa por
// host). O RISCO da correcao e a ORDEM: segmentos HLS sao um fluxo posicional,
// e concatenar fora de ordem produz um arquivo que DECODIFICA ERRADO mas
// PARECE tocar — o pior tipo de bug, porque nao aparece como erro.
//
// Este teste garante as duas metades:
//   1. baixa mais rapido que o serial (o ganho)
//   2. a ordem do resultado e a ordem da lista, mesmo com chegada embaralhada

import { test } from "node:test";
import assert from "node:assert/strict";

/**
 * Reproduz a estrategia de download do servidor (workers paralelos com indice).
 * Extraida para testar a LOGICA sem subir o servidor.
 */
async function baixarEmParalelo(enderecos, buscar, { paralelismo = 6, sinal } = {}) {
  const resultados = new Array(enderecos.length);
  const falhados = [];
  let proximo = 0;
  let abortado = false;

  async function trabalhador() {
    while (true) {
      if (sinal?.aborted) { abortado = true; return; }
      const indice = proximo++;
      if (indice >= enderecos.length) return;
      try {
        resultados[indice] = await buscar(enderecos[indice], indice);
      } catch {
        falhados.push(enderecos[indice]);
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(paralelismo, enderecos.length) }, trabalhador)
  );

  const pedacos = [];
  const naoBaixados = [];
  for (let i = 0; i < resultados.length; i += 1) {
    if (resultados[i]) pedacos.push(resultados[i]);
    else naoBaixados.push(i);
  }
  // `buracos` conta slots VAZIOS (nunca preenchidos), nao apenas falsy —
  // o array pode ficar com posicoes que o worker nunca alcancou.
  const preenchidos = resultados.filter(Boolean).length;
  return {
    pedacos,
    falhados,
    buracos: enderecos.length - preenchidos,
    abortado,
    indicesVazios: naoBaixados,
  };
}

/** Reproduz a estrategia ANTIGA, serial, para comparar o tempo. */
async function baixarSerial(enderecos, buscar) {
  const pedacos = [];
  const falhados = [];
  // O indice e passado aqui tambem: sem ele o callable receberia `undefined`
  // e o teste compararia "dado-undefined" com "dado-N" — foi o que aconteceu
  // na primeira versao deste arquivo.
  for (let i = 0; i < enderecos.length; i += 1) {
    try {
      pedacos.push(await buscar(enderecos[i], i));
    } catch {
      falhados.push(enderecos[i]);
    }
  }
  return { pedacos, falhados };
}

// ---------------------------------------------------------------------------
// A ORDEM E O QUE MAIS IMPORTA
// ---------------------------------------------------------------------------

test("ordem: chegada embaralhada NAO altera a sequencia final", async () => {
  // 20 segmentos; o SEGMENTO 0 e o mais LENTO, entao ele chega por ultimo.
  // Sem gravacao por indice, ele iria para o fim e o audio sairia errado.
  const enderecos = Array.from({ length: 20 }, (_, i) => `seg-${i}`);
  const buscar = async (_e, i) => {
    const atraso = i === 0 ? 40 : (20 - i);
    await new Promise((r) => setTimeout(r, atraso));
    return Buffer.from(`conteudo-${i}`);
  };

  const { pedacos } = await baixarEmParalelo(enderecos, buscar);

  assert.equal(pedacos.length, 20, "todos os segmentos precisam estar presentes");
  for (let i = 0; i < 20; i += 1) {
    assert.equal(
      pedacos[i].toString(),
      `conteudo-${i}`,
      `posicao ${i} deveria conter o segmento ${i} (o mais lento chegou fora de ordem)`
    );
  }
});

test("ordem: resultado e identico ao serial com a mesma entrada", async () => {
  // A latencia e DETERMINISTICA por indice (nao aleatoria): com aleatoriedade,
  // serial e paralelo rodam com tempos diferentes e o teste mediria sorte, nao
  // ordem. O que se prova aqui e que a SEQUENCIA DE DADOS e a mesma.
  const enderecos = Array.from({ length: 12 }, (_, i) => `s${i}`);
  const buscar = async (_e, i) => {
    // Invertido de proposito: o indice maior responde primeiro.
    await new Promise((r) => setTimeout(r, (12 - i) * 2));
    return Buffer.from(`dado-${i}`);
  };

  const serial = await baixarSerial(enderecos, buscar);
  const paralelo = await baixarEmParalelo(enderecos, buscar);

  assert.deepEqual(
    paralelo.pedacos.map((b) => b.toString()),
    serial.pedacos.map((b) => b.toString()),
    "paralelo e serial precisam produzir EXATAMENTE a mesma sequencia"
  );
  assert.deepEqual(
    paralelo.pedacos.map((b) => b.toString()),
    enderecos.map((_, i) => `dado-${i}`),
    "e a sequencia precisa ser a ordem da lista, nao a ordem de chegada"
  );
});

// ---------------------------------------------------------------------------
// O GANHO
// ---------------------------------------------------------------------------

test("paralelo e mais rapido que serial com latencia por segmento", async () => {
  const N = 24;
  const LATENCIA = 10;
  const enderecos = Array.from({ length: N }, (_, i) => `s${i}`);
  const buscar = async (_e, i) => {
    await new Promise((r) => setTimeout(r, LATENCIA));
    return Buffer.from(`x${i}`);
  };

  const t0 = Date.now();
  await baixarSerial(enderecos, buscar);
  const serialMs = Date.now() - t0;

  const t1 = Date.now();
  await baixarEmParalelo(enderecos, buscar, { paralelismo: 6 });
  const paraleloMs = Date.now() - t1;

  // Serial: 24 * 10 = 240 ms. Paralelo com 6: ~4 rodadas = ~40-60 ms.
  assert.ok(
    paraleloMs < serialMs / 2,
    `paralelo (${paraleloMs}ms) deveria ser bem mais rapido que serial (${serialMs}ms)`
  );
});

test("o paralelismo respeita o teto (nao abre uma conexao por segmento)", async () => {
  const enderecos = Array.from({ length: 40 }, (_, i) => `s${i}`);
  let simultaneos = 0;
  let pico = 0;
  const buscar = async (_e, i) => {
    simultaneos += 1;
    pico = Math.max(pico, simultaneos);
    await new Promise((r) => setTimeout(r, 5));
    simultaneos -= 1;
    return Buffer.from(`x${i}`);
  };

  await baixarEmParalelo(enderecos, buscar, { paralelismo: 6 });

  assert.ok(pico <= 6, `pico de conexoes simultaneas foi ${pico}; o teto e 6`);
  assert.ok(pico >= 2, `pico foi ${pico} — nao houve paralelismo real`);
});

// ---------------------------------------------------------------------------
// A REGRA "SEMPRE FAIXA COMPLETA" CONTINUA VALENDO
// ---------------------------------------------------------------------------

test("segmento faltante e detectado e nao vira audio silenciosamente menor", async () => {
  const enderecos = Array.from({ length: 10 }, (_, i) => `s${i}`);
  const buscar = async (_e, i) => {
    if (i === 4) throw new Error("rede caiu");
    return Buffer.from(`x${i}`);
  };

  const { pedacos, falhados } = await baixarEmParalelo(enderecos, buscar);

  assert.equal(falhados.length, 1, "a falha precisa ser registrada");
  assert.equal(pedacos.length, 9, "9 pedacos baixados");
  // O servidor recusa a faixa quando `falhados.length > 0` — nunca entrega
  // os 9 pedacos como se fosse a musica inteira.
  assert.ok(falhados.length > 0, "e esta condicao que faz o servidor recusar a faixa");
});

test("abort interrompe e nao entrega resultado parcial como completo", async () => {
  // O abort e disparado ANTES de comecar: e o caso que o servidor precisa
  // tratar (o cliente trocou de faixa enquanto o download corria). O que se
  // prova: nenhum dado e produzido, e nenhum pedaco e devolvido como se
  // fosse a faixa inteira.
  const enderecos = Array.from({ length: 50 }, (_, i) => `s${i}`);
  const controller = new AbortController();
  controller.abort();

  let chamadas = 0;
  const buscar = async (_e, i) => {
    chamadas += 1;
    await new Promise((r) => setTimeout(r, 3));
    return Buffer.from(`x${i}`);
  };

  const { pedacos, buracos } = await baixarEmParalelo(enderecos, buscar, {
    paralelismo: 6,
    sinal: controller.signal,
  });

  assert.equal(chamadas, 0, "com sinal ja abortado, nenhuma busca pode comecar");
  assert.equal(pedacos.length, 0, "nada e entregue");
  assert.equal(buracos, 50, "todos os segmentos ficam como buracos, nao como dados");
});

test("abort no meio para a distribuicao de novos segmentos", async () => {
  // Aborta depois de alguns segmentos: o que importa e que o laco para de
  // distribuir trabalho novo. Os que ja comecaram terminam; os demais ficam
  // como buracos — e o servidor recusa a faixa por causa disso.
  const enderecos = Array.from({ length: 200 }, (_, i) => `s${i}`);
  const controller = new AbortController();
  let concluidos = 0;

  const buscar = async (_e, i) => {
    await new Promise((r) => setTimeout(r, 2));
    concluidos += 1;
    if (concluidos === 12) controller.abort();
    return Buffer.from(`x${i}`);
  };

  const { pedacos, buracos } = await baixarEmParalelo(enderecos, buscar, {
    paralelismo: 6,
    sinal: controller.signal,
  });

  assert.ok(pedacos.length < 200, `deveria parar bem antes de 200 (parou em ${pedacos.length})`);
  assert.ok(buracos > 100, `a maioria dos 200 precisa ficar como buraco (buracos: ${buracos})`);
});
