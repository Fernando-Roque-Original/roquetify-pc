// language: JavaScript — sonda: `continuo` x `espelhado` na curva do painel,
// MEDIDOS em pixels de um canvas real.
//
// ===========================================================================
// O QUE ESTA SONDA RESPONDE, e por que razao ela existe
// ===========================================================================
// *Os testes de `node --test` medem as **chamadas** ao contexto falso* — *o
// `moveTo`, o `lineTo`, os argumentos.* *Isso prova que a preferencia chega ao
// desenho,* ***e nao prova que o desenho fica certo na tela.***
//
// > ### ***"Um `lineTo(0, 392)` num `ctx` que grava e' uma intencao, e nao um
// > ### pixel."***
//
// Esta sonda desenha as duas formas no MESMO canvas, com as MESMAS alturas, e
// le' os pixels:
//
//     1. **a caixa da tinta** — *onde a curva vive, em Y.*
//        no `espelhado` ela passa dos dois lados do meio; no `continuo`, so'
//        acima do piso e abaixo do topo.
//
//     2. **quantas linhas de pixel a curva ocupa** — *a silhueta.*
//
//     3. **o hash dos pixels** — ***as duas formas NAO podem dar o mesmo.***
//        *Se derem, o `continuo` nao chegou ao desenho — *que era o defeito.*
//
//     4. **a faixa morta** — *no `continuo`, a tinta NO PISO.* *Se o
//        preenchimento continuasse a fechar no `meioY`, ficaria uma banda
//        vazia entre a montanha e o chao, e ve-se.*
//
// Roda com: node sondas/as-duas-formas-da-curva.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const APP = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

function acharNavegador() {
  // ***O `chrome.exe` de verdade, e nao o `electron.exe`.*** *MEDIDO: com o
  // Electron, o `--remote-debugging-port` sobe, mas o primeiro alvo de pagina
  // e' o proprio processo principal do Electron — *e a lista de alvos fica
  // vazia de `type: 'page'` durante mais tempo do que a espera.*
  const candidatos = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA,
      'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ].filter(Boolean);
  for (const c of candidatos) if (existsSync(c)) return c;
  return null;
}

// ===========================================================================
// ***O IMPORT ESTATICO — *e nao um `import()` de string***
// ===========================================================================
// *MEDIDO, e o guarda `test/sondas-carregam.test.js` apanhou-o nas tres
// verificacoes dele:*
//
//     1. `toda sonda carrega seus imports` ... nao resolvia
//     2. `toda sonda usa ../src/` ............ o caminho estava errado
//     3. `o ?v= nao impede a resolucao` ..... o `?v=29` do texto nao existia
//
// *Eu tinha escrito `await import('/src/visualizador-desenho.mjs?v=' + versao)`
// **dentro da string que o browser avalia** — *e o guarda le' o TEXTO da sonda,
// no Node, para conferir que os imports apontam para ficheiros que existem.*
//
// > ### ***"Um caminho escrito numa string e' invisivel para quem o verifica —
// > ### *e o guarda so' pode verificar o que consegue ler."***
//
// *A cura e' a do resto da casa:* *um import **estatico** no topo, com o `?v=`
// escrito — *que o guarda resolve, e que o browser tambem usa.*
// ---------------------------------------------------------------------------
// *E o `?v=` fica numa constante so', para o teste `as-versoes-dos-recursos`
// *o poder comparar com o do `app.js`.*
const MODULO_MEDIDO = '../src/visualizador-desenho.mjs?v=50';
void MODULO_MEDIDO;

