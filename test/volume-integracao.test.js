// Teste de INTEGRACAO: o volume atravessa o app de verdade?
//
// ===========================================================================
// POR QUE ESTE TESTE EXISTE, e por que os outros nao bastam
// ===========================================================================
// `volume.test.js` e `volume-audio.test.js` provam que os MODULOS funcionam.
// **Nenhum deles prova que o app os USA.**
//
// Este projeto ja pagou por essa diferenca: o `offlineStreamUrl` foi usado em
// `app.js` **sem import**, e os 693 testes da epoca nao pegaram — porque o
// caminho era assincrono e nenhum teste o exercitava. Esta registrado no
// ADR-004: *"codigo assincrono sem teste e codigo que a suite nao protege"*.
//
// Aqui a prova e por ANALISE ESTATICA do `app.js` — a mesma tecnica que o
// `sw.test.js` usa para comparar o pre-cache com o grafo de imports. E o
// unico jeito de provar integracao sem um navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const raiz = new URL('../', import.meta.url);
const app = await readFile(new URL('src/app.js', raiz), 'utf8');

/** As linhas de `app.js`, para os testes poderem falar de LINHA, nao de indice. */
const linhas = app.split('\n');

/** Remove comentarios de linha para nao acusar codigo que esta comentado. */
function semComentarios(texto) {
  return texto.replace(/(^|[^:])\/\/.*$/gm, '$1');
}
const appSemComentarios = semComentarios(app);

// ---------------------------------------------------------------------------
// 1. O IMPORT EXISTE
// ---------------------------------------------------------------------------
test('app.js importa o dono de volume e o adaptador', () => {
  // Sem o import, `donoDoVolume` seria um ReferenceError em runtime — e a
  // suite nao veria, porque `app.js` nao e executado em Node.
  assert.match(app, /import\s*\{[^}]*criarDonoDeVolume[^}]*\}\s*from\s*["']\.\/volume\.mjs/,
    'falta o import de criarDonoDeVolume de volume.mjs');
  assert.match(app, /import\s*\{[^}]*destinosDeVolume[^}]*\}\s*from\s*["']\.\/volume-audio\.mjs/,
    'falta o import de destinosDeVolume de volume-audio.mjs');
});

// ---------------------------------------------------------------------------
// 2. NAO HA MAIS ESCRITA DIRETA EM `audio.volume`
// ---------------------------------------------------------------------------
test('nenhum ponto do app escreve em audio.volume para MUDAR o volume', () => {
  // ESTE E O TESTE QUE PROTEGE A MIGRACAO.
  //
  // Antes eram OITO pontos. Cada um deles seria um ponto que, no dia em que o
  // Web Audio assumir a saida, **pararia de funcionar em silencio**: o valor
  // seria escrito, o slider se moveria, e o som nao mudaria.
  //
  // Uma escrita direta remanescente nao e "estilo pior" — e o defeito inteiro
  // de volta, so que escondido num lugar so.
  const escritas = [...appSemComentarios.matchAll(/audio\.volume\s*=/g)];
  assert.equal(escritas.length, 0,
    `ha ${escritas.length} escrita(s) direta(s) em audio.volume; todas devem passar pelo donoDoVolume`);
});

test('a leitura do volume vem do dono, nao do elemento', () => {
  // Depois do Web Audio, `audio.volume` deixa de refletir a realidade. Ler do
  // elemento devolveria o valor nativo (1) e a interface mentiria.
  assert.match(appSemComentarios, /volume:\s*\(\)\s*=>\s*donoDoVolume\.valor/,
    'a API `volume()` precisa ler do dono');
});

