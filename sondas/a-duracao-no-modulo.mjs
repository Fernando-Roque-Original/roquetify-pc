/**
 * language: JavaScript (ESM) — a duracao, testada NO MODULO (fora do browser)
 * file: sondas/a-duracao-no-modulo.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA NAO USA O BROWSER
 * ===========================================================================
 * *A anterior pendurou-se 300 s a' espera do `music.youtube.com` a partir da
 * pagina do app.* *Tres causas possiveis, todas minhas:*
 *
 *     1 · a `INNERTUBE_KEY` que eu escrevi de memoria esta' errada
 *     2 · o **CORS** bloqueia o POST a `music.youtube.com` a partir da pagina
 *     3 · o `cacar` recursivo (profundidade 20) ficou preso no payload
 *
 * ***A via certa: importar o MODULO em Node, que nao tem CORS.***
 *
 * O que se mede:
 *   1. o que o `searchYouTubeVideos` devolve — *`duration` vem a 0?*
 *   2. se vem 0, **qual** campo tem a duracao (procura com um `Set` de visitados,
 *      *para nao entrar em ciclo*)
 */

import { searchYouTubeVideos } from "../src/youtube-music.mjs";

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** *Caça a duração sem ciclos: um `Set` de nos visitados.* */
function cacarDuracoes(raiz, limite = 12) {
  const vistos = new Set();
  const achados = [];
  const pilha = [[raiz, "$", 0]];
  while (pilha.length && achados.length < limite) {
    const [no, path, d] = pilha.pop();
    if (!no || typeof no !== "object" || d > 22) continue;
    if (vistos.has(no)) continue;
    vistos.add(no);
    for (const [k, v] of Object.entries(no)) {
      if (typeof v === "string" && /^\d{1,2}:\d{2}(:\d{2})?$/.test(v)) achados.push({ valor: v, caminho: `${path}.${k}` });
      else if (v && typeof v === "object") pilha.push([v, `${path}.${k}`, d + 1]);
    }
  }
  return achados;
}

async function main() {
  console.log('='.repeat(94));
  console.log(' A DURACAO, NO MODULO (Node, sem CORS)');
  console.log('='.repeat(94) + '\n');

  for (const q of ['lofi 3 horas estudo', 'lofi para estudar brasil']) {
    console.log(`  ══════════ «${q}» ══════════`);
    const controle = new AbortController();
    const timer = setTimeout(() => controle.abort(), 25000);
    let videos = [];
    try {
      videos = await searchYouTubeVideos(q, 6, controle.signal);
    } catch (e) {
      console.log(`     *** erro: ${e.name} — ${e.message} ***`);
    } finally { clearTimeout(timer); }

    console.log(`     devolveu ***${videos.length}*** itens`);
    for (const v of videos.slice(0, 6)) {
      console.log(`        · ${String(v.title).slice(0, 56).padEnd(56)} dur=***${v.duration}***  canal=${String(v.artist).slice(0, 22)}`);
    }

    if (!videos.length) { console.log('     (nada — o endpoint recusou)'); continue; }

    if (videos.every((v) => !v.duration)) {
      console.log('\n     *** TODOS com duration 0 — onde esta a duracao? ***');
      // *a duracao nao esta no que o collectTracks devolveu; *procura-se no payload cru.*
      // *Para isso, repete-se o POST e caça-se no JSON inteiro.*
      const achados = await procurarNoPayloadCru(q);
      if (achados.length) {
        for (const a of achados.slice(0, 8)) console.log(`        ***${a.valor}***  em  ${a.caminho}`);
      } else {
        console.log('        (nenhuma string de duracao no payload)');
      }
    }
    console.log('');
    await espera(300);
  }

  console.log('='.repeat(94));
}

/** *Repete o POST e caça a duração no JSON inteiro — *o mesmo corpo do módulo.* */
async function procurarNoPayloadCru(query) {
  // *os mesmos valores que o `youtube-music.mjs` usa*
  const SEARCH_URL = "https://music.youtube.com/youtubei/v1/search";
  const INNERTUBE_KEY = "AIzaSyC9XL3ZjWddXya6X74dJoCTL-WEYFDNX30";
  const CLIENT = { clientName: "WEB_REMIX", clientVersion: "1.20240904.01.00" };
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), 25000);
  try {
    const r = await fetch(`${SEARCH_URL}?key=${INNERTUBE_KEY}`, {
      method: "POST",
      signal: controle.signal,
      headers: { "content-type": "application/json", "x-goog-api-format-version": "2" },
      body: JSON.stringify({ context: { client: CLIENT }, query })
    });
    if (!r.ok) { console.log(`        *** HTTP ${r.status} ***`); return []; }
    const payload = await r.json();
    return cacarDuracoes(payload);
  } catch (e) {
    console.log(`        *** payload cru: ${e.name} ***`);
    return [];
  } finally { clearTimeout(timer); }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
