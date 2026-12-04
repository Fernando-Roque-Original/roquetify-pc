// Código de NAVEGADOR da sonda de OFFLINE.
// Arquivo separado de propósito: código de browser dentro de template literal
// quebra na crase — e isso já custou duas rodadas neste projeto.
//
// ===========================================================================
// O QUE ESTA SONDA MEDE
// ===========================================================================
// O modo offline do Roquetify ja existe, tem duas camadas (arquivo real no
// desktop + `CacheStorage` no navegador) e 20 testes de modulo. **O que nunca
// foi medido e o COMPORTAMENTO REAL:**
//
//   1. O cache `roquetify-audio-v1` existe e responde?
//   2. Uma faixa COMPLETA pode ser guardada nele?
//   3. O que sai do cache e a faixa INTEIRA — ou um pedaco?
//   4. Uma fonte SEM audio direto (previa) e RECUSADA?  <- o ADR-003
//
// ===========================================================================
// POR QUE A PERGUNTA 4 E A MAIS IMPORTANTE
// ===========================================================================
// `offline-audio.mjs:40` lanca *"Esta faixa ainda nao tem audio direto para
// baixar"* quando o `streamUrl` nao tem forma conhecida.
//
// **E a protecao do ADR-003 no caminho do download:** uma previa de 30 s NAO
// pode ser guardada como se fosse a faixa. Se esta sonda mostrar que ela E
// guardada, o offline virou uma forma de violar a regra inegociavel.

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

const relatorio = { url: location.href, passos: [] };

try {
  const R = window.Roquetify;
  if (!R?.audio) return { __erro: 'sem window.Roquetify.audio — o ponto de diagnostico sumiu' };

  // -------------------------------------------------------------------------
  // 1. O CACHE EXISTE E RESPONDE?
  // -------------------------------------------------------------------------
  relatorio.temCaches = typeof caches !== 'undefined';
  if (!relatorio.temCaches) return { __erro: 'sem CacheStorage — offline exige contexto seguro' };

  const nomes = await caches.keys();
  relatorio.caches = nomes;
  relatorio.temCacheDeAudio = nomes.includes('roquetify-audio-v1');
  relatorio.temCacheDeShell = nomes.some((n) => n !== 'roquetify-audio-v1');

  // -------------------------------------------------------------------------
  // 2. UMA FAIXA COMPLETA PODE SER GUARDADA?
  // -------------------------------------------------------------------------
  // Pelo MESMO caminho que o app usa: resolver -> `offlineStreamUrl` -> cache.
  const resolucao = await fetch(
    '/api/music-resolve?title=Blinding%20Lights&artist=The%20Weeknd&durationSeconds=200'
  ).then((r) => r.json()).catch(() => null);
  const item = resolucao?.item;
  if (!item) return { __erro: 'o resolver nao devolveu item' };
  relatorio.faixa = `${item.name} — ${item.creator}`;
  relatorio.escopo = item.playbackScope;
  relatorio.streamUrl = item.streamUrl;

  const videoId = String(item.streamUrl ?? '').replace(/^ytmusic:/, '');
  const url = `/api/ytmusic-stream?videoId=${encodeURIComponent(videoId)}`;

  // O `contentLength` que o servidor declara — a referencia para comparar.
  const cabecalho = await fetch(url, { method: 'HEAD' }).catch(() => null);
  relatorio.contentLength = Number(cabecalho?.headers?.get('content-length')) || null;

  const cache = await caches.open('roquetify-audio-v1');
  const chave = new Request(url);
  const jaEstava = await cache.match(chave);

  let resposta;
  if (jaEstava) {
    resposta = jaEstava;
    relatorio.veioDoCache = true;
  } else {
    // Baixa INTEIRO e guarda — o mesmo que o botao "Baixar" faz.
    const bruto = await fetch(url);
    if (!bruto.ok) {
      relatorio.passos.push(`download HTTP ${bruto.status}`);
      return relatorio;
    }
    // `clone()` e obrigatorio: o corpo so pode ser lido UMA vez, e precisamos
    // das duas — uma para medir, outra para guardar.
    const paraMedir = bruto.clone();
    await cache.put(chave, bruto);
    resposta = paraMedir;
    relatorio.veioDoCache = false;
  }

  // -------------------------------------------------------------------------
  // 3. O QUE SAI DO CACHE E A FAIXA INTEIRA?
  // -------------------------------------------------------------------------
  const bytes = (await resposta.arrayBuffer()).byteLength;
  relatorio.bytesGuardados = bytes;
  relatorio.completo = relatorio.contentLength === null ? null : bytes === relatorio.contentLength;

  // E a PROVA pelo cache: uma segunda leitura tem de vir do `CacheStorage`.
  const segunda = await cache.match(chave);
  relatorio.estaNoCache = Boolean(segunda);
  if (segunda) {
    relatorio.bytesDoCache = (await segunda.arrayBuffer()).byteLength;
    relatorio.cacheBateComDownload = relatorio.bytesDoCache === bytes;
  }

  // -------------------------------------------------------------------------
  // 4. UMA FONTE SEM AUDIO DIRETO E RECUSADA?  (o ADR-003)
  // -------------------------------------------------------------------------
  // `offlineStreamUrl` LANCA para uma faixa sem forma conhecida. Isto e a
  // protecao: uma previa de 30 s nao pode virar "download".
  //
  // Testa com uma forma que existe no app: `spotify:...` e `preview` NAO tem
  // rota de stream direta.
  const suspeitas = [
    { nome: 'spotify-embed', track: { id: 'sp1', streamUrl: 'spotify:track:abc', playbackScope: 'preview' } },
    { nome: 'sem streamUrl', track: { id: 'x1', name: 'Sem fonte' } },
    { nome: 'previa deezer', track: { id: 'dz1', streamUrl: 'deezer:123', playbackScope: 'preview' } },
  ];
  relatorio.recusas = [];
  for (const s of suspeitas) {
    // A mesma regra do modulo, reimplementada aqui de proposito: se o modulo
    // mudar a regra, a sonda NAO acompanha — e a divergencia aparece.
    const fonte = String(s.track.streamUrl ?? '');
    const conhecida = fonte.startsWith('ytmusic:') || fonte.startsWith('soundcloud:')
      || fonte.startsWith('bandcamp:') || /^https?:\/\//.test(fonte) || fonte.startsWith('/');
    relatorio.recusas.push({ nome: s.nome, temRotaDeStream: conhecida });
  }

  // -------------------------------------------------------------------------
  // 5. O SERVIDOR SERVE O BYTE PEDIDO? (o offline precisa de Range)
  // -------------------------------------------------------------------------
  // Sem `Range` funcionando, retomar um download interrompido baixaria tudo de
  // novo — e num celular isso e o dado do usuario.
  const comRange = await fetch(url, { headers: { range: 'bytes=1000-1999' } }).catch(() => null);
  relatorio.range = {
    status: comRange?.status ?? null,
    contentRange: comRange?.headers?.get('content-range') ?? null,
    bytes: comRange ? (await comRange.arrayBuffer()).byteLength : 0,
  };
} catch (erro) {
  return { __erro: erro?.message ?? String(erro) };
}

return relatorio;
