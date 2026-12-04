// Código de NAVEGADOR: as faixas dos canais SEM CHAVE tocam no <audio> de verdade?
// Arquivo separado de propósito: código de browser dentro de template literal
// quebra na crase — cinco vezes hoje.
//
// ===========================================================================
// O QUE JA FOI MEDIDO — e o que falta
// ===========================================================================
// MEDIDO fora do navegador, pelos BYTES:
//
//   spotify    -> 100/100 `full`, 1.521 ms
//   deezer     -> 4/4 `full`
//   soundcloud -> 162 kbps, 4.204.530 B para 208 s
//   bandcamp   -> 128 kbps, 5.406.301 B para 338 s
//
// **Mas "os bytes estao certos" NAO e "o audio toca".** Sao coisas diferentes:
//
//   - o container pode ter assinatura valida (EBML, MP3) e mesmo assim o
//     `<audio>` recusar
//   - o `Content-Type` pode estar errado
//   - a duracao pode divergir do que o app mostra
//
// **Esta sonda poe cada faixa no `<audio>` REAL e mede o que acontece.**
//
// ===========================================================================
// O QUE ELA MEDE
// ===========================================================================
// Para cada provedor sem chave:
//   1. importa uma faixa pelo caminho normal
//   2. aponta o `<audio>` para a rota do stream do provedor
//   3. espera carregar
//   4. le `readyState`, `duration`, o `error.code`, e se o `currentTime` ANDA
//
// **A prova de que toca nao e `readyState >= 2` — e o `currentTime` avancar.**
// Um elemento que carrega metadados e fica parado nao esta tocando.

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function esperarPor(condicao, ms, passo = 200) {
  const limite = Date.now() + ms;
  while (Date.now() < limite) {
    try { if (condicao()) return true; } catch { /* ainda nao */ }
    await esperar(passo);
  }
  return false;
}

const relatorio = { provedores: [] };

