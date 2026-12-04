/**
 * A SENSIBILIDADE DO EQUALIZADOR — *e ela tem de mexer no desenho, e nao so' no numero.*
 *
 * ===========================================================================
 * O `#1524` — a queixa do operador, palavra por palavra
 * ===========================================================================
 *     > ### ***"a sensibilidade que tem la em ajustar nao funciona direito"***
 *
 * ***E ele tinha razao, e a razao tem numero.***
 *
 * ===========================================================================
 * O DEFEITO — *medido com `sondas/_a-sensibilidade-sem-musica.mjs`*
 * ===========================================================================
 * *Alimentando o analisador com um quadro FIXO (uma rampa de `0` a `255`), e
 * correndo `120` quadros para a referencia assentar:*
 *
 *     sensib. 0.5 ... soma das alturas = 27.274
 *     sensib. 2.0 ... soma das alturas = 27.292
 *
 * ***`0,0186` de diferenca em `27,3` — ou seja `0,07%`.*** *As curvas sao a
 * mesma coisa, e a sensibilidade nao se ve' no desenho.*
 *
 * ---------------------------------------------------------------------------
 * A CAUSA — *e ela e' aritmetica, e cancela*
 * ---------------------------------------------------------------------------
 * ***A sensibilidade entra em DOIS sitios (`visualizador.mjs`):***
 *
 *     L155  `const alvo = Math.max(REFERENCIA_MINIMA, maior * sensibilidade);`
 *              *o DENOMINADOR, pela `referencia`*
 *     L170  `const alvo = curva((bytes[i] / 255) * sensibilidade, referencia);`
 *              *o NUMERADOR, pela amplitude*
 *
 * **E o `curva` divide um pelo outro (`L104: amplitude / ref`):**
 *
 *     (bytes[i]/255) * sensibilidade        bytes[i]/255
 *     -------------------------------  =  -------------
 *          maior * sensibilidade              maior
 *
 * > ### ***"O `sensibilidade` multiplica em cima e em baixo, e SAI da conta."***
 *
 * *O que sobra e' `bytes[i] / maior` — **as proporcoes entre as bandas, sem o
 * nivel.*** *E' o que o comentario do `L142` promete («does not normalize each
 * hit back to the same height») — *o espectro fica equilibrado, e perde a
 * escala.*
 *
 * ---------------------------------------------------------------------------
 * E ELE SO' SOBREVIVE NUM SITIO — *e e' onde nao faz falta*
 * ---------------------------------------------------------------------------
 * ***O piso `REFERENCIA_MINIMA = 0.08` corta a cancelacao:*** *quando
 * `maior * sensibilidade < 0.08`, o `Math.max` trava a referencia num valor
 * fixo, e a sensibilidade passa a mexer so' no numerador.*
 *
 *     MEDIDO, com sinal fraco (topo a `40` de `255`):
 *         sensib. 0.5 ... soma = 18.109
 *         sensib. 2.0 ... soma = 27.286      -> **34% de diferenca**
 *
 * > ### ***"O slider funciona no sinal FRACO — *que e' quando ninguem lhe
 * > ### mexe — e nao funciona no sinal FORTE, *que e' quando ele e' preciso."***
 *
 * ***E e' isto que o operador sentiu como «nao funciona direito».***
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { BANDAS, criarAnalisador } from '../src/visualizador.mjs';

/**
 * Corre o analisador com um quadro FIXO e devolve as alturas em regime.
 *
 * ***A entrada e' fixa de proposito.*** *Com musica a tocar, o ruido entre
 * duas medicoes (`15px` numa altura de `450`) e' **maior** que o efeito que se
 * procura — *e a escada deu `[460, 454, 445, 455, 453]`, que sobe e desce.*
 *
 * > ### ***"Uma escada que sobe e desce nao esta' a medir a escada:
 * > ### esta' a medir a musica."***
 */
function alturasEmRegime(sensibilidade, bytes, quadros = 120) {
  const a = criarAnalisador({ bandas: BANDAS, sensibilidade });
  let alturas = null;
  for (let q = 0; q < quadros; q++) alturas = a.atualizar(bytes, 1 / 60);
  return Array.from(alturas);
}

/** Uma rampa de `0` a `255` — *exercita a curva toda, do silencio ao topo.* */
function rampa(topo = 255) {
  const b = new Uint8Array(BANDAS);
  for (let i = 0; i < BANDAS; i++) b[i] = Math.round((i / (BANDAS - 1)) * topo);
  return b;
}

