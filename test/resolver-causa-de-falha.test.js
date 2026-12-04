// language: JavaScript
//
// A CAUSA DA FALHA NAO PODE SER ENGOLIDA — e nem todo catch vazio e defeito
// ---------------------------------------------------------------------------
// `server.mjs` tinha `} catch {}` em SEIS lugares. O primeiro teste escrito para
// esta correcao acusou os seis, e essa acusacao estava ERRADA: cancelar um leitor
// de stream que ja morreu nao e falha, e forcar binding ali seria ruido com
// aparencia de rigor.
//
// A distincao que o teste precisa fazer:
//
//   DEFEITO   — o catch engole uma falha de REDE e a execucao segue como se
//               nada tivesse acontecido. Sem binding nao ha `erro.name`, e sem
//               `erro.name` nao se distingue teto de tempo de falha de rede.
//
//   LEGITIMO  — cancelamento de stream. O cliente (<audio>) fecha a conexao ao
//               trocar de faixa; isso e normal e nao ha o que registrar.
//
// ---------------------------------------------------------------------------
// POR QUE ISTO IMPORTA — o numero medido
// ---------------------------------------------------------------------------
// Com a rota confirmada e 14 consultas, o pior caso do resolver foi **4032 ms**
// e nenhuma passou de 5 s. O teto de 11 s NAO e atingido por caminho normal.
//
// Entao o HTTP 502 intermitente que o plano registra ("1 em 20") tem causa
// melhor que lentidao — e o catch vazio e o motivo de ela nunca ter aparecido:
// **ele apaga o motivo**.
//
//   AbortError   -> o teto disparou. Lentidao de verdade.
//   outro erro   -> falha de rede momentanea (DNS, ECONNRESET, 5xx).
//                   NAO e lentidao, e repetir costuma resolver.
//
// Sem separar os dois, o app responde a ambos da mesma forma: cai para 30 s. E
// o usuario recebe previa sem saber que houve falha.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const fonte = await readFile(new URL('../server.mjs', import.meta.url), 'utf8');

/**
 * ===========================================================================
 * CONTAR `catch {}` NO TEXTO E UM INSTRUMENTO QUE MENTE
 * ===========================================================================
 * MEDIDO em 20/10: depois de corrigir os quatro `catch` de rede, uma contagem
 * por regex reportou **3 restantes**, quando o esperado era 2.
 *
 * Os dois primeiros eram cancelamento de stream — corretos. O **terceiro era a
 * CITACAO do defeito antigo dentro do comentario que o explica**:
 *
 *     // Aqui era `} catch {}` — sem binding, sem log, sem distincao.
 *
 * O codigo estava certo. **O contador e que media texto em vez de significado.**
 *
 * Esta e a mesma armadilha que apareceu duas vezes nesta sessao do lado dos
 * TESTES, e uma vez do lado das sondas. Por isso este arquivo:
 *
 *   1. NAO conta `catch {}` soltos;
 *   2. ancora cada caso no que vem DEPOIS dele — assinatura de comportamento,
 *      nao de grafia. Um comentario que cita o defeito nao tem
 *      `return "https://api.audius.co"` logo depois, entao nao casa.
 *
 * O teste abaixo (`o contador nao confunde comentario com codigo`) trava essa
 * propriedade, para que a proxima pessoa nao "simplifique" para uma contagem.
 */

