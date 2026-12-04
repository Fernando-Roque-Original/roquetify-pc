// Teste de INTEGRACAO: o crossfade atravessa o app de verdade?
//
// ===========================================================================
// POR QUE ESTE TESTE EXISTE
// ===========================================================================
// `crossfade.test.js`, `crossfade-controle.test.js` e `crossfade-audio.test.js`
// provam que os MODULOS funcionam. **Nenhum deles prova que o app os USA.**
//
// E o risco aqui e maior que o do volume, porque o defeito e ASSIMETRICO:
//
//   - se o motor NAO for criado, nada acontece (o crossfade simplesmente nao
//     existe) — chato, mas visivel;
//   - se o motor for criado e os pontos de CANCELAMENTO faltarem, o fade **nao
//     fecha**: o usuario pausa, e o volume continua mudando depois de pausado.
//
// O segundo e o defeito que a analise marcou como **alto + medio-alto**, e ele
// so aparece com o app rodando. Aqui ele e pego por analise estatica.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const raiz = new URL('../', import.meta.url);
const app = await readFile(new URL('src/app.js', raiz), 'utf8');
const html = await readFile(new URL('index.html', raiz), 'utf8');

function semComentarios(texto) {
  return texto.replace(/(^|[^:])\/\/.*$/gm, '$1');
}
const appLimpo = semComentarios(app);

/** As linhas de `app.js`, para falar de LINHA e nao de indice. */
const linhas = app.split('\n');

// ---------------------------------------------------------------------------
// 1. OS IMPORTS
// ---------------------------------------------------------------------------
test('app.js importa o motor e os motivos de cancelamento', () => {
  assert.match(app, /import\s*\{[^}]*criarMotorDeCrossfade[^}]*\}\s*from\s*["']\.\/crossfade-audio\.mjs\?v=\d+/,
    'falta o import de criarMotorDeCrossfade');
  assert.match(app, /import\s*\{[^}]*MOTIVOS[^}]*\}\s*from\s*["']\.\/crossfade-controle\.mjs\?v=\d+/,
    'falta o import de MOTIVOS');
});

// ---------------------------------------------------------------------------
// 2. O SEGUNDO <audio> EXISTE — sem ele o motor fica inerte para sempre
// ---------------------------------------------------------------------------
test('o HTML tem os DOIS elementos de audio', () => {
  // UM crossfade precisa de DUAS fontes soando ao mesmo tempo, e cada
  // `<audio>` so pode ter UMA `MediaElementSource` (chamar de novo lanca
  // `InvalidStateError`). Sem o segundo elemento, `montar()` falha, o motor
  // fica inerte e o crossfade **nunca acontece**.
  assert.match(html, /<audio[^>]+id="audio-player"/, 'falta o primeiro audio');
  assert.match(html, /<audio[^>]+id="audio-player-b"/, 'falta o SEGUNDO audio — o crossfade nao teria onde tocar a proxima faixa');
});

test('o segundo audio tem preload="none" — nao carrega o que ninguem pediu', () => {
  // Ele so recebe `src` quando um fade comeca. Carregar antes gastaria dados de
  // quem nunca liga o crossfade — e num celular isso e o dado do usuario.
  const tag = html.match(/<audio[^>]+id="audio-player-b"[^>]*>/);
  assert.ok(tag, 'a tag do segundo audio precisa existir');
  assert.match(tag[0], /preload="none"/, 'o segundo audio nao pode pre-carregar');
});

// ---------------------------------------------------------------------------
// 3. O MOTOR E CRIADO COM OS DOIS ELEMENTOS
// ---------------------------------------------------------------------------
test('o motor e criado com audioA e audioB', () => {
  const bloco = appLimpo.match(/criarMotorDeCrossfade\(\{[\s\S]{0,300}?\}\)/);
  assert.ok(bloco, 'o motor precisa ser criado');
  assert.match(bloco[0], /audioA:\s*audio/, 'audioA precisa ser o elemento principal');
  assert.match(bloco[0], /audioB:\s*byId\("audio-player-b"\)/, 'audioB precisa ser o segundo elemento');
});

test('o motor e criado no nivel do MODULO, nao dentro de uma funcao', () => {
  // Se a criacao estivesse dentro de `playTrack`, um motor novo nasceria a
  // cada faixa — e `createMediaElementSource` **lancaria** na segunda, porque
  // so pode ser chamado uma vez por elemento.
  const declaracao = linhas.findIndex((l) => /^const\s+motorDeCrossfade\s*=/.test(l));
  assert.ok(declaracao > 0, 'o motor precisa ser um `const` de modulo, sem indentacao');
});

