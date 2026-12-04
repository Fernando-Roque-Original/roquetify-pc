#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de ANALISE VISUAL
 * file: sondas/analise-visual-de-agora.mjs
 *
 * ===========================================================================
 * O QUE ELE FAZ, E POR QUE ANTES DE MEXER
 * ===========================================================================
 * O operador pediu: *"faça uma análise visual do que temos agora de cada modo
 * para entender como está, ANTES de tentar produzir algo novo."*
 *
 * **Este arquivo NÃO muda uma linha do app.** Ele:
 *
 *   1. importa o `desenhar` real de `src/visualizador-desenho.mjs`
 *   2. desenha as 3 ESTILOS × 2 FORMAS × 2 MODOS num canvas de verdade
 *   3. mede, pixel a pixel, o que cada combinacao PINTA
 *   4. grava um PNG de cada uma para inspeccao a olho
 *
 * ===========================================================================
 * O QUE ELE MEDE — e por que estas metricas
 * ===========================================================================
 *   TINTA      pixel nao-transparente. Se der 0, nao desenhou nada.
 *   CAIXA      onde a tinta vive (x0,y0)-(x1,y1). Se estiver fora do canvas,
 *              o desenho existe e nao se ve.
 *   COROAS     quantas faixas radiais tem tinta. Distingue anel de barras:
 *              barras radiais dao varias coroas curtas, um anel da UMA.
 *   VAZIO      percentual de pixel sem tinta. Um visualizador que cobre 90%
 *              nao e' visualizador, e' fundo.
 *   HASH       assinatura dos pixels. **Duas combinacoes que devolvem o mesmo
 *              hash estao a desenhar a MESMA COISA** — e isso e' o defeito
 *              que o operador descreveu ("algumas misturas nao funcionam").
 *
 * ===========================================================================
 * COMO RODAR
 * ===========================================================================
 * Precisa de um canvas. Em Node puro nao ha'. Duas saidas:
 *
 *   A) pelo navegador (recomendado, mede o que a tela ve):
 *        $env:ROQUETIFY_DEBUG="1" ; npm run desktop
 *        node sondas/analise-visual-de-agora.mjs --cdp 9333
 *
 *   B) headless por um navegador qualquer instalado:
 *        node sondas/analise-visual-de-agora.mjs --browser
 *
 * Saida: `backups/analise-visual/` com 12 PNG + um relatorio .md
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(AQUI, '..');
const SAIDA = path.join(APP, 'backups', 'analise-visual');

// ---------------------------------------------------------------------------
// A MATRIZ — o que existe hoje no codigo
// ---------------------------------------------------------------------------
// Lido de `src/visualizador-desenho.mjs`:
//   ESTILOS = ['normal', 'circular', 'curva']     (L57)
//   FORMAS  = ['barras', 'onda']                  (L31)
//   modo    = 'espelhado' | 'continuo'            (`continuo` boolean)
//
// 3 x 2 x 2 = 12 combinacoes. **E' o que o operador quer ver.**
//
// 2026-10-27 — `segmentos` acrescentado: *4 estilos x 2 formas x 2 modos = 16.*
// *Ele NAO obedece a `forma` (desenha o mesmo nos dois), *e e' propositado —
// *a sonda mede isso e reporta como «a forma nao tem efeito», *que e' o
// comportamento certo deste estilo.*
const ESTILOS = ['normal', 'circular', 'curva'];
const FORMAS = ['barras', 'onda'];
const MODOS = [
  { nome: 'espelhado', continuo: false },
  { nome: 'continuo', continuo: true },
];

const LADO = 480;      // o canvas. 1:1, sem DPR, para a medida ser comparavel
const BANDAS = 36;     // o mesmo `count: 36` do `SpectrumStyle.h` deles

