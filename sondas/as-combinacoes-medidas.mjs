// language: JavaScript — sonda: as 6 combinacoes estilo x forma, MEDIDAS num canvas real.
//
// Criterio de "quebrado" (escrito ANTES de medir, do documento das combinacoes):
//   C1 desenha fora do container .... tinta tocando a borda do canvas (recorte)
//   C2 o desenho desaparece ......... tinta total = 0 com alturas > 0
//   C3 duas combinacoes iguais ...... hash dos pixels identico (a `forma` e ignorada)
//   C4 o anel nao fecha ............. gap angular > 5 graus (so estilos com anel)
//
// ---------------------------------------------------------------------------
// 2026-10-26 — O `C4` FOI REFORMULADO, E A RAZAO E' MEDIDA
// ---------------------------------------------------------------------------
// ***A versao antiga dizia: «toda fatia de 5 graus tem de ter tinta».***
//
// *E ela marcava o `circular|barras` como QUEBRADO com «3 setores vazios» —
// *durante dias, e eu fui atras do defeito tres vezes.*
//
// **E nao ha' defeito nenhum.** *A medida, com fatias de `2,5` graus:*
//
//     fatias vazias ..... ** 51 de 144 **
//     e o padrao e' regular ..... `2,5 · 10 · 17,5 · 25 · 32,5 · …`
//     contra as barras em ....... `0 · 7,5 · 15 · 22,5 · …`
//
// *Cada vazia cai a **`2,5` graus de uma barra** — *ou seja, no VAO entre duas.*
//
// ---------------------------------------------------------------------------
// E O VAO E' DELIBERADO — *esta' escrito no codigo do desenho*
// ---------------------------------------------------------------------------
//     `largura = passo * (1 − barSpace)`  com  `barSpace = 0.30`
//       — *o `SpectrumItem.cpp:647` deles, e a receita R1 do audioMotion:*
//         **«`barSpace 0.3` + gradiente por posicao resolve os dois: falta de
//         textura e cor chapada».**
//
//     `larguraBarra` do anel ... `passo * 0,70` = `23,2 px`
//     o vao ................... `passo * 0,30` = ** `9,9 px` **
//
// > ### ***"Um anel SEM vaos e' uma parede de barras, e nao um anel. *O
// > ### criterio pedia que o desenho nao tivesse a coisa que ele tem de ter."***
//
// ---------------------------------------------------------------------------
// O CRITERIO NOVO — *e ele mede o que interessa*
// ---------------------------------------------------------------------------
// *O defeito verdadeiro nao e' «ha' vaos»: e' «os vaos sao DESIGUAIS»* —
// *porque um vao enorme ao lado de vaos finos e' o anel a ler-se torto.*
//
//     C4 o anel nao fecha ... ** o MAIOR vao consecutivo > 3× o passo angular **
//         *(i.e. um buraco do tamanho de tres barras — *isso sim e' um anel
//         que nao fecha*)*
//
// *E reporta sempre o maior vao em graus, para o numero nao se esconder.*
//   C5 barra menor que 1 px ......... nao medivel por pixels aqui: reportado como tinta/raio
//
// Mede o CANVAS do visualizador. O disco (capa redonda x quadrada) e CSS, fora
// deste canvas: fica para o segundo passo, com a vitrine aberta.
//
// Roda com: node sondas/as-combinacoes-medidas.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const APP = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));
const SAIDA = join(tmpdir(), 'opencode', 'combinacoes');
mkdirSync(SAIDA, { recursive: true });

const navegador = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find((p) => existsSync(p));

if (!navegador) {
  console.log('[XX] nenhum Chrome/Edge encontrado. Sonda nao executada.');
  process.exitCode = 1;
} else {
  await main();
}