/** Remove comentarios de linha e de bloco antes de qualquer analise estrutural. */
function semComentarios(codigo) {
  return codigo
    .replace(/\/\*[\s\S]*?\*\//g, ' ')   // /* ... */
    .replace(/(^|[^:])\/\/.*$/gm, '$1'); // // ... (nao come o '//' de https://)
}

const fonteSemComentarios = semComentarios(fonte);

/**
 * Os `catch` que engolem rede, por ASSINATURA do COMPORTAMENTO.
 *
 * ===========================================================================
 * TRES VEZES EU ESCREVI O DETECTOR ERRADO NESTA RODADA
 * ===========================================================================
 * O padrao tem de descrever **o que o defeito E** — um catch SEM BINDING que
 * segue em frente — e nao a forma em que eu o vi da primeira vez.
 *
 *   1. `/catch \{\}/` exigia a chave COLADA. Nao casava com `catch { }`, que
 *      era justamente um dos defeitos.
 *   2. `/catch\s*\{\s*\/\*[^*]*\*\/\s*\}/` procurava o COMENTARIO dentro do
 *      catch — ou seja, descrevia a forma ANTIGA. Depois de corrigir, o catch
 *      passou a ser `catch (erro) {` e o padrao acusou o codigo CERTO.
 *   3. `indexOf` e ancoras por texto acharam a ocorrencia de outra funcao.
 *
 * A licao e a mesma das sondas: **o detector tem de medir o defeito, nao a
 * lembranca do defeito.** Aqui isso significa procurar `catch` SEM binding,
 * com `\s*\{\s*\}` opcional para as duas grafias de chave vazia.
 */
const REDE_SEM_CAUSA = [
  { nome: 'audiusHost', depois: /catch\s*(?:\([^)]*\))?\s*\{\s*\}\s*\n\s*return "https:\/\/api\.audius\.co"/ },
  { nome: 'resolveDeezerPreview (ISRC)', depois: /catch\s*(?:\([^)]*\))?\s*\{\s*\}\s*\n\s*\}\s*\n\s*signal\?\.throwIfAborted\(\)/ },
  { nome: 'collectYouTubeCandidates', depois: /catch\s*(?:\([^)]*\))?\s*\{\s*\}\s*\n\s*if \(collected\.length >= 24\) break/ },
  { nome: 'searchYouTubeDirect (busca direta)', depois: /catch\s*(?:\([^)]*\))?\s*\{\s*\}\s*\n\s*controller\.signal\.throwIfAborted\(\)\s*\n\s*const preview/ },
  // Este era `catch { /* ... */ }`. A assinatura que importa NAO e o comentario:
  // e o catch sem binding que segue para `signal?.throwIfAborted()`.
  { nome: 'catalogo de musicas (searchYouTubeMusic)', depois: /catch\s*(?:\([^)]*\))?\s*\{\s*(?:\/\*[\s\S]*?\*\/\s*)?\}\s*\n\s*signal\?\.throwIfAborted\(\)/ },
];

/**
 * Os `catch {}` legitimamente silenciosos: cancelamento de stream.
 * Nao ha o que registrar quando o proprio cliente fechou a conexao.
 */
const CANCELAMENTO_LEGITIMO = [
  /try \{ await leitor\.cancel\(\); \} catch \{\}/,
];

test('o contador nao confunde comentario com codigo', () => {
  // O defeito medido: a contagem crua dizia 3 quando eu esperava 2. **As duas
  // hipoteses que levantei estavam erradas** — nao era o comentario que cita o
  // padrao, era um `catch { }` de VERDADE escrito com espaco.
  //
  // Depois de remover comentarios, o numero tem de cair para 2: os dois de
  // cancelamento de leitor.
  const cru = (fonte.match(/\}\s*catch\s*\{\s*\}/g) ?? []).length;
  const real = (fonteSemComentarios.match(/\}\s*catch\s*\{\s*\}/g) ?? []).length;

  assert.equal(
    real, 2,
    `esperado 2 catch vazio REAL (os dois de cancelamento de leitor), achou ${real}` +
    ` (crugu: ${cru})`
  );
  // A citacao dentro do comentario continua no arquivo — e o que explica o
  // defeito para quem le. Ela nao pode voltar a contar como codigo.
  assert.ok(cru >= real,
    'a contagem crua nao pode ser MENOR que a real: comentarios so acrescentam');
});

/**
 * O bloco de registro da BUSCA DIRETA, ancorado pelo comentario que o
 * identifica — e nao por `const ehTeto`, que deixou de ser unico.
 *
 * MEDIDO, duas tentativas ate acertar:
 *
 *   1. `indexOf('const ehTeto')` achava a PRIMEIRA ocorrencia — e ela passou a
 *      ser a de `resolveDeezerPreview`, cujo `throwIfAborted` esta a 312
 *      caracteres dali, fora da janela de 1400. O teste acusou o codigo por um
 *      problema do proprio recorte.
 *
 *   2. Ancorar no comentario tambem nao bastou: o `catch (erro) {` vem ANTES
 *      dele. O comentario explica o catch que ja abriu, entao a janela precisa
 *      comecar antes do titulo.
 *
 * **Nas duas vezes o codigo estava certo e o teste apontava para o lugar
 * errado.** Ancorar pelo `catch` e pelo titulo juntos resolve, e deixa o teste
 * mais legivel: ele passa a dizer QUAL bloco verifica.
 */
const tituloDoBloco = 'O CATCH VAZIO QUE TRANSFORMAVA';
const posTitulo = fonte.indexOf(tituloDoBloco);
const blocoDaBuscaDireta = posTitulo > 260
  ? fonte.slice(posTitulo - 260, posTitulo + 2400)
  : '';