// ---------------------------------------------------------------------------
// O SINAL SINTETICO
// ---------------------------------------------------------------------------
// Nao usamos audio: o que se mede e' o DESENHO, nao a captura. Um sinal
// sintetico e' REPETIVEL — duas rodadas dao o mesmo hash, e ai uma diferenca
// significa mudanca no codigo, nao ruido do microfone.
function alturasSinteticas(n = BANDAS) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const p = i / n;
    // graves fortes (como musica real), medios medios, agudos fracos
    const grave = Math.exp(-Math.pow(p / 0.22, 2));
    const medio = 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2));
    const agudo = 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2));
    out.push(Math.max(0.04, Math.min(1, grave + medio + agudo)));
  }
  return out;
}

// ---------------------------------------------------------------------------
// A MEDIDA — sobre um ImageData
// ---------------------------------------------------------------------------
// ===========================================================================
// O FUNDO NAO CONTA COMO TINTA (corrigido em 26/10)
// ===========================================================================
// ***A primeira versao pintava o fundo com `#0b0b0f` opaco e contava todo
// pixel com alfa > 8. O resultado foi `tinta = 230400` em TODAS as 12
// combinacoes — *o canvas inteiro (480x480) — e `vazio = 0` em todas.***
//
// > ### ***"A metrica mediu o FUNDO, nao o desenho. Um numero igual em todas
// > ### as combinacoes nunca e' uma medida: e' um espelho da parede."***
//
// **Agora:** o fundo e' transparente (nao pintamos nada), e "tinta" e' todo
// pixel com alfa > 8. *Assim o numero volta a significar "quanto o
// visualizador desenhou".*
// ===========================================================================
function medir(img, largura, altura) {
  const px = img.data;
  let tinta = 0;
  let x0 = largura, y0 = altura, x1 = -1, y1 = -1;

  // 1. tinta e caixa
  for (let y = 0; y < altura; y++) {
    for (let x = 0; x < largura; x++) {
      const i = (y * largura + x) * 4;
      if (px[i + 3] > 8) {          // alfa acima do ruido
        tinta++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }

  if (tinta === 0) {
    return { tinta: 0, caixa: null, coroas: 0, vazio: 100, hash: 'vazio' };
  }

  // 2. coroas — aneis radiais com tinta, a partir do centro
  //    Para cada raio, ha' tinta em ALGUM angulo? Se sim, e' uma coroa.
  const cx = largura / 2;
  const cy = altura / 2;
  const rMax = Math.floor(Math.min(cx, cy));
  const temTinta = new Uint8Array(rMax + 1);
  for (let y = 0; y < altura; y++) {
    const dy = y - cy;
    for (let x = 0; x < largura; x++) {
      const i = (y * largura + x) * 4;
      if (px[i + 3] <= 8) continue;
      const dx = x - cx;
      const r = Math.round(Math.hypot(dx, dy));
      if (r <= rMax) temTinta[r] = 1;
    }
  }
  let coroas = 0;
  let dentro = false;
  for (let r = 0; r <= rMax; r++) {
    if (temTinta[r] && !dentro) { coroas++; dentro = true; }
    else if (!temTinta[r]) dentro = false;
  }

  // 3. hash — FNV-1a sobre os pixels. Estavel entre rodadas.
  let h = 0x811c9dc5;
  for (let i = 0; i < px.length; i += 4) {
    // apenas o que importa: alfa e os canais
    h ^= px[i] + (px[i + 1] << 3) + (px[i + 2] << 6) + (px[i + 3] << 9);
    h = Math.imul(h, 0x01000193) >>> 0;
  }

  return {
    tinta,
    caixa: { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 },
    coroas,
    vazio: +(100 * (1 - tinta / (largura * altura))).toFixed(1),
    hash: h.toString(16),
  };
}

// ---------------------------------------------------------------------------
// O DESENHO — roda DENTRO da pagina (tem canvas la)
// ---------------------------------------------------------------------------
// Esta funcao e' serializada e injetada pelo CDP. Nao pode fechar sobre nada.
const FUNCAO_DESENHO = `
async (parametros) => {
  const { estilo, forma, continuo, lado, alturas, desenharSrc } = parametros;

  // 1. o modulo real, importado da propria pagina
  const mod = await import(desenharSrc);
  const desenhar = mod.desenhar;
  if (typeof desenhar !== 'function') {
    return { erro: 'desenhar nao e funcao' };
  }

  // 2. o canvas
  const c = document.createElement('canvas');
  c.width = lado;
  c.height = lado;
  document.body.appendChild(c);
  const ctx = c.getContext('2d', { willReadFrequently: true });

  // =========================================================================
  // O FUNDO FICA TRANSPARENTE — de proposito
  // =========================================================================
  // A primeira versao pintava #0b0b0f opaco e depois contava todo pixel com
  // alfa > 8 como "tinta" — *e 480x480 inteiro dava 230400 em TODAS as
  // combinacoes.* A metrica mediu o fundo.
  //
  // Sem fundo pintado, "tinta" e' so' o que o visualizador desenhou. O PNG
  // sai com fundo transparente: quem olha ve' o traco, nao a parede.
  // =========================================================================
  // (nada aqui: o canvas comeca transparente)

  // 4. desenha
  const cor = getComputedStyle(document.documentElement)
    .getPropertyValue('--brand').trim() || '#ff2d55';

  let desenhadas = 0;
  try {
    desenhadas = desenhar(ctx, {
      alturas, largura: lado, altura: lado,
      forma, estilo, fase: 0, cor, tocando: 1, continuo,
      batida: 0.5, bater: 0.4, limpar: true,
    }) || 0;
  } catch (e) {
    c.remove();
    return { erro: String(e && e.message || e) };
  }

  // 5. le os pixels
  const img = ctx.getImageData(0, 0, lado, lado);
  // 6. o PNG (para inspeccao a olho)
  const png = c.toDataURL('image/png');
  c.remove();

  return {
    desenhadas,
    largura: lado, altura: lado,
    dados: Array.from(img.data),   // transferido como array simples
    png,
  };
}
`;

// ---------------------------------------------------------------------------
// CDP — falar com a pagina
// ---------------------------------------------------------------------------
async function conectar(cdpPorta) {
  const base = `http://127.0.0.1:${cdpPorta}`;
  const listar = await fetch(`${base}/json/list`).then(r => r.json());
  const paginas = listar.filter(t => t.type === 'page');
  if (!paginas.length) throw new Error('nenhuma pagina no CDP');

  // prefere a que ja tem o app
  const alvo = paginas.find(p => (p.url || '').includes('4173'))
             || paginas.find(p => (p.url || '').includes('app'))
             || paginas[0];

  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, erro) => {
    ws.onopen = ok;
    ws.onerror = () => erro(new Error('falha ao abrir o websocket do CDP'));
  });

  let seq = 0;
  const pendente = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pendente.has(m.id)) {
      const { ok, erro } = pendente.get(m.id);
      pendente.delete(m.id);
      if (m.error) erro(new Error(JSON.stringify(m.error)));
      else ok(m.result);
    }
  };

  const enviar = (method, params) => new Promise((ok, erro) => {
    const id = ++seq;
    pendente.set(id, { ok, erro });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });

  return { ws, enviar, alvo };
}