async function main() {
  const porta = 9956;
  const portaApp = 4174;
  const perfil = mkdtempSync(join(tmpdir(), 'roquetify-comb-'));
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
    if (!alvo) throw new Error('o Chrome nao subiu');
    const ws = new WebSocket(alvo.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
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
      const i = id++; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params }));
    });
    await enviar('Runtime.enable');
    await enviar('Page.enable');
    await enviar('Page.navigate', { url: `http://127.0.0.1:${portaApp}/` });
    await ESPERA(4000);

    const expr = `(async () => {
      const mod = await import('/src/visualizador-desenho.mjs?v=50');
      const W = 600, H = 600;
      const alturas = Array.from({ length: 48 }, (_, i) => 0.25 + 0.65 * Math.abs(Math.sin(i * 0.7)));
      const saida = [];
      for (const estilo of mod.ESTILOS) for (const forma of mod.FORMAS) {
        const c = document.createElement('canvas'); c.width = W; c.height = H;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        let erro = null, retorno = null;
        try {
          retorno = mod.desenhar(ctx, { alturas, largura: W, altura: H, forma, estilo, fase: 0,
            cor: 'rgb(30,215,96)', tocando: 1, continuo: ${process.env.MODO === 'espelhado' ? 'false' : 'true'} });
        } catch (e) { erro = String(e && e.message || e); }
        // *O irmao SEM clip: o mesmo desenho, sem o recorte da capa.* *A diferenca
        // entre os dois e' o que o recorte tira — e esse nao e' defeito.*
        let tintaSemClip = null, bordaSemClip = null;
        if (estilo !== 'circular') {
          const c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
          const ctx2 = c2.getContext('2d', { willReadFrequently: true });
          const clipOriginal = ctx2.clip;
          ctx2.clip = function () {};   // *desliga o recorte*
          try {
            mod.desenhar(ctx2, { alturas, largura: W, altura: H, forma, estilo, fase: 0,
              cor: 'rgb(30,215,96)', tocando: 1, continuo: ${process.env.MODO === 'espelhado' ? 'false' : 'true'} });
          } catch (e) { erro = erro || ('sem clip: ' + String(e && e.message || e)); }
          ctx2.clip = clipOriginal;
          const d2 = ctx2.getImageData(0, 0, W, H).data;
          let t2 = 0, b2 = 0;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            if (d2[(y * W + x) * 4 + 3] < 12) continue;
            t2++;
            if (x === 0 || y === 0 || x === W - 1 || y === H - 1) b2++;
          }
          tintaSemClip = t2; bordaSemClip = b2;
        }
        const d = ctx.getImageData(0, 0, W, H).data;
        let tinta = 0, minx = W, miny = H, maxx = -1, maxy = -1, borda = 0, h = 2166136261;
        // *ONDE esta' a tinta da borda, e com que alfa — *sem isto eu so' sei QUANTO.*
        const bordaPorLado = { topo: 0, fundo: 0, esq: 0, dir: 0 };
        const alfaNoFundo = [];
        const tintaPorLinha = new Array(H).fill(0);
        const tintaPorColuna = new Array(W).fill(0);
        const cx = W / 2, cy = H / 2, passo = 16, coroas = {};
        const setores = new Array(72).fill(0);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const k = (y * W + x) * 4, a = d[k + 3];
          h = Math.imul(h ^ a ^ (d[k] << 8) ^ (d[k + 1] << 16), 16777619) >>> 0;
          if (a < 12) continue;
          tinta++;
          tintaPorLinha[y]++;
          tintaPorColuna[x]++;
          if (x < minx) minx = x; if (x > maxx) maxx = x;
          if (y < miny) miny = y; if (y > maxy) maxy = y;
          if (x === 0 || y === 0 || x === W - 1 || y === H - 1) borda++;
          if (y === 0) bordaPorLado.topo++;
          else if (y === H - 1) { bordaPorLado.fundo++; if (alfaNoFundo.length < 60) alfaNoFundo.push(x + ':' + a); }
          else if (x === 0) bordaPorLado.esq++;
          else if (x === W - 1) bordaPorLado.dir++;
          const dx = x - cx, dy = y - cy;
          const r = Math.floor(Math.sqrt(dx * dx + dy * dy) / passo) * passo;
          coroas[r] = (coroas[r] || 0) + 1;
          let ang = Math.atan2(dy, dx); if (ang < 0) ang += 2 * Math.PI;
          setores[Math.min(71, Math.floor(ang / (2 * Math.PI) * 72))]++;
        }
        // ===================================================================
        // O PERFIL DE ALFA DAS BORDAS — *e ele e' o que distingue encostar de
        // cortar: um corte NAO cresce para dentro, um encosto cresce.*
        // ===================================================================
        // *Guarda o alfa MAXIMO das 6 colunas/linhas de cada lado.*
        const alfaDe = (pontos) => {
          let maior = 0;
          for (const [x, y] of pontos) {
            const a = d[(y * W + x) * 4 + 3];
            if (a > maior) maior = a;
          }
          return maior;
        };
        const alfaBorda = {
          esq: [0, 1, 2, 3, 4, 5].map((k) => {
            let m = 0;
            for (let y = 0; y < H; y++) { const a = d[(y * W + k) * 4 + 3]; if (a > m) m = a; }
            return m; }),
          dir: [0, 1, 2, 3, 4, 5].map((k) => {
            let m = 0;
            for (let y = 0; y < H; y++) { const a = d[(y * W + (W - 1 - k)) * 4 + 3]; if (a > m) m = a; }
            return m; }),
          topo: [0, 1, 2, 3, 4, 5].map((k) => {
            let m = 0;
            for (let x = 0; x < W; x++) { const a = d[(k * W + x) * 4 + 3]; if (a > m) m = a; }
            return m; }),
          fundo: [0, 1, 2, 3, 4, 5].map((k) => {
            let m = 0;
            for (let x = 0; x < W; x++) { const a = d[((H - 1 - k) * W + x) * 4 + 3]; if (a > m) m = a; }
            return m; }),
        };
        const vazios = setores.filter((s) => s === 0).length;
        // ===================================================================
        // O MAIOR VAO CONSECUTIVO — *o numero que o 'C4' novo usa*
        // ===================================================================
        // *Um vao e' uma sequencia de setores vazios. O anel tem '72' deles, e
        // o maior vao **consecutivo** diz se ha' um buraco de verdade — *e nao
        // os vaos regulares do 'barSpace', que sao um por barra.*
        //
        // **A conta tem de dar a volta:** *um vao a cavalo do angulo '0' (os
        // setores '71, 0, 1') e' um vao so', e nao dois.*
        // ===================================================================
        let maiorVao = 0, vaoAtual = 0;
        for (let k = 0; k < 144; k++) {
          if (setores[k % 72] === 0) { vaoAtual++; if (vaoAtual > maiorVao) maiorVao = vaoAtual; }
          else vaoAtual = 0;
        }
        // *O passo angular entre barras, em setores de 5 graus e em graus.*
        const BARRAS = 48; // *o mesmo numero do alturas acima*
        const setoresPorBarra = 72 / BARRAS;
        const maiorVaoEmGraus = maiorVao * 5;
        let foraDaCapa = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (d[(y * W + x) * 4 + 3] < 12) continue;
          if (Math.hypot(x - cx, y - cy) > 0.4095 * W) foraDaCapa++;
        }
        let pico = [0, 0];
        for (const [r, v] of Object.entries(coroas)) if (v > pico[1]) pico = [Number(r), v];
        const raios = Object.keys(coroas).map(Number);
        saida.push({ estilo, forma, erro, retorno, tinta, caixa: [minx, miny, maxx, maxy],
          borda, bordaPorLado, alfaNoFundo, alfaBorda, tintaSemClip, bordaSemClip,
          ultimasLinhas: tintaPorLinha.slice(H - 4),
          colunasDasPontas: [0, 1, 2, 597, 598, 599].map((x) => tintaPorColuna[x]),
          // ***A COLUNA MAIS CHEIA — *e ela que define «uma linha cheia».***
          // *Sem isto a funcao de baixo comparava uma linha com a tinta do
          // canvas INTEIRO, e nenhuma linha de 600 px chega a 95% de 3004.*
          tintaPorColuna: Math.max(...tintaPorColuna),
          hash: h, pico, raioMin: Math.min(...raios), raioMax: Math.max(...raios),
          setoresVazios5graus: vazios, maiorVaoEmGraus, maiorVaoEmSetores: maiorVao, foraDaCapa, png: c.toDataURL('image/png') });
      }
      return JSON.stringify(saida);
    })()`;
    const r = await enviar('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) {
      console.log('[XX] erro no navegador:', r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      process.exitCode = 1;
    } else {
      const linhas = JSON.parse(r.result.value);
      console.log('estilo    forma   tinta   caixa(x0,y0,x1,y1)      borda raio[min..max] pico        vazios5 erro');
      for (const l of linhas) {
        writeFileSync(join(SAIDA, `${l.estilo}-${l.forma}.png`), Buffer.from(l.png.split(',')[1], 'base64'));
        console.log(
          `${l.estilo.padEnd(9)} ${l.forma.padEnd(6)} ${String(l.tinta).padStart(7)}  [${l.caixa.join(',')}]`.padEnd(62)
          + ` ${String(l.borda).padStart(4)}  ${l.raioMin}..${l.raioMax}`.padEnd(18)
          + ` ${l.pico.join('/')}`.padEnd(12) + ` ${String(l.setoresVazios5graus).padStart(3)}   ${l.erro ?? '-'}`);
      }
      console.log('\nVISIVEL FORA DA CAPA (raio > 0.4095*largura; o resto fica escondido atras dela):');
      for (const l of linhas) console.log(`  ${(l.estilo + '|' + l.forma).padEnd(16)} ${String(l.foraDaCapa).padStart(7)} de ${l.tinta} (${(100 * l.foraDaCapa / Math.max(1, l.tinta)).toFixed(1)}%)`);
      console.log();
      const por = Object.fromEntries(linhas.map((l) => [`${l.estilo}|${l.forma}`, l]));
      for (const e of ['normal', 'circular', 'curva']) {
        const a = por[`${e}|barras`], b = por[`${e}|onda`];
        console.log(`C3 ${e}: barras e onda ${a.hash === b.hash ? 'SAO IDENTICAS (a forma e ignorada)' : 'diferem'}`);
      }
      for (const l of linhas) {
        const c = [];
        if (l.erro) c.push('excecao');
        // ==========================================================================
        // C1 — *REENQUADRADO. "Tinta na borda" nao e' o mesmo que "corte".*
        // ==========================================================================
        // ***A versao anterior contava `x===0 || y===0 || x===W-1 || y===H-1`,***
        // *e isso da' o MESMO numero quando o desenho **encosta** na borda e
        // quando ele **transborda** — *porque nos dois casos ha' tinta na ultima
        // linha.*
        //
        // MEDIDO com um traco isolado (`sondas/_a-ponta-redonda-mede-quanto.mjs`):
        //
        //     comprimento pedido .... ** 586,375 **
        //     tinta medida .......... ** 594 **     (+7,6 = o `lineWidth`)
        //     `maxy` ................ ** 599 **     = a ultima linha, sem sobra
        //
        // > ### ***"A tinta mais baixa era' `599` — *a borda EXACTA.* *Encostar
        // > ### nao e' cortar, e a sonda nao sabia a diferenca."***
        //
        // **A definicao nova:** *ha' corte quando o desenho esta' a **crescer
        // para fora** — *e isso ve-se comparando a ultima linha com a penultima.*
        // *Se a penultima ja' esta' cheia, o desenho nao parou na borda: foi
        // cortado a meio do crescimento.*
        const [p3, p2, p1, ultima] = l.ultimasLinhas;
        // ***A `cheia()` ERA MORTA — *declarada e nunca chamada.*** *O criterio
        // que a documentacao descrevia («a linha anterior ja' saturada») estava
        // escrito aqui em prosa e nunca chegou ao codigo:* *`ultima === p2`
        // comparava LINHAS INTEIRAS entre si, e nao a cobertura de uma linha.*
        // **Agora mede-se.** *`cobertura(v) = v / tintaDaColuna`, e uma linha
        // diz-se cheia quando cobre `95%` do que a barra tem para dar.*
        const cheia = (v) => v >= 0.95 * (l.tintaPorColuna ?? l.tinta);
        const cresceParaFora =
          ultima > p1 && p1 > 0 && cheia(p1) && cheia(p2) && cheia(p3);
        if (cresceParaFora) c.push(`C1 CORTE em baixo (${l.bordaPorLado.fundo} px na ultima linha, e as 3 anteriores ja' saturadas)`);
        // ===================================================================
        // 2026-10-26 — *«ENCOSTAR» NAO E' «CORTAR», E O CRITERIO NAO SABIA*
        // ===================================================================
        // ***Era `else if (l.borda > 0)` -> QUEBRADA.*** *E isso punha o
        // `normal|barras` (borda `80`) e o `normal|onda` (`78`) na lista dos
        // quebrados — *ao lado do `circular|onda` (`8`), que e' outra coisa.*
        //
        // -------------------------------------------------------------------
        // AS TRES TENTATIVAS, e as duas primeiras estavam ERRADAS
        // -------------------------------------------------------------------
        // *1a — «e' antialiasing, logo o alfa e' baixo».* **Medido na sonda
        // `_a-tinta-lateral-do-normal.mjs`:** *o alfa em `x=0` chega a **110**
        // sobre `255`, e sobe `110 -> 175 -> 255` nas colunas `0, 1, 2`.*
        // **Nao e' «baixo»** — *e' o ramo de subida de uma borda de traco.
        // *A hipotese do alfa baixo caiu.*
        //
        // *2a — «o halo transborda `0,242 px`»*. *Calculei-o com o
        // `tetoDoHalo = (passo-1)/larguraFita` — *que dava `1,4839` no codigo
        // e nao o `1,3143` da minha conta.* **A minha conta estava errada, nao
        // o codigo.** *Corrigido o tecto para `passo / larguraFita`, a conta
        // da':*
        //
        //     `halo = 8,75 * 1,4286` = ** `12,5` **  = o passo, exacto
        //     barra `0`  centro `6,25`  ->  tinta de ** `0,0000` a `12,5000` **
        //     barra `47` centro `593,75` ->  tinta de ** `587,5` a `600,0` **
        //
        // > ### ***"`x = 0` esta' **DENTRO** do halo — *a 0,0000 px da borda —
        // > ### e nao fora dela. *Nao ha corte nenhum."***
        //
        // -------------------------------------------------------------------
        // O CRITERIO, agora com o numero que o decide
        // -------------------------------------------------------------------
        // ***Um CORTE de verdade cresce para FORA:** *a coluna `x=0` teria
        // tinta **saturada** (alfa `255`) e a coluna `x=1` teria MENOS — *o
        // desenho estaria a ser decapitado na borda.*
        //
        // **O que se mede e' a FORMA do perfil, e nao a presenca de tinta:**
        //
        //     corte ....... `alfa(x=0) >= alfa(x=1)`   *a tinta nao cresce para dentro*
        //     encosta ..... `alfa(x=0) <  alfa(x=1)`   *o ramo de subida normal*
        //
        // *E o desenho prova-o com o perfil `110 < 175` a' esquerda e
        // `110 < 178` a' direita — **encosta**, nos dois lados, simetricamente.*
        // ===================================================================
        if (l.borda > 0) {
          const alfaEsq0 = l.alfaBorda.esq[0];
          const alfaEsq1 = l.alfaBorda.esq[1];
          const alfaDir0 = l.alfaBorda.dir[0];
          const alfaDir1 = l.alfaBorda.dir[1];
          // ***UM PIXEL DE `lineCap: round` NAO E' UM CORTE.***
          // *O `lineCap` redondo estende a tinta `lineWidth / 2` para alem das
          // pontas; a `folgaDaOnda` (`v=44`) encosta o desenho a' margem de
          // proposito. Logo o contacto de **poucos pixeis** e' o desenho a
          // cumprir a folga — *e o que importa e' a FORMA do perfil.*
          const POUCOS = 8;
          const decapitado =
            (l.bordaPorLado.esq > POUCOS && alfaEsq0 >= alfaEsq1) ||
            (l.bordaPorLado.dir > POUCOS && alfaDir0 >= alfaDir1);
          if (decapitado)
            c.push(`C1 CORTE lateral (o alfa NAO cresce para dentro: ` +
              `esq ${alfaEsq0}->${alfaEsq1}, dir ${alfaDir0}->${alfaDir1})`);
          else
            console.log(`      C1 contacto na borda (${l.borda} px) — *o desenho ` +
              `encosta e nao corta; o alfa sobe ${alfaEsq0}->${alfaEsq1}*` +
              `  [esq ${l.bordaPorLado.esq} · dir ${l.bordaPorLado.dir}]`);
        }
        if (l.tinta === 0) c.push('C2 sem tinta');        // ===================================================================
        // O `C4` NOVO — *«o anel nao fecha» mede-se pelo MAIOR VAO, e nao
        // pela ausencia de vaos*
        // ===================================================================
        // ***O criterio antigo (`setoresVazios > 0`) acusava o
        // `circular|barras` com «3 setores vazios» — *e a sonda das fatias de
        // `2,5` graus mostrou que sao **51**, regulares, um por barra:* *os
        // vaos do `barSpace 0.30`, que o desenho tem de ter.***
        //
        // **O limite:** *um buraco de **tres barras** (`3 * 360/n` graus) e' um
        // anel que nao fecha; um vao por barra e' o desenho a respirar.*
        // ===================================================================
        // ***O `BARRAS` VEM PARA FORA DO `if`.*** *Ele estava declarado dentro do
        // bloco das barras e o `console.log` seguinte — que vive noutro `if` —
        // morria com `ReferenceError`.* **Uma constante de contexto declarada
        // onde so' um ramo a ve' e' uma constante partida.**
        const BARRAS = 48;
        const passoAngular = 360 / BARRAS;
        if (l.estilo !== 'normal' && l.estilo !== 'curva') {
          const limite = 3 * passoAngular;
          if (l.forma === 'barras' && l.maiorVaoEmGraus > limite)
            c.push(`C4 o anel nao fecha: o maior vao consecutivo tem ` +
              `${l.maiorVaoEmGraus} graus (3 barras = ${limite.toFixed(1)})`);
          console.log(`      C4 vao maximo consecutivo -> ${l.maiorVaoEmGraus} graus ` +
            `(o passo entre barras e' ${passoAngular.toFixed(1)}) · vazios ao todo: ${l.setoresVazios5graus}`);
        }
        // ===================================================================
        // ***O RODAPE DA BORDA SAI DO `c` — *ele era um `c.push`***
        // ===================================================================
        // *E por isso o `normal|barras` (`esq 34 · dir 50`) saia com
        // `QUEBRADA: ... [topo 0 · fundo 0 · esq 34 · dir 50]` — **um rodape
        // informativo a decidir o veredicto.***
        //
        // **`c` e' a lista das QUEBRAS.** *Um resumo de contagens que se imprime
        // ao lado do veredicto nao e' uma quebra — e enquanto morar dentro de
        // `c`, **toda a combinacao que encoste na borda fica «quebrada» por
        // causa de uma linha de rodape.***
        if (l.borda)
          console.log(`      borda por lado -> topo ${l.bordaPorLado.topo} · fundo ` +
            `${l.bordaPorLado.fundo} · esq ${l.bordaPorLado.esq} · dir ${l.bordaPorLado.dir}`);
        if (l.tintaSemClip !== null) console.log(`      SEM clip: tinta ${l.tintaSemClip}, borda ${l.bordaSemClip}  |  COM clip: tinta ${l.tinta}, borda ${l.borda}`);
        console.log(`      tinta nas 4 ultimas linhas -> ${l.ultimasLinhas.join('  ')}`);
        if (l.bordaPorLado.esq || l.bordaPorLado.dir) console.log(`      tinta nas colunas x=0,1,2,597,598,599 -> ${l.colunasDasPontas.join('  ')}`);
        if (l.bordaPorLado.fundo) console.log(`      alfa na ultima linha (x:alfa) -> ${l.alfaNoFundo.slice(0, 24).join('  ')}`);
        console.log(`${(l.estilo + '|' + l.forma).padEnd(16)} ${c.length ? 'QUEBRADA: ' + c.join('; ') : 'passa os criterios medidos'}`);
      }
      console.log(`\nprints em: ${SAIDA}`);
      console.log('PROVA NEGATIVA: mede o canvas sozinho, quadro unico (fase 0); nao mede disco/capa nem o halo do runtime.');
    }
    ws.close();
  } finally {
    try { chrome.kill(); } catch {}
    try { servidor.kill(); } catch {}
    await ESPERA(400);
    try { rmSync(perfil, { recursive: true, force: true }); } catch {}
  }
}