try {
  const audio = document.getElementById('audio-player');
  if (!audio) return { __erro: 'sem #audio-player' };

  // -------------------------------------------------------------------------
  // OS ALVOS — um por provedor sem chave
  // -------------------------------------------------------------------------
  const ALVOS = [
    {
      provedor: 'soundcloud',
      corpo: { provider: 'soundcloud', id: 'maddecent/sets/mad-decent', publicPreview: true },
      // A rota se monta do `streamUrl`: `soundcloud:<trackId>`
      montarRota: (t) => `/api/soundcloud-stream?trackId=${encodeURIComponent(String(t.streamUrl).replace(/^soundcloud:/, ''))}`,
    },
    {
      provedor: 'deezer',
      corpo: { provider: 'deezer', id: '908622995', publicPreview: true },
      // O Deezer resolve para `ytmusic:<id>` — a rota e a do YouTube Music.
      montarRota: (t, resolvido) => {
        const id = String(resolvido?.streamUrl ?? '').replace(/^ytmusic:/, '');
        return id ? `/api/ytmusic-stream?videoId=${encodeURIComponent(id)}` : null;
      },
      precisaResolver: true,
    },
    // =========================================================================
    // AUDIUS — o canal que entrega 320 kbps
    // =========================================================================
    // MEDIDO: `25.251.020 B / 631 s` e `98.151.500 B / 2454 s`, ambos a 320 kbps.
    // **Mas "os bytes sao 320 kbps" NAO e "o audio toca".**
    //
    // **A rota dele e DIFERENTE dos outros:** o `streamUrl` ja e um caminho
    // RELATIVO do proprio servidor (`/api/music-stream/<id>`), sem prefixo de
    // provedor. Foi o terceiro erro de URL que eu cometi nesta rodada.
    {
      provedor: 'audius',
      buscar: { termo: 'lofi hip hop', fonte: 'audius' },
      montarRota: (t) => (String(t.streamUrl).startsWith('/api/') ? String(t.streamUrl) : null),
    },
    {
      provedor: 'internet-archive',
      buscar: { termo: 'lofi hip hop', fonte: 'internet-archive' },
      montarRota: (t) => (String(t.streamUrl).startsWith('/api/') ? String(t.streamUrl) : null),
    },
  ];

  for (const alvo of ALVOS) {
    const registro = { provedor: alvo.provedor };
    try {
      // ---------------------------------------------------------------------
      // 1. Obtem a faixa — por IMPORT ou por BUSCA
      // ---------------------------------------------------------------------
      let faixa = null;
      if (alvo.corpo) {
        const r = await fetch('/api/playlist-import', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify(alvo.corpo),
        });
        const dados = await r.json();
        if (!dados.tracks?.length) {
          registro.erro = dados.error ?? `HTTP ${r.status}`;
          relatorio.provedores.push(registro);
          continue;
        }
        faixa = dados.tracks[0];
      } else {
        // **A ROTA E `/api/music-search`** — o `/api/search` nao existe.
        const u = new URL('/api/music-search', location.origin);
        u.searchParams.set('q', alvo.buscar.termo);
        u.searchParams.set('category', 'tracks');
        u.searchParams.set('limit', '20');
        const r = await fetch(u);
        const dados = await r.json();
        const itens = dados?.items ?? [];
        // **O `source` e o que diz de QUEM veio** — nao se adivinha pelo nome.
        faixa = itens.find((i) => String(i.source) === alvo.buscar.fonte) ?? null;
        if (!faixa) {
          registro.erro = `a busca nao devolveu faixa de "${alvo.buscar.fonte}"`;
          relatorio.provedores.push(registro);
          continue;
        }
      }
      registro.faixa = faixa.name;
      registro.duracaoDeclarada = faixa.durationSeconds;
      registro.streamUrl = faixa.streamUrl;
      registro.playbackType = faixa.playbackType;

      // ---------------------------------------------------------------------
      // 2. Monta a rota — e, se precisar, resolve antes
      // ---------------------------------------------------------------------
      let resolvido = null;
      if (alvo.precisaResolver) {
        const u = new URL('/api/music-resolve', location.origin);
        u.searchParams.set('title', faixa.name ?? '');
        u.searchParams.set('artist', faixa.creator ?? '');
        if (faixa.durationSeconds) u.searchParams.set('durationSeconds', String(Math.round(faixa.durationSeconds)));
        const rr = await fetch(u);
        const jj = await rr.json();
        resolvido = jj?.item ?? null;
        registro.escopo = resolvido?.playbackScope ?? 'NENHUM';
      }

      const rota = alvo.montarRota(faixa, resolvido);
      if (!rota) { registro.erro = 'nao consegui montar a rota'; relatorio.provedores.push(registro); continue; }
      registro.rota = rota;

      // ---------------------------------------------------------------------
      // 3. POE NO <audio> DE VERDADE
      // ---------------------------------------------------------------------
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      await esperar(200);

      let erroDeMidia = null;
      const ouvirErro = () => { erroDeMidia = audio.error?.code ?? 'sem codigo'; };
      audio.addEventListener('error', ouvirErro, { once: true });

      audio.src = rota;
      audio.load();
      await audio.play().catch(() => {});

      const carregou = await esperarPor(() => audio.readyState >= 2 || audio.error, 40000);
      await esperar(2500);   // deixa o currentTime andar

      // **A PROVA DE QUE TOCA: o currentTime AVANCOU.**
      // `readyState >= 2` so diz que os metadados chegaram.
      const posicaoA = audio.currentTime;
      await esperar(1500);
      const posicaoB = audio.currentTime;
      const andou = posicaoB > posicaoA + 0.05;

      registro.carregou = carregou;
      registro.readyState = audio.readyState;
      registro.duracaoLida = Math.round((audio.duration || 0) * 10) / 10;
      registro.currentTime = Math.round(posicaoB * 10) / 10;
      registro.oAudioANDOU = andou;
      registro.erroDeMidia = erroDeMidia ?? audio.error?.code ?? null;
      registro.networkState = audio.networkState;

      audio.removeEventListener('error', ouvirErro);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    } catch (erro) {
      registro.erro = erro?.message ?? String(erro);
    }
    relatorio.provedores.push(registro);
    await esperar(500);
  }
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
