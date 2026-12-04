#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de VERIFICACAO NO APP (v3)
 * file: sondas/as-16-com-espera-do-quadro.mjs
 *
 * ===========================================================================
 * O QUE AS DUAS VERSAOES ANTERIORES DEIXARAM EM ABERTO
 * ===========================================================================
 * v1 (`as-16-no-app-a-correr`) ... 12 das 16 com `tinta = 12.118` IGUAL
 *                                  -> *suspita de residuo*
 * v2 (`as-16-no-app-limpo`) ...... 12 das 16 com `tinta = 0`
 *                                  -> *suspita de quadro apanhado a meio*
 * v3 (`o-que-o-laco-ve`) ......... TODAS com ~8.500, *e o espiao sem uma
 *                                  unica chamada*
 *
 * ***As tres medicaram o MESMO desenho e deram tres respostas diferentes.***
 *
 * > ### ***"Tres medidas do mesmo sujeito nao podem dar tres numeros — *a
 * > ### menos que o sujeito se mexa, e o instrumento nao espere por ele."***
 *
 * ===========================================================================
 * A CAUSA, e ela esta' no relogio
 * ===========================================================================
 * O laco do visualizador desenha a **30 Hz** (`QUADROS_POR_SEGUNDO = 30`,
 * `INTERVALO_MS = 33`) — *e o `requestAnimationFrame` do headless **para
 * sozinho quando a janela nao e' visivel** (o proprio runtime o documenta,
 * `visualizador-runtime.mjs` L166).*
 *
 * **E o laco faz `clearRect` e depois `desenhar` — *no mesmo quadro.***
 * *Quem ler entre os dois ve' o canvas VAZIO.*
 *
 * ***Um `requestAnimationFrame` do lado de fora nao sincroniza com o laco do
 * app*** *— e' outro relogio.*
 *
 * ===========================================================================
 * A CURA
 * ===========================================================================
 * **Nao medir ATE' QUANDO.** *Medir e esperar que o valor ESTABILIZE:*
 *
 *     1. ler a tinta
 *     2. esperar 60 ms
 *     3. ler outra vez
 *     4. se forem iguais, aceitar
 *     5. se nao, repetir ate' 10 vezes
 *
 * *Assim apanha-se o valor de REPOUSO do laco, e nao um instante ao calhas.*
 * **E guarda-se o numero de tentativas** — *se uma combinacao precisou de 9 e
 * outra de 1, isso tambem e' informacao.*
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = 
async (parametros) => {
  const { combinacoes } = parametros;
  const log = [];

  const canvas = document.querySelector('#vitrine-visualizador');
  if (!canvas) return { erro: 'sem canvas', log };
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { erro: 'sem contexto', log };

  const definidor = globalThis.definirOEqualizador
    || (globalThis.Roquetify && globalThis.Roquetify.definirOEqualizador);
  const leitor = globalThis.lerOEqualizador
    || (globalThis.Roquetify && globalThis.Roquetify.lerOEqualizador);
  if (typeof definidor !== 'function') return { erro: 'sem definirOEqualizador', log };

  const medir = () => {
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = img.data;
    let tinta = 0;
    let h = 0x811c9dc5;
    for (let k = 0; k < px.length; k += 4) {
      if (px[k + 3] > 32) tinta++;
      h ^= px[k] + (px[k + 1] << 3) + (px[k + 2] << 6) + px[k + 3];
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return { tinta, hash: h.toString(16) };
  };

  // *Esperar o valor ESTABILIZAR — nao «esperar um tempo».*
  const estabilizar = async (maxTent = 10, ms = 60) => {
    let anterior = medir();
    let tent = 1;
    for (let k = 0; k < maxTent; k++) {
      await new Promise((ok) => setTimeout(ok, ms));
      const agora = medir();
      tent++;
      if (agora.tinta === anterior.tinta && agora.hash === anterior.hash) {
        return { ...agora, tentativas: tent, estavel: true };
      }
      anterior = agora;
    }
    return { ...anterior, tentativas: tent, estavel: false };
  };

  const resultados = [];
  for (const c of combinacoes) {
    definidor({ ligado: true, estilo: c.estilo, forma: c.forma, modo: c.modo });
    const lido = typeof leitor === 'function' ? leitor() : {};
    const m = await estabilizar();
    resultados.push({
      pedido: c.estilo + '|' + c.forma + '|' + c.modo,
      lidoEstilo: lido.estilo,
      ...m,
    });
  }

  return { log, resultados, canvas: { w: canvas.width, h: canvas.height } };
}
;

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then(r => r.json());
  const pag = lista.filter(t => t.type === 'page');
  const alvo = pag.find(p => (p.url || '').includes('4173')) || pag[0];
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });
  let seq = 0; const pend = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      const { ok, erro } = pend.get(m.id); pend.delete(m.id);
      if (m.error) erro(new Error(JSON.stringify(m.error))); else ok(m.result);
    }
  };
  const enviar = (method, params) => new Promise((ok, erro) => {
    const id = ++seq; pend.set(id, { ok, erro });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
  return { ws, enviar };
}

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(84));
  console.log(' AS 16 NO APP — medindo ATE ESTABILIZAR, e nao ate um tempo');
  console.log('='.repeat(84));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  // preparar: vitrine aberta, viz ligado, audio
  await cdp.enviar('Runtime.evaluate', {
    expression: `(async () => {
      const v = document.querySelector('#vitrine');
      const aberta = v ? (v.open === true || (!v.hasAttribute('hidden') && v.offsetWidth > 0)) : false;
      if (v && !aberta) {
        const t = document.querySelector('#vitrine-toggle');
        if (t) { t.click(); await new Promise((k) => setTimeout(k, 600)); }
      }
      const def = globalThis.definirOEqualizador;
      // ===================================================================
      // 2026-10-27 - O DISCO TEM DE ESTAR EM redondo
      // ===================================================================
      // MEDIDO com o-disco-em-cada-estilo.mjs: o estado do operador era
      // disco = capa, e a guarda do runtime (visualizador-runtime.mjs:394)
      // para o laco nesse caso:
      //
      //     if (pref?.disco === 'capa') return false;
      //
      // E a regra e' do operador, com estas palavras:
      //     «deixa o quadrado sem animacoes quando decidir por somente a capa
      //      da musica na vitrine ela nao tera efeitos somente havera efeitos
      //      se for disco»
      //
      // Logo, em capa, SO' o circular desenha - porque o
      // exigeDiscoRedondo o forca a redondo.
      //
      // As outras 12 nao desenham por DECISAO, e nao por defeito.
      // A sonda e' que media no modo errado.
      // ===================================================================
      const definirODisco = globalThis.definirODisco;
      if (typeof definirODisco === 'function') definirODisco('redondo');
      if (typeof def === 'function') def({ ligado: true });
      await new Promise((k) => setTimeout(k, 400));
      return true;
    })()`,
    awaitPromise: true, returnByValue: true, timeout: 30000,
  });

  const combos = [];
  for (const estilo of ['normal', 'circular', 'curva', 'segmentos']) {
    for (const forma of ['barras', 'onda']) {
      for (const modo of ['espelhado', 'continuo']) {
        combos.push({ estilo, forma, modo });
      }
    }
  }

  const expr = `(${FUNCAO})(${JSON.stringify({ combinacoes: combos })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 180000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); try { cdp.ws.close(); } catch {} return; }

  console.log('\n  canvas: ' + v.canvas.w + 'x' + v.canvas.h);

  console.log('\n  %-28s %10s %10s %10s %8s'
    .replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'combinacao'.padEnd(28) + 'lido.estilo'.padStart(13)
    + 'tinta'.padStart(11) + 'hash'.padStart(11) + 'tent'.padStart(7));
  console.log('  ' + '-'.repeat(80));

  const hashes = new Map();
  let zero = 0, instavel = 0;
  for (const x of v.resultados) {
    if (!x.estavel) instavel++;
    if (!x.tinta) zero++;
    console.log('  ' + String(x.pedido).padEnd(28)
      + String(x.lidoEstilo).padStart(13)
      + String(x.tinta).padStart(11)
      + String(x.hash).padStart(11)
      + String(x.tentativas).padStart(7)
      + (!x.tinta ? '  <<< ZERO' : '')
      + (!x.estavel ? '  <<< nao estabilizou' : ''));
    if (!hashes.has(x.hash)) hashes.set(x.hash, []);
    hashes.get(x.hash).push(x.pedido);
  }

  console.log('\n' + '='.repeat(84));
  console.log(' VEREDITO');
  console.log('='.repeat(84));
  console.log('  combinacoes com tinta ZERO ..... ' + zero + ' de ' + v.resultados.length);
  console.log('  combinacoes que NAO estabilizaram ' + instavel);
  console.log('  hashes distintos ............... ' + hashes.size);

  const iguais = [...hashes.entries()].filter(([, l]) => l.length > 1);
  if (iguais.length) {
    console.log('\n  combinacoes com o MESMO hash:');
    for (const [h, l] of iguais) console.log('    ' + h + ' -> ' + l.join(' · '));
  }

  if (!zero && !instavel) {
    console.log('\n  >>> As 16 desenham no app a correr, com pixels proprios.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