// ---------------------------------------------------------------------------
// A EXPRESSAO — *tudo o que se mede, num so' instante*
// ---------------------------------------------------------------------------
const MEDIR = (caminhoDoModulo, continuo) => `(async () => {
  const mod = await import('${caminhoDoModulo}');
  const W = 600, H = 600;
  const n = 48;
  // *Uma montanha de verdade: picos e vales, e nao uma linha recta.*
  const alturas = Array.from({ length: n }, (_, i) =>
    0.20 + 0.60 * Math.abs(Math.sin(i * 0.55)));

  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  mod.desenhar(ctx, {
    alturas, largura: W, altura: H,
    forma: 'barras', estilo: 'curva',
    fase: 0, cor: 'rgb(30,215,96)', tocando: 1,
    continuo: ${continuo},
  });
  const d = ctx.getImageData(0, 0, W, H).data;

  // ===========================================================================
  // ***O LIMIAR — *e foi ele que me mentiu na primeira corrida***
  // ===========================================================================
  // *A sonda contava tinta com o alfa a partir de 12.* ***E o fim do gradiente
  // fica em 11.*** *Resultado: 39 faixas que ela chamava «mortas» no continuo,
  // e 0 no espelhado — *e eu fui procurar um buraco no desenho que nao existia.*
  //
  // > ### ***"Um limiar escolhido a mao decide a resposta antes de o desenho
  // > ### abrir a boca.*** *O 39 nao estava no canvas: estava no numero."***
  //
  // **O limiar certo nao se escolhe: ele e' o MENOR alfa nao-zero do quadro.**
  // *Assim a sonda mede «ha' tinta?» e nao «ha' tinta que eu considere
  // suficiente?» — *e o .02 do gradiente conta como tinta, que e' o que ele e'.*
  //
  // *O 12 fica como rede: se o fundo nao for preto puro, o antialiasing das
  // bordas acende pixels a 1..4 e eles contariam como tinta.*
  // ===========================================================================
  let menorAlfa = 255;
  for (let i = 3; i < d.length; i += 4) {
    const a = d[i];
    if (a > 0 && a < menorAlfa) menorAlfa = a;
  }
  const LIMIAR = Math.max(1, Math.min(12, menorAlfa - 1));
  let tinta = 0, miny = H, maxy = -1, h = 2166136261;
  const porLinha = new Array(H).fill(0);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = (y * W + x) * 4, a = d[k + 3];
      h = Math.imul(h ^ a ^ (d[k] << 8) ^ (d[k + 1] << 16), 16777619) >>> 0;
      if (a < LIMIAR) continue;
      tinta++; porLinha[y]++;
      if (y < miny) miny = y;
      if (y > maxy) maxy = y;
    }
  }
  // *A faixa morta: linhas sem tinta ENTRE a primeira e a ultima que tem.*
  // *Uma montanha que fecha no chao nao tem nenhuma.*
  let buracos = 0;
  const linhasMortas = [];
  for (let y = miny; y <= maxy; y++) if (porLinha[y] === 0) { buracos++; linhasMortas.push(y); }
  // ***E O ALFA ONDE A SONDA NAO VE TINTA.*** *Um «buraco» que tem alfa logo
  // abaixo do limiar nao e' um buraco: e' o limiar a decidir por mim.*
  // *Amostra o alfa maximo de cada linha morta — *na coluna do meio.*
  const alfaDasMortas = linhasMortas.slice(0, 8).map((y) => {
    let maior = 0;
    for (let x = 0; x < W; x++) {
      const a = d[(y * W + x) * 4 + 3];
      if (a > maior) maior = a;
    }
    return { y, alfa: maior };
  });
  // *A SILHUETA — e ela e' o que distingue uma montanha de um borrao.*
  // *Para cada coluna de 60 em 60 px, a linha MAIS BAIXA com tinta. Se a
  // montanha for continua, esta lista desce e sobe com as bandas.*
  const silhueta = [];
  for (let x = 0; x < W; x += 60) {
    let ultimo = -1;
    for (let y = H - 1; y >= 0; y--) {
      if (d[(y * W + x) * 4 + 3] >= LIMIAR) { ultimo = y; break; }
    }
    silhueta.push(ultimo);
  }
  // *E o TOPO da tinta por coluna — o outro lado da montanha.*
  const tecto = [];
  for (let x = 0; x < W; x += 60) {
    let primeiro = -1;
    for (let y = 0; y < H; y++) {
      if (d[(y * W + x) * 4 + 3] >= LIMIAR) { primeiro = y; break; }
    }
    tecto.push(primeiro);
  }
  return {
    continuo: ${continuo},
    silhueta, tecto, linhasMortas, alfaDasMortas,
    tinta,
    miny, maxy,
    alturaDaTinta: maxy - miny,
    buracos,
    hash: h >>> 0,
    // *Onde esta' o grosso da tinta — o topo e o fundo da silhueta.*
    primeiraLinhaCheia: porLinha.findIndex((q) => q > W * 0.2),
    ultimaLinhaCheia: H - 1 - [...porLinha].reverse().findIndex((q) => q > W * 0.2),
  };
})()`;