test('NENHUMA leitura de audio.volume sobra no app', () => {
  // =======================================================================
  // ESTE TESTE NASCEU DE UM DEFEITO REAL — e o anterior NAO o pegou
  // =======================================================================
  // MEDIDO em 20/10/2026: tres linhas ainda liam `audio.volume`:
  //
  //   L778  volume: audio.volume,                                    (sessao)
  //   L2469 onReady: (event) => { event.target.setVolume(Math.round(audio.volume * 100)); ... }
  //   L2491 youtubePlayer.setVolume?.(Math.round(audio.volume * 100));
  //
  // **O teste da ESCRITA passou** — porque ele procurava `audio.volume =`, e
  // todas as tres eram LEITURAS.
  //
  // E o defeito e pior que uma inconsistencia: a `L778` SALVA a sessao com um
  // volume que pode nao ser o que esta soando, e o restauro traria o valor
  // errado. A `L2469` roda no `onReady` do player do YouTube e mandaria um
  // volume dessincronizado.
  //
  // **A licao:** o teste anterior media a LEMBRANCA do defeito (a forma exata
  // `youtubePlayer?.setVolume?.`), nao a PROPRIEDADE. A `L2491` tinha
  // `youtubePlayer.setVolume?.` — sem o `?.` depois de `youtubePlayer` — e
  // passava por baixo do detector.
  //
  // Este teste mede a PROPRIEDADE: **nenhuma mencao a `audio.volume`**, seja
  // leitura ou escrita.
  const mencoes = [...appSemComentarios.matchAll(/audio\.volume/g)];
  assert.equal(mencoes.length, 0,
    `ha ${mencoes.length} mencao(oes) a audio.volume no app; o dono e a fonte de verdade. ` +
    'Linhas: ' + linhas.map((l, i) => (/audio\.volume/.test(l) && !/^\s*(\/\/|\*)/.test(l) ? i + 1 : 0))
      .filter(Boolean).join(', '));
});

// ---------------------------------------------------------------------------
// 3. O ESPELHAMENTO MANUAL PARA O YOUTUBE NAO EXISTE MAIS
// ---------------------------------------------------------------------------
test('nao ha mais setVolume espelhado a mao para o player do YouTube', () => {
  // MOTIVO MEDIDO: eram QUATRO copias de
  //     `youtubePlayer?.setVolume?.(Math.round(audio.volume * 100))`
  // Se uma manutencao esquecesse UMA delas, o player do YouTube ficaria
  // dessincronizado do `<audio>`, e o usuario ouviria DOIS volumes diferentes
  // conforme a faixa viesse do YouTube ou de outra fonte.
  //
  // =======================================================================
  // A PROPRIEDADE E "NAO LER DE audio.volume", NAO "NAO CHAMAR setVolume"
  // =======================================================================
  // Duas correcoes de detector, e a segunda e a que importa:
  //
  // 1. A versao inicial procurava `youtubePlayer\?\.setVolume\?\.` — com os
  //    DOIS opcionais. A copia que sobrou tinha outra forma
  //    (`youtubePlayer.setVolume?.`), e passou por baixo.
  //
  // 2. Ao endurecer para "nenhum setVolume", o detector acusou DUAS chamadas
  //    que sao LEGITIMAS e necessarias:
  //
  //      L2482  event.target.setVolume(...)   no `onReady` — o player acabou
  //             de nascer, e o adaptador ainda nao foi notificado
  //      L2506  youtubePlayer.setVolume(...)  manda o volume ao TROCAR de
  //             faixa, antes de tocar (o adaptador so reage a MUDANCAS)
  //
  //    **As duas ja leem de `donoDoVolume.valor`.** O defeito nunca foi a
  //    existencia do `setVolume` — era a LEITURA de `audio.volume`.
  //
  // Essa propriedade ja esta travada pelo teste anterior, que proibe QUALQUER
  // mencao a `audio.volume`. Aqui o que se garante e que o ARGUMENTO do
  // `setVolume` vem do dono.
  const chamadas = [...appSemComentarios.matchAll(/(?:youtubePlayer\.|event\.target\.)setVolume\??\.?\(([^)]*)\)/g)];
  assert.ok(chamadas.length >= 1, 'o volume precisa ser inicializado ao menos uma vez');

  for (const chamada of chamadas) {
    assert.match(chamada[1], /donoDoVolume\.valor/,
      `o argumento do setVolume precisa vir do dono, e veio "${chamada[1].trim()}"`);
    assert.doesNotMatch(chamada[1], /audio\.volume/,
      'o argumento do setVolume nao pode ler de audio.volume');
  }
});

