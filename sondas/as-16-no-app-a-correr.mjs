#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de VERIFICACAO NO APP
 * file: sondas/as-16-no-app-a-correr.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA EXISTE, e o que as outras NAO provaram
 * ===========================================================================
 * `analise-visual-de-agora.mjs` desenha as 16 combinacoes num canvas **criado
 * por ela** — *isolado, sem capa, sem disco, sem tema, sem clip.*
 *
 * ***Isso prova que o DESENHO esta certo. Nao prova que a VITRINE o mostra.***
 *
 * As coisas que so' o app a correr pode dizer:
 *
 *   1. o `<canvas>` da vitrine existe e tem tamanho? (a armadilha `#1115`:
 *      *um canvas fora do ecra da' `0` pixels*)
 *   2. a vitrine esta ABERTA? (a `#1104`: *um `<dialog>` fechado mede `0x0`*)
 *   3. o no' do visualizador esta pendurado? (`window.Roquetify`)
 *   4. mudar a preferencia CHEGA ao desenho?
 *   5. o `clip-path` do recorte acompanha o tamanho?
 *   6. a consola fica limpa?
 *
 * ===========================================================================
 * AS SETE ARMADILHAS QUE ESTA SONDA EVITA
 * ===========================================================================
 * *Todas ja' foram pagas nesta base, e estao escritas no mapa:*
 *
 *   `#1104`  a vitrine e' um `dialog` FECHADO por omissao — *medir `0x0` com
 *            ela fechada nao diz nada*
 *   `#1115`  um `canvas` fora do ecra da' `0` pixels — *prove o SUJEITO antes
 *            de contar pixels*
 *   `#1129`  um botao de ALTERNAR nao e' idempotente — *ler o estado antes*
 *   `#1446`  um `<button disabled>` nao dispara `click`
 *   `#1597`  um processo mais velho que o codigo mente sobre o codigo
 *
 * **E o erro que eu cometi cinco vezes nesta sessao:** *tratar o silencio como
 * ausencia.* *Toda a leitura abaixo tem de dizer «nao encontrei» e nao
 * «nao existe».*
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(AQUI, '..');
const SAIDA = path.join(APP, 'backups', 'analise-visual');

// ---------------------------------------------------------------------------
// O SCRIPT QUE CORRE DENTRO DA PAGINA
// ---------------------------------------------------------------------------
const FUNCAO = `
async (parametros) => {
  const { combinacoes } = parametros;
  const log = [];
  const dizer = (m) => log.push(m);

  // =====================================================================
  // (A) O SUJEITO — o canvas existe e tem tamanho?
  // =====================================================================
  const canvas = document.querySelector('#vitrine-visualizador')
    || document.querySelector('.vitrine-visualizador canvas')
    || document.querySelector('.vitrine-visualizador');

  if (!canvas) {
    return { erro: 'nao encontrei o canvas da vitrine', log, achados: procurar() };
  }

  const r = canvas.getBoundingClientRect();
  dizer('canvas: ' + canvas.tagName + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)
    + ' (buffer ' + canvas.width + 'x' + canvas.height + ')');

  // =====================================================================
  // (B) A VITRINE ESTA ABERTA?
  // =====================================================================
  const vitrine = document.querySelector('#vitrine');
  const aberta = vitrine ? (vitrine.open === true || !vitrine.hasAttribute('hidden')) : null;
  dizer('vitrine: ' + (vitrine ? (aberta ? 'ABERTA' : 'FECHADA') : 'nao encontrada'));

  if (r.width < 10 || r.height < 10) {
    return {
      erro: 'o canvas mede ' + Math.round(r.width) + 'x' + Math.round(r.height)
        + ' — nao se mede o desenho com o sujeito a zero',
      log,
      achados: procurar(),
    };
  }

  // =====================================================================
  // (C) O NO' DO VISUALIZADOR
  // =====================================================================
  const R = globalThis.Roquetify || {};
  // *MEDIDO: o no' esta' em window.Roquetify.__noDoVisualizador — com os DOIS
  // underscores.* *A primeira versao procurava noDoVisualizador e reportou
  // "nao encontrado", que era falso: o nome e' outro.*
  const no = R.__noDoVisualizador || globalThis.__noDoVisualizador || null;
  dizer('no do visualizador: ' + (no
    ? ('presente · bandas=' + (no.bandas || '?') + ' · fft=' + (no.fft || '?'))
    : 'nao encontrado (window.Roquetify = ' + Object.keys(R).slice(0, 8).join(',') + ')'));

  // =====================================================================
  // (D) O CONTEXTO 2D E O DESENHO
  // =====================================================================
  const ctx = canvas.getContext ? canvas.getContext('2d') : null;
  if (!ctx) return { erro: 'sem contexto 2d', log };

  const medirTinta = () => {
    const w = canvas.width, h = canvas.height;
    if (!w || !h) return { tinta: 0, motivo: 'buffer 0x0' };
    const img = ctx.getImageData(0, 0, w, h);
    const px = img.data;
    let n = 0;
    for (let k = 3; k < px.length; k += 4) if (px[k] > 32) n++;
    return { tinta: n, w, h };
  };

  const antes = medirTinta();
  dizer('tinta ANTES: ' + antes.tinta + ' de ' + (antes.w * antes.h));

  // =====================================================================
  // (E) PERCORRER AS COMBINACOES pela preferencia do app
  // =====================================================================
  // *O definirOEqualizador e' a porta do app — o mesmo que o painel usa.*
  // ***MEDIDO: as funcoes estao em globalThis DIRETO*** *(app.js L10801:
  // globalThis.definirOEqualizador = ...), e **nao** dentro de Roquetify.*
  // *A primeira versao procurava em Roquetify e parou com "nao existe".*
  const definir = globalThis.definirOEqualizador || R.definirOEqualizador;
  if (typeof definir !== 'function') {
    return { erro: 'globalThis.definirOEqualizador nao existe', log, achados: procurar() };
  }

  const resultados = [];
  for (const c of combinacoes) {
    let aplicou = false;
    try {
      aplicou = definir({
        ligado: true, estilo: c.estilo, forma: c.forma, modo: c.modo,
      }) === true;
    } catch (e) {
      resultados.push({ ...c, erro: String(e && e.message || e) });
      continue;
    }
    // *deixar o quadro correr*
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    const m = medirTinta();
    resultados.push({ ...c, aplicou, ...m });
  }

  // =====================================================================
  // (F) O RECORTE ACOMPANHA O TAMANHO?
  // =====================================================================
  const capa = document.querySelector('.vitrine-capa') || document.querySelector('#vitrine-capa');
  const clip = capa ? getComputedStyle(capa).clipPath : null;
  dizer('clip-path da capa: ' + (clip ? (clip.slice(0, 40) + '… (' + clip.length + ' chars)') : 'nenhum'));

  return {
    log,
    resultados,
    canvas: { w: Math.round(r.width), h: Math.round(r.height), bufferW: canvas.width, bufferH: canvas.height },
    noPresente: !!no,
  };

  // -------------------------------------------------------------------
  function procurar() {
    // *Onde estao os candidatos?* *Nao afirmar que nao existem sem listar.*
    return {
      canvases: [...document.querySelectorAll('canvas')].map((c) => ({
        id: c.id || '(sem id)', classe: c.className || '(sem classe)',
        w: c.width, h: c.height,
      })),
      vitrines: [...document.querySelectorAll('[id*=vitrine]')].slice(0, 10).map((e) => ({
        id: e.id, tag: e.tagName, open: e.open,
      })),
      chavesRoquetify: Object.keys(globalThis.Roquetify || {}).slice(0, 20),
    };
  }
}
`;

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then(r => r.json());
  const pag = lista.filter(t => t.type === 'page');
  const alvo = pag.find(p => (p.url || '').includes('4173')) || pag[0];
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });
  let seq = 0; const pend = new Map();
  const consola = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.consoleAPICalled') {
      consola.push((m.params.args || []).map((a) => a.value ?? a.description ?? '?').join(' '));
    }
    if (m.method === 'Runtime.exceptionThrown') {
      consola.push('EXCECAO: ' + (m.params.exceptionDetails?.text || '?'));
    }
    if (m.id && pend.has(m.id)) {
      const { ok, erro } = pend.get(m.id); pend.delete(m.id);
      if (m.error) erro(new Error(JSON.stringify(m.error))); else ok(m.result);
    }
  };
  const enviar = (method, params) => new Promise((ok, erro) => {
    const id = ++seq; pend.set(id, { ok, erro });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
  return { ws, enviar, consola, alvo };
}

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  fs.mkdirSync(SAIDA, { recursive: true });

  console.log('='.repeat(80));
  console.log(' AS 16 NO APP A CORRER — o canvas da vitrine, e nao um criado pela sonda');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Log.enable');

  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 70));

  const combos = [];
  for (const estilo of ['normal', 'circular', 'curva', 'segmentos']) {
    for (const forma of ['barras', 'onda']) {
      for (const modo of ['espelhado', 'continuo']) {
        combos.push({ estilo, forma, modo });
      }
    }
  }

  console.log('\n  >>> ABRIR A VITRINE e ligar o visualizador ANTES de medir.');
  console.log('      (a armadilha #1104: um <dialog> fechado mede 0x0)');

  // *Abrir a vitrine e ligar o visualizador — pelo caminho do app.*
  // =====================================================================
  // ***#1129 — UM BOTAO DE ALTERNAR NAO E' IDEMPOTENTE***
  // =====================================================================
  // ***MEDIDO, e a sonda mordeu-se a si propria:***
  //
  //     a 1.a corrida .... vitrine ABERTA · canvas 370x370 · tinta 0
  //     a 2.a corrida .... vitrine FECHADA · canvas 0x0
  //
  // *Porque a 1.a abriu e a 2.a FECHOU — `#vitrine-toggle` e' de alternar, e
  // eu clicava sem ler o estado.*
  //
  // > ### ***"Um botao que alterna so' se carrega com o estado na mao.*
  // > ### *Carregar as cegas e' abrir ou fechar ao calhas."***
  //
  // **A cura: LER o estado e so' clicar se estiver no lado errado.**
  // =====================================================================
  const abertura = await cdp.enviar('Runtime.evaluate', {
    expression: `(async () => {
      const r = {};
      const v = document.querySelector('#vitrine');
      const estaAberta = () => v
        ? (v.open === true || (!v.hasAttribute('hidden') && v.offsetWidth > 0))
        : false;

      r.abertaAntes = estaAberta();
      if (v && !r.abertaAntes) {
        const alternar = document.querySelector('#vitrine-toggle');
        if (alternar) { alternar.click(); await new Promise((k) => setTimeout(k, 500)); }
      }
      r.aberta = estaAberta();
      r.vitrineExiste = !!v;

      // ligar o visualizador pelo dono certo — #vtr-visual-ligar
      // *E ESTE TAMBEM ALTERNA: ler o aria-pressed antes.*
      const lig = document.querySelector('#vtr-visual-ligar');
      r.ligarExiste = !!lig;
      if (lig) {
        r.ligadoAntes = lig.getAttribute('aria-pressed') === 'true';
        if (!r.ligadoAntes) { lig.click(); await new Promise((k) => setTimeout(k, 500)); }
        r.ligadoDepois = lig.getAttribute('aria-pressed') === 'true';
      }

      // *As funcoes estao em globalThis DIRETO, e nao em Roquetify.*
      const def = globalThis.definirOEqualizador
        || (globalThis.Roquetify && globalThis.Roquetify.definirOEqualizador);
      if (typeof def === 'function') {
        def({ ligado: true });
        await new Promise((k) => setTimeout(k, 400));
        r.definirExiste = true;
      } else {
        r.definirExiste = false;
      }

      // =================================================================
      // A ARMADILHA (*2*) DO MAPA: A VITRINE NAO DESENHA SEM MUSICA
      // =================================================================
      // *MEDIDO na primeira corrida com o canvas certo (370x370, vitrine
      // aberta, o no' presente):* **tinta 0 em TODAS as 16.**
      //
      // *E nao era o desenho: era nao haver som.* **O AnalyserNode devolve
      // zeros sem fonte, o temSinal e' falso em todas as bandas, e nada
      // pinta.** *A regra do cruzado.mjs a funcionar: «nao desenhar quando
      // nao ha' nada para ler».*
      //
      // ***A cura e' injetar um WAV SINTETICO no <audio>*** *— a receita que
      // o mapa ja' registava («a vitrine nao desenha sem musica — e' preciso
      // injetar um WAV sintetico no audio»).*
      //
      // *O WAV e' gerado aqui em JS puro: um tom de 220 Hz com harmonicos,
      // 1 s, 44100 Hz, 16 bits.* *Nao se descarrega nada.*
      // =================================================================
      const audio = document.querySelector('#audio-player') || document.querySelector('audio');
      r.audioExiste = !!audio;
      if (audio) {
        try {
          const taxa = 44100, seg = 2, n = taxa * seg;
          const buf = new ArrayBuffer(44 + n * 2);
          const dv = new DataView(buf);
          const txt = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
          txt(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); txt(8, 'WAVE');
          txt(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true);
          dv.setUint16(22, 1, true); dv.setUint32(24, taxa, true);
          dv.setUint32(28, taxa * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
          txt(36, 'data'); dv.setUint32(40, n * 2, true);
          for (let i = 0; i < n; i++) {
            const t = i / taxa;
            // *um acorde: 110 + 220 + 330 + 550 Hz, com envelope*
            const v = 0.18 * (Math.sin(2 * Math.PI * 110 * t)
              + 0.7 * Math.sin(2 * Math.PI * 220 * t)
              + 0.5 * Math.sin(2 * Math.PI * 330 * t)
              + 0.35 * Math.sin(2 * Math.PI * 550 * t));
            dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true);
          }
          const blob = new Blob([buf], { type: 'audio/wav' });
          audio.src = URL.createObjectURL(blob);
          audio.loop = true;
          audio.muted = true;      // *sem som no auto-falante; o grafo analisa na mesma*
          audio.volume = 0.01;
          await audio.play().catch(() => {});
          await new Promise((k) => setTimeout(k, 700));
          r.audioTocando = !audio.paused;
          r.audioSrc = (audio.src || '').startsWith('blob:');
        } catch (e) {
          r.audioErro = String(e && e.message || e);
        }
      }
      return r;
    })()`,
    awaitPromise: true, returnByValue: true, timeout: 30000,
  });
  const ab = abertura.result.value || {};
  console.log('      vitrine existe: ' + ab.vitrineExiste
    + ' · aberta (antes: ' + ab.abertaAntes + ') → ' + ab.aberta
    + ' · botao ligar: ' + ab.ligarExiste
    + ' · visualizador: ' + ab.ligadoDepois);
  console.log('      audio: existe=' + ab.audioExiste
    + ' tocando=' + ab.audioTocando
    + ' (WAV sintetico: ' + ab.audioSrc + ')'
    + (ab.audioErro ? ' ERRO: ' + ab.audioErro : ''));
  console.log('      definirOEqualizador: ' + ab.definirExiste);

  const expr = `(${FUNCAO})(${JSON.stringify({ combinacoes: combos })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (v.log) {
    console.log('\n  --- o que a pagina diz ---');
    for (const l of v.log) console.log('      ' + l);
  }

  if (v.erro) {
    console.log('\n  [PAROU] ' + v.erro);
    if (v.achados) {
      console.log('\n  --- o que EXISTE (para nao dizer «nao ha» sem listar) ---');
      console.log('      canvases: ' + JSON.stringify(v.achados.canvases));
      console.log('      vitrines: ' + JSON.stringify(v.achados.vitrines));
      console.log('      window.Roquetify: ' + JSON.stringify(v.achados.chavesRoquetify));
    }
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  --- as 16 no canvas DA VITRINE ---');
  const w = v.canvas.bufferW, h = v.canvas.bufferH;
  console.log('  %-28s %8s %9s %8s'
    .replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'combinacao'.padEnd(28) + 'aplicou'.padStart(8)
    + 'tinta'.padStart(9) + 'vazio%'.padStart(9));
  console.log('  ' + '-'.repeat(70));

  let mudas = 0;
  for (const x of v.resultados) {
    const rot = `${x.estilo}|${x.forma}|${x.modo}`;
    if (x.erro) { console.log('  ' + rot.padEnd(28) + 'ERRO: ' + x.erro); continue; }
    const pct = 100 * (1 - x.tinta / Math.max(1, x.w * x.h));
    if (!x.tinta) mudas++;
    console.log('  ' + rot.padEnd(28)
      + String(x.aplicou).padStart(8)
      + String(x.tinta).padStart(9)
      + pct.toFixed(0).padStart(8) + '%'
      + (x.tinta === 0 ? '   <<< MUDA' : ''));
  }

  console.log('\n' + '='.repeat(80));
  console.log(' VEREDITO');
  console.log('='.repeat(80));
  console.log('  canvas da vitrine .... ' + w + 'x' + h + ' (buffer)');
  console.log('  combinacoes mudas .... ' + mudas + ' de ' + v.resultados.length);
  console.log('  no do visualizador ... ' + (v.noPresente ? 'presente' : 'nao encontrado'));

  const erros = cdp.consola.filter((l) => /error|excecao|exception/i.test(l));
  console.log('  erros na consola ..... ' + erros.length);
  for (const e of erros.slice(0, 6)) console.log('      ' + e.slice(0, 100));

  if (!mudas && !v.erro) {
    console.log('\n  >>> Todas as 16 desenham no canvas DA VITRINE.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