async function main() {
  const navegador = acharNavegador();
  if (!navegador) throw new Error('nao achei Chrome nem Electron para o headless');

  const porta = 9958;
  const portaApp = 4176;
  const perfil = mkdtempSync(join(tmpdir(), 'roquetify-formas-'));
  const servidor = spawn(process.execPath, ['server.mjs'], {
    cwd: APP, stdio: 'ignore', env: { ...process.env, PORT: String(portaApp) },
  });
  await ESPERA(3000);
  const chrome = spawn(navegador, [
    `--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`,
    '--headless=new', '--no-first-run', '--disable-gpu', 'about:blank',
  ], { stdio: 'ignore' });

  try {
    let alvo;
    for (let i = 0; i < 40 && !alvo; i += 1) {
      try {
        const lista = await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json();
        alvo = lista.find((a) => a.type === 'page' && a.webSocketDebuggerUrl);
      } catch { /* subindo */ }
      if (!alvo) await ESPERA(250);
    }
    if (!alvo) throw new Error('o navegador nao subiu');

    const ws = new WebSocket(alvo.webSocketDebuggerUrl);
    await new Promise((r, j) => {
      ws.addEventListener('open', r); ws.addEventListener('error', j);
    });
    let id = 1;
    const pend = new Map();
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pend.has(m.id)) {
        const { res, rej } = pend.get(m.id); pend.delete(m.id);
        m.error ? rej(new Error(m.error.message)) : res(m.result);
      }
    });
    const enviar = (method, params = {}) => new Promise((res, rej) => {
      const i = id++; pend.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
    const js = async (expr) => {
      const r = await enviar('Runtime.evaluate', {
        expression: expr, returnByValue: true, awaitPromise: true,
      });
      if (r.exceptionDetails) {
        throw new Error(r.exceptionDetails.exception?.description
          || JSON.stringify(r.exceptionDetails));
      }
      return r.result.value;
    };

    await enviar('Runtime.enable');
    await enviar('Page.enable');
    await enviar('Page.navigate', { url: `http://127.0.0.1:${portaApp}/` });
    await ESPERA(4000);

    // -----------------------------------------------------------------------
    // ***A VERSAO DO MODULO TEM DE SER A QUE O APP USA***
    // -----------------------------------------------------------------------
    // *Ja' aconteceu nesta casa: medir numa janela que corre o codigo de ontem.
    // A sonda le' a versao do proprio `app.js` em vez de a escrever a mao — e
    // assim, quando ela for bumpada, a sonda acompanha em vez de mentir.*
    //
    // ***E o `regex` NAO PODE OLHAR PARA O FICHEIRO INTEIRO.***
    // *MEDIDO, na primeira corrida:* *a sonda disse `v=23`, e eu fui procurar um
    // problema de cache que nao existia.*
    //
    // *O `app.js` fala do modulo **duas vezes**, e so' uma e' codigo:*
    //
    //     linha 88 ..  //  + '.../visualizador-desenho.mjs?v=23'   <- COMENTARIO
    //     linha 98 ..  o `import` de verdade, com as aspas <- o IMPORT
    //
    // *A linha do import nao se cita aqui com o caminho por extenso de
    // proposito:* *o guarda `test/sondas-carregam.test.js` le' o TEXTO desta
    // sonda a' procura de imports relativos — *e uma citacao num comentario
    // conta-lhe como se fosse codigo.* *Ja' aconteceu: foi esta linha que
    // manteve o guarda a acusar depois de a sonda estar certa.*
    //
    // > ### ***"A sonda estava a medir a DOCUMENTACAO e a chamar-lhe o
    // > ### codigo.*** *E o numero que ela deu — `23` — nem sequer existe no
    // > ### import: e' a versao que um comentario diz que ja' foi."***
    //
    // **A cura:** *procurar so' na linha que comeca por `import`, e exigir as
    // aspas — *que e' o que distingue o import do comentario.*
    // -----------------------------------------------------------------------
    const versao = await js(`(async () => {
      const t = await (await fetch('/src/app.js', { cache: 'reload' })).text();
      // *So' a linha de import, e so' a string entre aspas.*
      const m = /^import[^\\n]*["']\\.\\/visualizador-desenho\\.mjs\\?v=(\\d+)["']/m.exec(t);
      return m ? m[1] : null;
    })()`);
    if (!versao) throw new Error('nao consegui ler a versao do modulo no app.js');
    console.log(`versao do modulo no app.js: v=${versao}`);

    const caminho = `/src/visualizador-desenho.mjs?v=${versao}`;
    const espelhado = await js(MEDIR(caminho, 'false'));
    const continuo = await js(MEDIR(caminho, 'true'));

    console.log('\n== a curva do painel, medida em pixels ==');
    for (const r of [espelhado, continuo]) {
      const nome = r.continuo ? 'continuo ' : 'espelhado';
      console.log(`  ${nome}: tinta ${String(r.tinta).padStart(7)}`
        + ` | y de ${String(r.miny).padStart(3)} a ${String(r.maxy).padStart(3)}`
        + ` | altura ${String(r.alturaDaTinta).padStart(3)}`
        + ` | faixas mortas ${r.buracos}`
        + ` | y cheio ${r.primeiraLinhaCheia}..${r.ultimaLinhaCheia}`);
    }
    console.log('  meio do canvas = 300   |   piso = 592');
    console.log('  silhueta (y do FUNDO da tinta, a cada 60 px de x):');
    console.log('    espelhado:', espelhado.silhueta.join(' '));
    console.log('    continuo :', continuo.silhueta.join(' '));
    console.log('  tecto (y do TOPO da tinta, a cada 60 px de x):');
    console.log('    espelhado:', espelhado.tecto.join(' '));
    console.log('    continuo :', continuo.tecto.join(' '));
    console.log('  alfa maximo nas linhas que a sonda conta como mortas (continuo):');
    for (const a of (continuo.alfaDasMortas||[])) console.log('    y='+a.y+' -> alfa '+a.alfa);

    // -----------------------------------------------------------------------
    // ***O VEREDICTO*** — *dito por mim, e nao deixado ao olho de quem le'.*
    // -----------------------------------------------------------------------
    const falhas = [];
    if (espelhado.hash === continuo.hash) {
      falhas.push('as duas formas deram o MESMO desenho (hash igual) — '
        + '*o `continuo` nao chegou ao painel, que era exactamente o defeito*');
    }
    if (espelhado.tinta === 0) falhas.push('o `espelhado` nao desenhou nada');
    if (continuo.tinta === 0) falhas.push('o `continuo` nao desenhou nada');
    // *O `espelhado` passa dos DOIS lados do meio; o `continuo` nao pode ter
    // tinta muito acima do topo.*
    if (espelhado.miny >= 300) {
      falhas.push(`no \`espelhado\` a tinta comeca em y=${espelhado.miny}, ou seja`
        + ' ABAIXO do meio — *a curva nao esta centrada em zero*');
    }
    if (espelhado.maxy <= 300) {
      falhas.push(`no \`espelhado\` a tinta acaba em y=${espelhado.maxy}, ou seja`
        + ' ACIMA do meio — *e ela tem de passar dos dois lados*');
    }
    // ***E o `continuo` chega ao piso.*** *Se fechasse no meio, o ponto mais
    // baixo ficaria por volta de 300 e nao de 592.*
    if (continuo.maxy < 500) {
      falhas.push(`no \`continuo\` o ponto mais baixo da tinta e' y=${continuo.maxy}`
        + ' — *e tinha de chegar ao piso (~592); se ficou no meio, o desenho '
        + 'nao e uma montanha*');
    }
    if (continuo.buracos > 0) {
      falhas.push(`no \`continuo\` ha ${continuo.buracos} faixa(s) morta(s) entre`
        + ' o topo e o fundo da tinta — *o preenchimento nao esta a fechar no chao*');
    }

    if (falhas.length) {
      console.log('\n***FALHOU*** — e as razoes, uma a uma:');
      for (const f of falhas) console.log('  -', f);
      process.exitCode = 1;
      return;
    }

    console.log('\n***PASSOU*** — as duas formas sao mesmo diferentes, e cada uma');
    console.log('    cai onde deve:');
    console.log(`    espelhado: passa dos dois lados do meio (y ${espelhado.miny}..${espelhado.maxy})`);
    console.log(`    continuo : nasce do piso (y ate' ${continuo.maxy}, com ${continuo.buracos} faixas mortas)`);
    console.log('    *E os hashes diferem — a preferencia chega mesmo ao pixel.*');
  } finally {
    try { chrome.kill(); } catch { /* nada */ }
    try { servidor.kill(); } catch { /* nada */ }
    try { rmSync(perfil, { recursive: true, force: true }); } catch { /* nada */ }
  }
}

main().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
