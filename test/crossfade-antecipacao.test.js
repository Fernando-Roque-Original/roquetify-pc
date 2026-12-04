// Os testes da ANTECIPACAO — e o defeito que ela existe para impedir.
//
// ===========================================================================
// O DEFEITO: O CROSSFADE QUE TOCA A FAIXA ERRADA
// ===========================================================================
// O crossfade precisa da URL da proxima faixa antes do fim da atual. Se ele
// usar uma URL que **envelheceu** — porque o usuario reordenou a fila, pulou
// para outra faixa, ou apagou a proxima — ele toca **a faixa errada**.
//
// **Com som, sem erro, e sem forma de o usuario saber que foi o app.**
//
// E o mesmo padrao do `queue-continuation.mjs:64-65`: o resultado guardado
// carrega a **geracao** de quando foi pedido, e resultado de geracao antiga e
// descartado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarAntecipacao, ANTECEDENCIA_PADRAO } from '../src/crossfade-antecipacao.mjs';

const A = { id: 'a', name: 'Faixa A' };
const B = { id: 'b', name: 'Faixa B' };
const C = { id: 'c', name: 'Faixa C' };

/** Uma faixa de 200 s, parada no segundo pedido. */
const naFaixa = (posicao, extra = {}) => ({
  proxima: B, posicaoSegundos: posicao, duracaoSegundos: 200, isLive: false, crossfadeSegundos: 0, ...extra,
});

// ---------------------------------------------------------------------------
// 1. A JANELA — o portao que hoje desliga a antecipacao
// ---------------------------------------------------------------------------
test('longe do fim, nao pede a proxima', () => {
  // MEDIDO: `JANELA_PREFETCH = 15` (`app.js:2960`). Aos 100 s de uma faixa de
  // 200 s faltam 100 s — nao ha por que gastar rede agora.
  const a = criarAntecipacao();
  const r = a.devePedir(naFaixa(100));
  assert.equal(r.pedir, false);
  assert.equal(r.motivo, 'longe-do-fim', 'e diz POR QUE nao pediu');
});

test('na janela de 15 s, PEDE mesmo havendo proxima na fila', () => {
  // ESTE E O TESTE DO DEFEITO. O `app.js:2974` faz
  //     if (adjacentTrack(1)) return;
  // com o comentario *"se ha proxima, ela ja esta resolvida"*.
  //
  // **O comentario esta errado:** "ha proxima" significa que o ITEM existe, nao
  // que a URL esteja resolvida. E o crossfade precisa da URL.
  const a = criarAntecipacao();
  const r = a.devePedir(naFaixa(190));   // faltam 10 s < 15 s
  assert.equal(r.pedir, true, 'aqui e onde a antecipacao tem de acontecer');
  assert.equal(r.motivo, 'na-janela');
  assert.equal(r.item.id, 'b');
});

test('sem proxima, nao ha o que pedir', () => {
  const a = criarAntecipacao();
  const r = a.devePedir(naFaixa(199, { proxima: null }));
  assert.equal(r.pedir, false);
  assert.equal(r.motivo, 'sem-proxima');
});

test('ao vivo nao antecipa — nao ha fim para antecipar', () => {
  const a = criarAntecipacao();
  const r = a.devePedir(naFaixa(199, { isLive: true }));
  assert.equal(r.pedir, false);
  assert.equal(r.motivo, 'ao-vivo');
});

test('duracao desconhecida nao antecipa', () => {
  // Sem duracao nao ha "faltando N segundos" — e inventar um seria pior.
  for (const d of [0, -1, NaN, undefined, null]) {
    const a = criarAntecipacao();
    const r = a.devePedir(naFaixa(199, { duracaoSegundos: d }));
    assert.equal(r.pedir, false, `duracao ${d}`);
    assert.equal(r.motivo, 'sem-duracao');
  }
});

test('a mesma faixa nao e pedida duas vezes', () => {
  // Sem isto, cada `timeupdate` (4x por segundo) dispararia uma resolucao.
  const a = criarAntecipacao();
  assert.equal(a.devePedir(naFaixa(190)).pedir, true, 'a primeira pede');
  assert.equal(a.devePedir(naFaixa(191)).pedir, false, 'a segunda nao repete');
  assert.equal(a.devePedir(naFaixa(191)).motivo, 'ja-pedida');
});