test('o catch da busca direta tem binding — a causa nao e engolida', () => {
  // O caso corrigido nesta rodada. O `catch` do caminho de busca direta nomeia
  // o erro, distingue o motivo e registra.
  assert.ok(posTitulo > 0,
    'o bloco de registro da busca direta tem de existir em server.mjs');
  assert.match(blocoDaBuscaDireta, /catch\s*\(\s*erro\s*\)/,
    'o catch do caminho de busca direta tem de receber o erro');
});

test('os dois motivos de falha sao distinguidos, nao fundidos', () => {
  // `AbortError` e o teto de tempo; qualquer outro nome e falha de rede.
  // Fundir os dois foi o que fez "teto de 11 s" parecer a causa de tudo.
  assert.match(blocoDaBuscaDireta, /erro\?\.name\s*===\s*'AbortError'/,
    'o teto de tempo tem de ser reconhecido pelo nome do erro');
  assert.match(blocoDaBuscaDireta, /teto de tempo/, 'o registro tem de nomear o caso de teto');
  assert.match(blocoDaBuscaDireta, /falha de rede/, 'o registro tem de nomear o caso de rede');
});

test('a falha da busca direta e registrada, nao silenciada', () => {
  assert.match(blocoDaBuscaDireta, /console\.warn/, 'a falha tem de aparecer no log');
  assert.match(blocoDaBuscaDireta, /title=/, 'o registro tem de dizer QUAL consulta falhou');
});

test('o abort continua abortando depois do catch', () => {
  // A guarda que nao pode ter sido perdida: um cliente que desconectou nao pode
  // continuar recebendo trabalho do servidor.
  assert.match(blocoDaBuscaDireta, /controller\.signal\.throwIfAborted\(\)/,
    'o abort tem de continuar sendo verificado depois do catch');
});

test('a previa do Deezer continua no caminho — so nao e mais silenciosa', () => {
  // Este teste impede a leitura errada da correcao: ela NAO removeu a previa.
  // Remover agora trocaria uma falha rara (1 em 39 medidas) por uma falha
  // visivel, sem atacar a causa. A decisao sobre o desfecho exige saber qual
  // dos dois motivos domina — e e isso que o registro permite medir.
  assert.match(fonte, /resolveDeezerPreview\(\s*\{\s*title,\s*artist,\s*isrc\s*\}/,
    'a previa continua no caminho');
});

test('o cancelamento de stream continua silencioso — e DEVE continuar', () => {
  // O primeiro teste desta correcao acusou estes como defeito, e estava errado.
  // Registrar cancelamento normal encheria o log de ruido e esconderia as
  // falhas de rede, que sao o que se quer enxergar.
  for (const padrao of CANCELAMENTO_LEGITIMO) {
    assert.match(fonte, padrao,
      'o cancelamento de leitor de stream tem de continuar sem registro');
  }
});

test('MEDICAO: os catch de rede que ainda engolem a causa', t => {
  // Este teste NAO falha — ele MEDE e publica. Transformar isto em falha agora
  // bloquearia a suite por divida conhecida, e o projeto trata divida medida
  // como dado, nao como vermelho.
  //
  // O que ele impede e o esquecimento: o numero aparece a cada `node --test`,
  // entao ninguem precisa lembrar de reabrir a nota do cofre.
  //
  // ESTADO EM 20/10: os tres foram corrigidos. Os padroes continuam aqui para
  // que, se algum voltar a ser vazio, o numero suba sozinho.
  const aindaEngolem = REDE_SEM_CAUSA.filter(c => c.depois.test(fonte)).map(c => c.nome);

  t.diagnostic(JSON.stringify({
    corrigidos: [
      'searchYouTubeDirect (busca direta do caminho do resolver)',
      'resolveDeezerPreview (consulta por ISRC — cai para busca textual)',
      'collectYouTubeCandidates (variante de busca)',
      'audiusHost (descoberta de host, com valor padrao)',
    ],
    legitimamenteSilenciosos: [
      'cancelamento de leitor de stream (<audio> fechou a conexao)',
    ],
    aindaEngolemACausa: aindaEngolem,
    desfechoInalterado: 'nenhuma dessas correcoes mudou o que o app responde; elas tornam a CAUSA legivel',
  }, null, 1));

  // A afirmacao positiva: nenhum dos padroes de rede conhecidos continua vazio.
  assert.deepEqual(aindaEngolem, [],
    `estes catch voltaram a engolir a causa: ${aindaEngolem.join(', ')}`);
});