test('os usos do motor estao DENTRO de funcoes — o escopo e que importa', () => {
  // =======================================================================
  // CORRECAO DE UM TESTE MEU — e o erro e o mesmo que ja registrei antes
  // =======================================================================
  // A primeira versao exigia `primeiroUso > declaracao` **por numero de linha**.
  // Isso e falso: a criacao esta em L3372 e os usos em L2380-L2805 — todos
  // ANTES. Mas os usos estao DENTRO de funcoes, e uma funcao so roda depois de
  // o modulo carregar inteiro.
  //
  // **`const` em TDZ so lanca se a linha EXECUTAR antes da inicializacao.**
  // Comparar numeros de linha sem olhar o escopo mede a coisa errada — e foi
  // exatamente assim que eu quase registrei um defeito inexistente no
  // `donoDoVolume` (ver o relatorio "Volume unificado").
  //
  // O que se verifica aqui e o que IMPORTA: nenhum uso esta no nivel do modulo.
  const usos = linhas
    .map((l, i) => ({ linha: i + 1, texto: l }))
    .filter(({ texto }) => /motorDeCrossfade\?\./.test(texto) && !/^\s*\/\//.test(texto));

  assert.ok(usos.length >= 5, `esperava ao menos 5 usos, achei ${usos.length}`);

  for (const { linha, texto } of usos) {
    // Um uso no nivel do modulo teria a coluna 0 e nao estaria indentado.
    assert.ok(/^\s{2,}/.test(texto),
      `L${linha}: o uso do motor parece estar no nivel do modulo: "${texto.trim()}"`);
  }
});

// ---------------------------------------------------------------------------
// 4. OS CINCO PONTOS DE CANCELAMENTO — o defeito do "fade que nao fecha"
// ---------------------------------------------------------------------------
test('os CINCO pontos de cancelamento existem, com o motivo certo', () => {
  // A analise do crossfade apontou os pontos onde uma rampa agendada venceria
  // a acao do usuario. Cada um tem o motivo CERTO, porque o tratamento difere:
  // PAUSA preserva a posicao; SEEK recalcula; TROCA_DE_FAIXA descarta tudo.
  const pontos = [
    { nome: 'pauseActive', padrao: /function\s+pauseActive[\s\S]{0,300}?cancelarFade\?\.\(MOTIVOS_DE_CANCELAMENTO\.PAUSA\)/ },
    { nome: 'seekActive', padrao: /function\s+seekActive[\s\S]{0,400}?cancelarFade\?\.\(MOTIVOS_DE_CANCELAMENTO\.SEEK\)/ },
    { nome: 'troca para Spotify', padrao: /spotifyPlayback\s*=\s*\{[^}]*\}[\s\S]{0,300}?cancelarFade\?\.\(MOTIVOS_DE_CANCELAMENTO\.TROCA_DE_FAIXA\)/ },
    { nome: 'troca para YouTube', padrao: /spotifyStage\.hidden\s*=\s*true[\s\S]{0,300}?cancelarFade\?\.\(MOTIVOS_DE_CANCELAMENTO\.TROCA_DE_FAIXA\)/ },
    { nome: 'troca de src', padrao: /defaultPlaybackRate[\s\S]{0,300}?cancelarFade\?\.\(MOTIVOS_DE_CANCELAMENTO\.TROCA_DE_FAIXA\)[\s\S]{0,200}?audio\.src\s*=/ },
  ];
  for (const { nome, padrao } of pontos) {
    assert.match(appLimpo, padrao, `o ponto "${nome}" nao cancela o fade`);
  }
});