// ---------------------------------------------------------------------------
// 2. A JANELA MUDA COM O CROSSFADE LIGADO
// ---------------------------------------------------------------------------
test('com crossfade de 8 s, a janela abre mais cedo', () => {
  // MOTIVO: a URL tem de estar pronta quando a JANELA DO FADE abrir, nao 15 s
  // antes do fim. O fade de 8 s + o pior caso de resolucao (4,0 s medido)
  // pedem uma janela de pelo menos 12 s.
  //
  // =======================================================================
  // CORRECAO DE UM ERRO MEU NO TESTE
  // =======================================================================
  // A primeira versao chamava `devePedir` DUAS VEZES na MESMA instancia, para
  // comparar com e sem crossfade. **A segunda chamada devolvia `ja-pedida`** —
  // porque a primeira ja tinha marcado `pedidoPara` — e o teste reprovava por
  // um motivo que nao era o que ele queria medir.
  //
  // **Uma instancia por condicao.** Comparar duas condicoes na mesma instancia
  // mede o ESTADO ACUMULADO, nao a condicao.
  const semFade = criarAntecipacao();
  const comFade = criarAntecipacao();

  // Aos 190 s de 200 s faltam 10 s.
  assert.equal(semFade.devePedir(naFaixa(190)).pedir, true,
    'sem crossfade, a janela e 15 s: a 10 s do fim, pede');
  assert.equal(comFade.devePedir(naFaixa(190, { crossfadeSegundos: 8 })).pedir, true,
    'com crossfade de 8 s, a janela e 12 s: a 10 s do fim, tambem pede');

  // E aos 185 s (faltam 15 s) as duas condicoes DIVERGEM — e e isso que a
  // janela do crossfade muda.
  const semFade2 = criarAntecipacao();
  const comFade2 = criarAntecipacao();
  assert.equal(semFade2.devePedir(naFaixa(185)).pedir, true,
    'sem crossfade, a 15 s: na janela (15 <= 15)');
  assert.equal(comFade2.devePedir(naFaixa(185, { crossfadeSegundos: 8 })).pedir, false,
    'com crossfade de 8 s, a 15 s: a janela de 12 s ainda nao abriu');
});

// ---------------------------------------------------------------------------
// 3. A GERACAO — o resultado que envelheceu
// ---------------------------------------------------------------------------
test('resultado de geracao antiga e DESCARTADO', () => {
  // ESTE E O TESTE QUE IMPEDE TOCAR A FAIXA ERRADA.
  // O usuario reordena a fila enquanto a resolucao esta em curso.
  const a = criarAntecipacao();
  const g = a.geracao;
  a.devePedir(naFaixa(190));

  a.invalidar('fila-reordenada');   // a fila mudou

  const aceitou = a.guardar({ geracaoDoPedido: g, item: B, url: 'ytmusic:bbb' });
  assert.equal(aceitou, false, 'a URL de antes da reordenacao NAO pode ser aceita');
  assert.equal(a.temPronta, false, 'nada ficou pronto');
});

test('resultado da geracao CERTA e aceito', () => {
  const a = criarAntecipacao();
  a.devePedir(naFaixa(190));
  const g = a.geracao;
  assert.equal(a.guardar({ geracaoDoPedido: g, item: B, url: 'ytmusic:bbb' }), true);
  assert.equal(a.temPronta, true);
});

test('cada invalidacao sobe a geracao', () => {
  const a = criarAntecipacao();
  const g0 = a.geracao;
  a.invalidar('troca-manual');
  assert.ok(a.geracao > g0, 'a geracao avanca — e o que descarta o callback obsoleto');
});

test('a invalidacao registra o motivo', () => {
  const a = criarAntecipacao();
  a.invalidar('pulo-manual');
  assert.equal(a.motivoDoUltimoCancelamento, 'pulo-manual');
});

test('invalidar descarta o que estava pronto', () => {
  const a = criarAntecipacao();
  a.devePedir(naFaixa(190));
  a.guardar({ geracaoDoPedido: a.geracao, item: B, url: 'ytmusic:bbb' });
  assert.equal(a.temPronta, true);

  a.invalidar('fila-mudou');
  assert.equal(a.temPronta, false, 'a URL guardada foi descartada');
});

// ---------------------------------------------------------------------------
// 4. GUARDAR — entradas invalidas
// ---------------------------------------------------------------------------
test('guardar recusa URL vazia ou item sem id', () => {
  const a = criarAntecipacao();
  a.devePedir(naFaixa(190));
  const g = a.geracao;
  for (const ruim of [null, undefined, '', 0]) {
    assert.equal(a.guardar({ geracaoDoPedido: g, item: B, url: ruim }), false,
      `url ${JSON.stringify(ruim)} nao pode ser aceita`);
  }
  assert.equal(a.guardar({ geracaoDoPedido: g, item: {}, url: 'x' }), false,
    'item sem id nao pode ser aceito');
});