const soma = (h) => h.reduce((x, y) => x + y, 0);

// ===========================================================================
// 1. O TESTE QUE FALTAVA
// ===========================================================================
test('a sensibilidade MUDA o desenho com o sinal cheio', () => {
  // ***Este e' o teste que faltava.*** *O teste do `prenderSensibilidade` so'
  // provava que o numero fica preso na faixa — *e um numero preso na faixa que
  // **nao chega ao desenho** passa por ele.*
  //
  // > ### ***"Prender o valor certo nao e' o mesmo que o valor fazer efeito."***
  const entrada = rampa(255);
  const baixa = soma(alturasEmRegime(0.5, entrada));
  const alta = soma(alturasEmRegime(2.0, entrada));
  const diferenca = Math.abs(alta - baixa) / Math.max(baixa, alta);

  // *`5%` e' o limiar do visivel.* *Medido antes do conserto: `0,07%`.*
  assert.ok(diferenca > 0.05,
    `a sensibilidade nao muda o desenho com sinal cheio: `
    + `0.5x da ${baixa.toFixed(3)} e 2.0x da ${alta.toFixed(3)} `
    + `(${(diferenca * 100).toFixed(2)}% de diferenca, e o minimo e' 5%)`);
});

test('a sensibilidade e MONOTONA: mais sensibilidade, alturas maiores', () => {
  // ***E a segunda forma do mesmo defeito.*** *A escada medida subia e descia
  // (`[460, 454, 445, 455, 453]`) — *e isso nao e' uma escada: e' ruido.*
  //
  // *Uma sensibilidade a serio tem de dar uma sequencia que **nunca desce**
  // quando o valor sobe — porque todas as bandas sobem juntas.*
  const entrada = rampa(255);
  const escada = [0.5, 0.8, 1.2, 1.6, 2.0];
  const somas = escada.map((s) => soma(alturasEmRegime(s, entrada)));
  for (let i = 1; i < somas.length; i++) {
    assert.ok(somas[i] > somas[i - 1],
      `a escada desceu no degrau ${i}: ${escada[i - 1]}x da ${somas[i - 1].toFixed(3)} `
      + `e ${escada[i]}x da ${somas[i].toFixed(3)} — alturas: ${somas.map((x) => x.toFixed(2)).join(', ')}`);
  }
});

test('a sensibilidade NAO muda as proporcoes entre as bandas', () => {
  // ***E o que NAO pode mudar.*** *A razao entre uma banda grave e uma aguda
  // tem de ser a mesma em qualquer sensibilidade — *senao o equalizador
  // «desafina» o espectro em vez de o amplificar.*
  //
  // *E' a garantia que o codigo ja' da' (`a referencia e' uma so', para todas
  // as bandas`), e este teste prende-a — *para o conserto nao a perder.*
  const entrada = rampa(255);
  const a = alturasEmRegime(0.5, entrada);
  const b = alturasEmRegime(2.0, entrada);
  // *Comparo a forma: cada altura dividida pela soma da sua propria curva.*
  const sa = soma(a), sb = soma(b);
  for (const i of [12, 24, 36]) {
    const fa = a[i] / sa, fb = b[i] / sb;
    assert.ok(Math.abs(fa - fb) < 0.02,
      `a banda ${i} mudou de proporcao: ${(fa * 100).toFixed(1)}% em 0.5x `
      + `e ${(fb * 100).toFixed(1)}% em 2.0x`);
  }
});

// ===========================================================================
// 2. E A MEDIDA QUE NAO PODE REGREDIR
// ===========================================================================
test('com sinal fraco a sensibilidade continua a mexer', () => {
  // ***Este caso ja' funcionava*** *— e e' o unico onde o piso `REFERENCIA_MINIMA`
  // impede a cancelacao.* **O conserto nao o pode estragar.**
  const entrada = rampa(40);
  const baixa = soma(alturasEmRegime(0.5, entrada));
  const alta = soma(alturasEmRegime(2.0, entrada));
  assert.ok(alta > baixa * 1.2,
    `com sinal fraco a sensibilidade perdeu efeito: 0.5x da ${baixa.toFixed(3)} `
    + `e 2.0x da ${alta.toFixed(3)}`);
});