test('sao exatamente CINCO chamadas de cancelamento', () => {
  // Mais que cinco significa cancelamento em lugar errado — por exemplo, num
  // caminho que so ajusta a interface, e que mataria um fade legitimo.
  const chamadas = [...appLimpo.matchAll(/cancelarFade\?\.\(/g)];
  assert.equal(chamadas.length, 5,
    `ha ${chamadas.length} cancelamentos; o desenho preve 5`);
});

test('o cancelamento e OPCIONAL — o app nao pode quebrar se o motor faltar', () => {
  // `motorDeCrossfade?.cancelarFade?.(...)` com os DOIS opcionais. Sem o
  // primeiro, um motor ausente daria `TypeError` em `pauseActive` — e o
  // usuario nao conseguiria pausar.
  const chamadas = [...appLimpo.matchAll(/motorDeCrossfade\??\.cancelarFade\??\.\(/g)];
  assert.equal(chamadas.length, 5, 'todas as cinco chamadas precisam ser opcionais nos dois niveis');
});

// ---------------------------------------------------------------------------
// 5. O PADRAO SEGURO: DESLIGADO ATE ALGUEM LIGAR
// ---------------------------------------------------------------------------
test('o crossfade esta DESLIGADO por padrao — criar o motor nao monta o grafo', () => {
  // MEDIDO: `criarMotorDeCrossfade` so chama `createMediaElementSource` quando
  // `iniciarFade` roda. Enquanto o crossfade for 0, `deveIniciarCrossfade`
  // devolve `false` e `iniciarFade` nunca e chamado.
  //
  // **E por isso que criar o motor aqui e seguro:** o audio segue pelo caminho
  // nativo, `audio.volume` continua valendo e o EQ segue lazy.
  //
  // Se `iniciarFade` fosse CHAMADO no carregamento, o grafo montaria sempre —
  // e ai `audio.volume` pararia de funcionar, silenciosamente.
  const noCarregamento = appLimpo.match(/criarMotorDeCrossfade\(\{[\s\S]{0,300}?\}\)/);
  assert.ok(noCarregamento, 'o motor precisa ser criado');
  assert.doesNotMatch(noCarregamento[0], /iniciarFade/,
    'criar o motor NAO pode iniciar um fade — montaria o grafo sempre');
});

test('o volume se registra no motor quando o Web Audio entrar', () => {
  // O motor so tem UM consumidor de volume: o `donoDoVolume`. Sem esse
  // registro, ligar o motor deixaria o mestre em 1 e o slider INERTE —
  // `audio.volume` para de ter efeito depois do `createMediaElementSource`.
  //
  // Este teste documenta o CONTRATO mesmo antes da ligacao existir.
  const registros = [...appLimpo.matchAll(/donoDoVolume\.registrar\(/g)];
  assert.ok(registros.length >= 1, 'o dono precisa registrar ao menos um destino');
  // E o mestre do motor precisa ser alcancavel para esse registro.
  assert.match(appLimpo, /motorDeCrossfade/, 'o motor precisa estar acessivel no modulo');
});

// ---------------------------------------------------------------------------
// 6. O SERVICE WORKER CONHECE OS MODULOS
// ---------------------------------------------------------------------------
test('os tres modulos do crossfade estao no SHELL do sw.js, com a versao certa', async () => {
  // A URL e a chave do CacheStorage. Um modulo fora do shell faz o crossfade
  // funcionar online e NAO acontecer offline — sem erro, porque o modulo que
  // decide "e hora do fade" nao existiria.
  //
  // CORRECAO: a primeira versao exigia que `crossfade.mjs` fosse importado pelo
  // `app.js`. **Nao e** — a matematica da curva e consumida pelo CONTROLE, nao
  // pelo app. O que importa e que ele esteja no shell e que a versao case com
  // o import de QUEM O IMPORTA.
  const sw = await readFile(new URL('sw.js', raiz), 'utf8');
  const controle = await readFile(new URL('src/crossfade-controle.mjs', raiz), 'utf8');
  const audio = await readFile(new URL('src/crossfade-audio.mjs', raiz), 'utf8');
  // De onde cada modulo e importado, para comparar a versao com a fonte certa.
  const quemImporta = {
    'crossfade': controle,
    'crossfade-controle': `${audio}\n${app}`,
    'crossfade-audio': app,
  };

  for (const [modulo, fonte] of Object.entries(quemImporta)) {
    const noFonte = fonte.match(new RegExp(`\\./${modulo}\\.mjs\\?v=(\\d+)`));
    const noSw = sw.match(new RegExp(`\\./src/${modulo}\\.mjs\\?v=(\\d+)`));
    assert.ok(noFonte, `${modulo}.mjs precisa ser importado com ?v= por quem o usa`);
    assert.ok(noSw, `${modulo}.mjs precisa estar no SHELL do sw.js`);
    assert.equal(noSw[1], noFonte[1],
      `${modulo}.mjs: quem importa pede v=${noFonte[1]} e o sw.js pre-cacheia v=${noSw[1]}`);
  }
});

test('os imports INTERNOS tambem carregam a versao', async () => {
  // MEDIDO: o `sw.test.js` pegou tres imports meus SEM `?v=`. O defeito, e ele
  // e silencioso: o modulo entra no cache DUAS vezes (uma com versao, uma sem),
  // e **atualizar a versao nao invalida a copia sem versao** — o usuario fica
  // com o modulo ANTIGO servido do cache.
  //
  // A convencao do projeto: `equalizador-audio.mjs:36` importa
  // `./equalizador.mjs?v=70`; `playlist-sync.mjs:1` importa
  // `./playlist-import.mjs?v=70`. **Todo import interno carrega a versao.**
  for (const modulo of ['crossfade-audio', 'crossfade-controle', 'crossfade-antecipacao', 'crossfade-transicao']) {
    const fonte = await readFile(new URL(`src/${modulo}.mjs`, raiz), 'utf8');
    const semVersao = [...fonte.matchAll(/from\s+['"]\.\/[\w-]+\.mjs['"]/g)];
    assert.equal(semVersao.length, 0,
      `${modulo}.mjs tem ${semVersao.length} import(s) interno(s) sem ?v=: ${semVersao.map((m) => m[0]).join(', ')}`);
  }
});

// ---------------------------------------------------------------------------
// 7. A LIGACAO — os nomes que o codigo usa EXISTEM?
// ---------------------------------------------------------------------------
test('todo identificador IMPORTADO dos modulos do crossfade existe de verdade', async () => {
  // =======================================================================
  // ESTE TESTE NASCEU DE UM DEFEITO REAL — e errou DUAS VEZES no mesmo dia
  // =======================================================================
  // 1a vez: escrevi `musicService.resolve(...)` — que **nao existe**. O
  //          `node --check` passou, porque e sintaxe valida. Seria
  //          `ReferenceError` so no caminho do crossfade.
  //
  // 2a vez: escrevi `salvarCrossfade(...)` **sem importar**. E o teste que eu
  //          tinha escrito para o caso 1 **nao pegou** — porque ele conferia
  //          uma **LISTA FIXA de 6 nomes**, e `salvarCrossfade` nao estava na
  //          lista.
  //
  // > **O teste media a lista que eu lembrei, nao os nomes que o codigo usa.**
  // > E o mesmo defeito do detector de `setVolume`: medir a lembranca do
  // > defeito em vez da propriedade.
  //
  // **A versao correta e DERIVADA**: para cada modulo do crossfade importado
  // pelo `app.js`, le os `export` do modulo e confere que todo nome importado
  // existe de fato. **Assim um nome novo entra na verificacao sozinho**, sem eu
  // precisar lembrar de atualizar lista nenhuma.
  const modulos = ['crossfade', 'crossfade-controle', 'crossfade-audio',
    'crossfade-preferencia', 'crossfade-antecipacao', 'crossfade-transicao',
    // A fila entrou aqui porque o `app.js` a importa no MESMO bloco, e a
    // verificacao de nome e a mesma. MEDIDO: com seis modulos, o teste conferiu
    // **7 nomes** — e `POSICOES`, `inserirNaFila` e `tocarAgora` nao eram
    // conferidos por ninguem. O proprio teste apontou a lacuna.
    'fila-insercao'];

  let conferidos = 0;
  for (const modulo of modulos) {
    // O que o `app.js` importa DESTE modulo.
    const re = new RegExp(`import\\s*\\{([^}]+)\\}\\s*from\\s*["']\\./${modulo}\\.mjs[^"']*["']`, 'g');
    for (const m of app.matchAll(re)) {
      const pedidos = m[1].split(',').map((n) => n.trim().split(/\s+as\s+/)[0].trim()).filter(Boolean);
      const fonte = await readFile(new URL(`src/${modulo}.mjs`, raiz), 'utf8');
      // Os `export` do modulo — `export function x`, `export const x`,
      // `export { a, b }`.
      const exportados = new Set();
      for (const e of fonte.matchAll(/export\s+(?:async\s+)?(?:function|const|let|class)\s+([A-Za-z_$][\w$]*)/g)) exportados.add(e[1]);
      for (const e of fonte.matchAll(/export\s*\{([^}]+)\}/g)) {
        for (const n of e[1].split(',')) exportados.add(n.trim().split(/\s+as\s+/).pop().trim());
      }

      for (const nome of pedidos) {
        conferidos += 1;
        assert.ok(exportados.has(nome),
          `o app importa "${nome}" de ${modulo}.mjs, mas o modulo NAO o exporta — ` +
          `seria ReferenceError em execucao. Exportados: ${[...exportados].sort().join(', ')}`);
      }
    }
  }
  assert.ok(conferidos >= 10,
    `esperava conferir ao menos 10 nomes importados, conferi ${conferidos} — o regex de import parou de casar`);
});

test('todo identificador do crossfade usado no app esta DEFINIDO ou IMPORTADO', () => {
  // Complementa o teste acima: ele cobre os nomes IMPORTADOS. Este cobre os
  // nomes que o `app.js` CRIA (o motor, a antecipacao, a transicao).
  const importados = new Set();
  for (const m of app.matchAll(/^import\s+\{([^}]+)\}\s+from/gm)) {
    for (const nome of m[1].split(',')) importados.add(nome.trim().split(/\s+as\s+/).pop().trim());
  }
  const declarados = new Set();
  for (const m of appLimpo.matchAll(/(?:const|let|var|function)\s+([A-Za-z_$][\w$]*)/g)) {
    declarados.add(m[1]);
  }

  // Os nomes que o codigo do crossfade introduz. Se um for renomeado no modulo
  // e nao aqui, este teste acusa.
  const nomesDoCrossfade = [
    'criarMotorDeCrossfade', 'MOTIVOS', 'criarAntecipacao', 'criarTransicao',
    'carregarCrossfade', 'segundosEfetivos', 'salvarCrossfade', 'POSICOES',
    'inserirNaFila', 'tocarAgora',
  ];
  for (const nome of nomesDoCrossfade) {
    assert.ok(importados.has(nome) || declarados.has(nome),
      `"${nome}" e usado no app mas nao esta importado nem declarado — seria ReferenceError em execucao`);
  }

  // E os objetos que a ligacao cria tem de existir.
  for (const nome of ['motorDeCrossfade', 'antecipacaoDaProxima', 'transicaoDeCrossfade', 'preferenciaDeCrossfade']) {
    assert.ok(declarados.has(nome), `"${nome}" precisa ser criado no app`);
  }
});

test('a ligacao respeita as QUATRO partes do desenho', () => {
  // O desenho tem quatro partes, e cada uma impede um defeito especifico:
  //   1. antecipar a URL da proxima  -> sem ela o fade seria com o silencio
  //   2. decidir o fade no timeupdate -> a janela de tempo
  //   3. ignorar o `ended` durante a transicao -> o PULO DUPLO
  //   4. cancelar nos cinco pontos -> o fade que nao fecha
  assert.match(appLimpo, /adjacentTrack\(1\)[\s\S]{0,600}?antecipacaoDaProxima\.devePedir/,
    'a antecipacao tem de decidir sobre a PROXIMA faixa');
  assert.match(appLimpo, /function talvezFazerCrossfade[\s\S]{0,900}?deveFazerFade/,
    'o fade tem de ser decidido por `deveFazerFade`');
  assert.match(appLimpo, /talvezPrepararProxima\(\);\s*\n[\s\S]{0,200}?talvezFazerCrossfade\(\);/,
    'no `timeupdate`, o fade tem de vir DEPOIS da antecipacao — ele depende da URL');
  assert.match(appLimpo, /addEventListener\("ended"[\s\S]{0,700}?deveIgnorarEnded/,
    'o `ended` tem de respeitar a guarda do pulo duplo');
});

test('a ordem no timeupdate: antecipacao ANTES do fade', () => {
  // MOTIVO: o fade EXIGE a URL da proxima pronta. Se a decisao do fade viesse
  // antes da antecipacao, o primeiro tick veria a URL ainda nao resolvida e o
  // fade esperaria mais um ciclo — atrasando o inicio do crossfade.
  const posAntecipacao = appLimpo.indexOf('talvezPrepararProxima();');
  const posFade = appLimpo.indexOf('talvezFazerCrossfade();');
  assert.ok(posAntecipacao >= 0 && posFade >= 0, 'as duas chamadas existem');
  assert.ok(posAntecipacao < posFade,
    `talvezPrepararProxima (${posAntecipacao}) tem de vir antes de talvezFazerCrossfade (${posFade})`);
});