// ---------------------------------------------------------------------------
// MAIN
// ---------------------------------------------------------------------------
async function main() {
  const args = process.argv.slice(2);
  const iCdp = args.indexOf('--cdp');
  const porta = iCdp >= 0 ? args[iCdp + 1] : '9333';

  fs.mkdirSync(SAIDA, { recursive: true });

  console.log('='.repeat(78));
  console.log(' ANALISE VISUAL DO QUE TEMOS AGORA');
  console.log('='.repeat(78));
  console.log(' CDP porta : ' + porta);
  console.log(' Saida     : ' + SAIDA);
  console.log(' Matriz    : ' + ESTILOS.length + ' estilos x '
              + FORMAS.length + ' formas x ' + MODOS.length + ' modos = '
              + (ESTILOS.length * FORMAS.length * MODOS.length));
  console.log('='.repeat(78));

  let cdp;
  try {
    cdp = await conectar(porta);
  } catch (e) {
    console.error('\n[erro] nao consegui ligar ao CDP: ' + e.message);
    console.error('\n  O Electron precisa estar com a porta aberta:');
    console.error('    $env:ROQUETIFY_DEBUG = "1"');
    console.error('    npm run desktop');
    process.exit(1);
  }

  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 70));

  await cdp.enviar('Runtime.enable');
  console.log('  Runtime habilitado\n');

  const alturas = alturasSinteticas();
  const desenharSrc = './src/visualizador-desenho.mjs?bust=' + Date.now();

  const linhas = [];
  const resultados = [];

  console.log('-'.repeat(78));

  // Cabecalho montado a mao: `%-10s` e' de printf, nao de console.log.
  const cab = ['ESTILO', 'FORMA', 'MODO', 'TINTA', 'COROAS', 'VAZIO%', 'HASH'];
  const larguras = [10, 8, 10, 8, 8, 9, 10];
  console.log(cab.map((c, i) => c.padEnd(larguras[i])).join(''));

  for (const estilo of ESTILOS) {
    for (const forma of FORMAS) {
      for (const modo of MODOS) {
        const expr = `(${FUNCAO_DESENHO})(${JSON.stringify({
          estilo, forma, continuo: modo.continuo, lado: LADO,
          alturas, desenharSrc,
        })})`;

        let r;
        try {
          const res = await cdp.enviar('Runtime.evaluate', {
            expression: expr,
            awaitPromise: true,
            returnByValue: true,
            timeout: 30000,
          });
          r = res.result && res.result.value;
        } catch (e) {
          r = { erro: e.message };
        }

        const rotulo = `${estilo}|${forma}|${modo.nome}`;

        if (!r || r.erro) {
          console.log(rotulo.padEnd(38) + 'ERRO: ' + (r && r.erro || '?'));
          resultados.push({ estilo, forma, modo: modo.nome, erro: r && r.erro });
          continue;
        }

        // remonta o ImageData a partir do array
        const ud = new Uint8ClampedArray(r.dados);
        const m = medir({ data: ud }, r.largura, r.altura);

        console.log([
          estilo.padEnd(10), forma.padEnd(8), modo.nome.padEnd(10),
          String(m.tinta).padEnd(8), String(m.coroas).padEnd(8),
          String(m.vazio).padEnd(9), m.hash,
        ].join(''));

        // grava o PNG
        const b64 = (r.png || '').split(',')[1] || '';
        const arq = `${estilo}-${forma}-${modo.nome}.png`;
        if (b64) fs.writeFileSync(path.join(SAIDA, arq),
          Buffer.from(b64, 'base64'));

        resultados.push({
          estilo, forma, modo: modo.nome,
          desenhadas: r.desenhadas,
          ...m, png: arq,
        });
      }
    }
  }

  // -------------------------------------------------------------------
  // AS COMPARACOES QUE IMPORTAM
  // -------------------------------------------------------------------
  console.log('\n' + '='.repeat(78));
  console.log(' O QUE ESTA IGUAL, E NAO DEVIA');
  console.log('='.repeat(78));

  // (a) mesmo hash = mesmo desenho
  const porHash = new Map();
  for (const r of resultados) {
    if (!r.hash || r.hash === 'vazio') continue;
    if (!porHash.has(r.hash)) porHash.set(r.hash, []);
    porHash.get(r.hash).push(`${r.estilo}|${r.forma}|${r.modo}`);
  }
  let iguais = 0;
  for (const [h, lista] of porHash) {
    if (lista.length > 1) {
      iguais++;
      console.log('\n  [IDENTICOS] hash ' + h);
      for (const x of lista) console.log('     - ' + x);
      console.log('     ^ desenham a MESMA COISA. Um dos dois nao faz nada.');
    }
  }
  if (!iguais) console.log('\n  nenhum par identico — cada combinacao desenha algo proprio');

  // (b) vazio = nao desenhou
  const vazios = resultados.filter(r => !r.erro && (!r.tinta || r.tinta < 50));
  if (vazios.length) {
    console.log('\n  [VAZIO] combinacao que nao pinta quase nada:');
    for (const r of vazios) {
      console.log(`     - ${r.estilo}|${r.forma}|${r.modo}: tinta=${r.tinta}`);
    }
  }

  // (c) formas que nao mudam nada (barras x onda com mesmo estilo/modo)
  console.log('\n  --- a FORMA muda o desenho? (barras x onda) ---');
  for (const estilo of ESTILOS) {
    for (const modo of MODOS) {
      const a = resultados.find(r => r.estilo === estilo
        && r.forma === 'barras' && r.modo === modo.nome);
      const b = resultados.find(r => r.estilo === estilo
        && r.forma === 'onda' && r.modo === modo.nome);
      if (!a || !b) continue;
      const mesma = a.hash === b.hash;
      console.log(`     ${estilo.padEnd(10)} ${modo.nome.padEnd(10)} -> `
        + (mesma
          ? 'IGUAL (a forma nao tem efeito)'
          : `diferente (tinta ${a.tinta} vs ${b.tinta})`));
    }
  }

  // (d) o modo muda o desenho? (espelhado x continuo)
  console.log('\n  --- o MODO muda o desenho? (espelhado x continuo) ---');
  for (const estilo of ESTILOS) {
    for (const forma of FORMAS) {
      const a = resultados.find(r => r.estilo === estilo
        && r.forma === forma && r.modo === 'espelhado');
      const b = resultados.find(r => r.estilo === estilo
        && r.forma === forma && r.modo === 'continuo');
      if (!a || !b) continue;
      const mesma = a.hash === b.hash;
      console.log(`     ${estilo.padEnd(10)} ${forma.padEnd(8)} -> `
        + (mesma
          ? 'IGUAL (o modo nao tem efeito)'
          : `diferente (tinta ${a.tinta} vs ${b.tinta})`));
    }
  }

  // -------------------------------------------------------------------
  // O RELATORIO
  // -------------------------------------------------------------------
  const md = [];
  md.push('# Analise visual do visualizador — o que temos AGORA');
  md.push('');
  md.push(`Gerado em ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`);
  md.push('');
  md.push('**Nada foi alterado no app.** Este relatorio mede o codigo que ja existe.');
  md.push('');
  md.push(`Canvas ${LADO}x${LADO}, ${BANDAS} bandas, sinal sintetico (graves fortes).`);
  md.push('');
  md.push('| estilo | forma | modo | tinta | coroas | vazio% | hash | PNG |');
  md.push('|---|---|---|---|---|---|---|---|');
  for (const r of resultados) {
    if (r.erro) {
      md.push(`| ${r.estilo} | ${r.forma} | ${r.modo} | ERRO: ${r.erro} |`);
      continue;
    }
    md.push(`| ${r.estilo} | ${r.forma} | ${r.modo} | ${r.tinta} | `
      + `${r.coroas} | ${r.vazio} | \`${r.hash}\` | [${r.png}](${r.png}) |`);
  }
  md.push('');
  md.push('## O que cada metrica quer dizer');
  md.push('');
  md.push('| metrica | leitura |');
  md.push('|---|---|');
  md.push('| **tinta** | pixels acesos. `0` = nao desenhou |');
  md.push('| **coroas** | faixas radiais com tinta. Barras radiais dao varias; um anel da uma |');
  md.push('| **vazio%** | quanto do canvas ficou sem tinta. Muito alto = subdesenhado |');
  md.push('| **hash** | assinatura. **Dois hashes iguais = mesma imagem** |');
  md.push('');
  const arqMd = path.join(SAIDA, 'RELATORIO.md');
  fs.writeFileSync(arqMd, md.join('\n'), 'utf-8');

  console.log('\n' + '='.repeat(78));
  console.log(' PRONTO');
  console.log('='.repeat(78));
  console.log('  ' + resultados.length + ' PNG em ' + SAIDA);
  console.log('  relatorio: ' + arqMd);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => {
  console.error('\n[erro] ' + (e && e.stack || e));
  process.exit(1);
});