// ---------------------------------------------------------------------------
// 5. ESTA PRONTA / CONSUMIR — e o caminho LENTO
// ---------------------------------------------------------------------------
test('estaPronta devolve false para a faixa ATUAL', () => {
  // A URL guardada e da PROXIMA. Se a atual mudou para aquela faixa, o
  // resultado deixou de ser "a proxima" — e consumi-lo tocaria a mesma faixa
  // duas vezes.
  const a = criarAntecipacao();
  a.devePedir(naFaixa(190));
  a.guardar({ geracaoDoPedido: a.geracao, item: B, url: 'ytmusic:bbb' });
  assert.equal(a.estaPronta(A), true, 'para A, B e a proxima');
  assert.equal(a.estaPronta(B), false, 'para B, B NAO e a proxima');
});

test('consumir devolve item e url quando ha resultado', () => {
  const a = criarAntecipacao();
  a.devePedir(naFaixa(190));
  a.guardar({ geracaoDoPedido: a.geracao, item: B, url: 'ytmusic:bbb' });
  const r = a.consumir(A);
  assert.equal(r.item.id, 'b');
  assert.equal(r.url, 'ytmusic:bbb');
});

test('consumir devolve null quando nao ha — e o caminho LENTO assume', () => {
  // **Este e o comportamento seguro.** Sem resultado pronto, o app tem de
  // seguir o caminho de hoje (resolver no `ended`), nao tocar nada.
  const a = criarAntecipacao();
  assert.equal(a.consumir(A), null, 'sem nada pronto');
  a.devePedir(naFaixa(190));
  assert.equal(a.consumir(A), null, 'pedida mas nao resolvida');
});

// ---------------------------------------------------------------------------
// 6. deveFazerFade — a decisao do AUDIO, separada da decisao da REDE
// ---------------------------------------------------------------------------
test('sem a URL pronta, o fade NAO comeca', () => {
  // Sao duas perguntas diferentes e junta-las faria uma mascarar a outra:
  //   - "vale pedir a proxima agora?"  -> rede
  //   - "vale comecar o fade agora?"   -> audio
  //
  // E o fade exige a URL: sem ela o `audioB` nao tem o que tocar, e o fade
  // seria entre a faixa atual e o SILENCIO.
  const a = criarAntecipacao();
  const r = a.deveFazerFade({
    proxima: B, posicaoSegundos: 195, duracaoSegundos: 200, crossfadeSegundos: 8, isLive: false,
  });
  assert.equal(r.fazer, false);
  assert.equal(r.motivo, 'url-nao-pronta');
});

test('com a URL pronta e na janela, o fade comeca', () => {
  const a = criarAntecipacao();
  a.devePedir(naFaixa(190, { crossfadeSegundos: 8 }));
  a.guardar({ geracaoDoPedido: a.geracao, item: B, url: 'ytmusic:bbb' });

  const r = a.deveFazerFade({
    proxima: B, posicaoSegundos: 195, duracaoSegundos: 200, crossfadeSegundos: 8, isLive: false,
  });
  assert.equal(r.fazer, true, 'a 5 s do fim, com fade de 8 s: na janela');
  assert.equal(r.motivo, 'na-janela-do-fade');
});

test('com a URL pronta mas FORA da janela, o fade espera', () => {
  const a = criarAntecipacao();
  a.devePedir(naFaixa(190, { crossfadeSegundos: 8 }));
  a.guardar({ geracaoDoPedido: a.geracao, item: B, url: 'ytmusic:bbb' });

  const r = a.deveFazerFade({
    proxima: B, posicaoSegundos: 100, duracaoSegundos: 200, crossfadeSegundos: 8, isLive: false,
  });
  assert.equal(r.fazer, false, 'a 100 s do fim, com fade de 8 s: longe');
  assert.equal(r.motivo, 'fora-da-janela');
});

test('crossfade desligado nunca faz fade, mesmo com a URL pronta', () => {
  // O PADRAO E DESLIGADO. Um `fazer: true` aqui ligaria o Web Audio sem o
  // usuario pedir — e `audio.volume` pararia de funcionar.
  const a = criarAntecipacao();
  a.devePedir(naFaixa(190));
  a.guardar({ geracaoDoPedido: a.geracao, item: B, url: 'ytmusic:bbb' });
  const r = a.deveFazerFade({
    proxima: B, posicaoSegundos: 199, duracaoSegundos: 200, crossfadeSegundos: 0, isLive: false,
  });
  assert.equal(r.fazer, false);
});

// ---------------------------------------------------------------------------
// 7. A CONSTANTE
// ---------------------------------------------------------------------------
test('a antecedencia padrao e 15 s, a mesma do JANELA_PREFETCH', () => {
  // MEDIDO: `app.js:2960` — `const JANELA_PREFETCH = 15`.
  // Manter o mesmo numero evita duas janelas diferentes competindo.
  assert.equal(ANTECEDENCIA_PADRAO, 15);
});