// ---------------------------------------------------------------------------
// 4. O DONO E CRIADO ANTES DO PRIMEIRO USO
// ---------------------------------------------------------------------------
test('o dono e criado antes de qualquer uso — sem ReferenceError por TDZ', () => {
  // `const` em TDZ LANCA. Se o dono fosse usado numa linha anterior a sua
  // criacao, seria `ReferenceError` — e so naquele caminho de execucao.
  //
  // Eu quase registrei isso como defeito olhando dois numeros de linha fora de
  // ordem dentro de uma FUNCAO. A funcao podia ser chamada em qualquer lugar;
  // a ordem que importa e a do MODULO.
  const criacao = linhas.findIndex((l) => /const\s+donoDoVolume\s*=/.test(l));
  assert.ok(criacao >= 0, 'o dono precisa ser criado com `const donoDoVolume =`');

  // Usos em nivel de MODULO (fora de qualquer funcao): a criacao tem de vir
  // antes. Usos dentro de funcoes sao seguros em qualquer posicao, porque
  // rodam depois do modulo carregar.
  const registro = linhas.findIndex((l) => /donoDoVolume\.registrar\(/.test(l));
  assert.ok(registro > criacao, 'o registro dos destinos tem de vir depois da criacao');

  // E o `definir` da restauracao de sessao esta DENTRO de uma funcao — entao
  // nao ha ordem a exigir, so a garantia de que a funcao nao roda antes.
  assert.match(appSemComentarios, /function\s+restorePlaybackSession/,
    'o uso na restauracao esta dentro de restorePlaybackSession');
});

// ---------------------------------------------------------------------------
// 5. O SERVICE WORKER CONHECE OS MODULOS
// ---------------------------------------------------------------------------
test('os dois modulos estao no SHELL do sw.js', async () => {
  // MEDIDO: eu adicionei os imports e esqueci o SHELL. O `sw.test.js` pegou —
  // mas este teste aqui deixa o motivo explicito e perto do codigo.
  //
  // Sem eles no pre-cache: o volume funcionaria ONLINE e ficaria INERTE sem
  // rede. O slider desenharia (o HTML esta no shell), o usuario arrastaria,
  // e nada mudaria — porque o modulo que sabe APLICAR nao existiria.
  const sw = await readFile(new URL('sw.js', raiz), 'utf8');
  assert.match(sw, /"\.\/src\/volume\.mjs\?v=\d+"/, 'volume.mjs precisa estar no SHELL');
  assert.match(sw, /"\.\/src\/volume-audio\.mjs\?v=\d+"/, 'volume-audio.mjs precisa estar no SHELL');
});

test('a versao no SHELL e a MESMA do import em app.js', async () => {
  // A URL e a chave do CacheStorage. `?v=73` e `?v=70` sao entradas
  // diferentes — uma divergencia faz o modulo nao existir offline, e a falha
  // so aparece sem rede.
  const sw = await readFile(new URL('sw.js', raiz), 'utf8');
  for (const modulo of ['volume', 'volume-audio']) {
    const noApp = app.match(new RegExp(`\\./${modulo}\\.mjs\\?v=(\\d+)`));
    const noSw = sw.match(new RegExp(`\\./src/${modulo}\\.mjs\\?v=(\\d+)`));
    assert.ok(noApp, `${modulo}.mjs precisa ser importado com ?v= em app.js`);
    assert.ok(noSw, `${modulo}.mjs precisa estar no SHELL com ?v=`);
    assert.equal(noSw[1], noApp[1],
      `${modulo}.mjs: app.js pede v=${noApp[1]} e o sw.js pre-cacheia v=${noSw[1]}`);
  }
});

// ---------------------------------------------------------------------------
// 6. OS CAMINHOS DO USUARIO PASSAM PELO DONO
// ---------------------------------------------------------------------------
test('os quatro caminhos do usuario usam o dono', () => {
  // Cada um destes era uma escrita a mao com o espelhamento para o YouTube.
  // Se um voltar a ser escrito a mao, o volume fica dessincronizado por ele.
  const caminhos = [
    { nome: 'slider (input)', padrao: /playerVolume\.addEventListener\("input"[\s\S]{0,400}?donoDoVolume\.definir/ },
    { nome: 'tecla Ctrl+ArrowUp', padrao: /ArrowUp"[\s\S]{0,200}?donoDoVolume\.ajustar\(0\.05\)/ },
    { nome: 'tecla Ctrl+ArrowDown', padrao: /ArrowDown"[\s\S]{0,200}?donoDoVolume\.ajustar\(-0\.05\)/ },
    { nome: 'restauracao de sessao', padrao: /donoDoVolume\.definir\(restored\.volume\)/ },
    { nome: 'API setVolume', padrao: /setVolume:[\s\S]{0,200}?donoDoVolume\.definir/ },
  ];
  for (const { nome, padrao } of caminhos) {
    assert.match(appSemComentarios, padrao, `o caminho "${nome}" nao passa pelo donoDoVolume`);
  }
});

// ---------------------------------------------------------------------------
// 7. A INTERFACE E A PERSISTENCIA ACOMPANHAM QUALQUER MUDANCA
// ---------------------------------------------------------------------------
test('aoMudar grava o slider e o localStorage — os dois', () => {
  // Antes, cada um dos oito pontos tinha de lembrar de gravar os dois. Esquecer
  // o localStorage fazia o volume voltar ao antigo no proximo boot; esquecer o
  // slider deixava a interface mostrando outro valor.
  //
  // Com o `aoMudar`, e impossivel mudar o volume sem que os dois acompanhem.
  const bloco = appSemComentarios.match(/aoMudar:\s*\(valor\)\s*=>\s*\{[\s\S]{0,300}?\}/);
  assert.ok(bloco, 'o dono precisa de um `aoMudar`');
  assert.match(bloco[0], /playerVolume\.value\s*=/, 'o aoMudar precisa atualizar o slider');
  assert.match(bloco[0], /localStorage\.setItem\(VOLUME_KEY/, 'o aoMudar precisa persistir');
});

test('nao ha caminho PARALELO escrevendo o slider por fora do dono', () => {
  // MEDIDO em 20/10/2026: a restauracao de sessao chamava
  // `donoDoVolume.definir(restored.volume)` — e o `aoMudar` ja escrevia o
  // slider — e logo depois escrevia o slider DE NOVO, a mao.
  //
  // Duas fontes de verdade para o mesmo pixel. Se o dono um dia normalizar ou
  // limitar o valor, o slider mostraria o valor CRU e a interface mentiria
  // sobre o volume que esta realmente tocando.
  //
  // O slider so pode ser escrito em DOIS lugares: pelo `aoMudar` do dono, e
  // pelo proprio handler de `input` (que le do elemento para o dono, nao o
  // contrario).
  const escritas = [...appSemComentarios.matchAll(/playerVolume\.value\s*=/g)];
  assert.equal(escritas.length, 1,
    `ha ${escritas.length} escrita(s) em playerVolume.value; so o aoMudar pode escrever o slider`);
  assert.match(appSemComentarios, /aoMudar:[\s\S]{0,300}?playerVolume\.value\s*=/,
    'essa unica escrita tem de estar dentro do aoMudar');
});
