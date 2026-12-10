# Pesquisa Técnica Completa: Filtro de Plataforma na Busca, Expansão do Acervo Musical e Spotify (2025–2026)

> **Data:** 2026-12-10 · **Base auditada:** Roquetify v5.1.0 (`roquefity-pc`, `roquefity-normal-celular`, `roquetify-lite-celular`)
> **Metodologia:** 4 trilhas paralelas de investigação (Spotify Áudio & Catálogo · Catálogo Global / `linux.do` / GitHub / GitLab / Self-Hosted · Auditoria de Código & UX de Filtro de Plataforma · Cascata de Resolução de Áudio, ISRC & Direct-Stream) ancoradas exclusivamente em fontes primárias (documentações oficiais, repositórios GitHub/GitLab, issues técnicas e inspeção direta `arquivo:linha`).
> **Política de Licenças (`--target proprietary`):** Permitidas para dependência/código: `MIT`, `BSD`, `Apache-2.0` pura, `ISC`, `CC0`, `Unlicense`. **VETO absoluto para cópia de código:** `GPL-*`, `AGPL-*`, `LGPL-*`, `NOASSERTION`, `CC-BY-NC` ou cláusulas não-comerciais (analisados apenas via README/issues ou consumidos estritamente via API HTTP pública).

---

## Sumário Executivo — Os 6 Achados de Maior Impacto

1. **Filtro por plataforma na busca é ganho simultâneo de UX, latência e descoberta:**
   - Hoje o PC (`server.mjs:3733-3894`) dispara **10 a 13 provedores em paralelo** dentro de um único `Promise.all` com timeout global de **12.000 ms** — sem timeout individual por provedor e sem `?sources=`. A resposta fica presa no provedor mais lento (fila serial global do MusicBrainz de 1,1 s/req em `server.mjs:448-462`, N+1 do Internet Archive em `server.mjs:601-623` e N+1 do Bandcamp em `src/bandcamp.mjs:209-242`).
   - Três camadas de deduplicação (`src/rank.mjs:2195-2396`, `src/fila-inteligente.mjs:382-456` e `src/search.js:224-309`) atribuem até **~185 pts** a Deezer/Spotify contra **-70 pts** ao SoundCloud (penalidade `-75` de `ehProvavelUploaderHandle`), **85 pts** ao Bandcamp e **0** de peso de fonte para pastas locais (`source: "local"` nem entra na busca!), escondendo remixes, flips, masters e arquivos locais.
   - No Android (`ServidorLocal.java:874-940`), `/api/providers` anuncia 6 provedores (com schema incompatível `"audio": true/false`), mas `/api/music-search` consulta **somente YouTube Music** (e Vídeos YT quando `expandida=1`), ignorando Deezer, iTunes, Audius, Internet Archive e Radio Browser mesmo já tendo código/proxies para eles no mesmo arquivo.

2. **Por que o Spotify "some" da busca hoje (e como destravar o catálogo inteiro em minutos):**
   - O fluxo PKCE oficial do Roquetify (`src/spotify-auth.mjs:105`, `src/oauth-defaults.mjs:70-83`) proíbe `Client Secret` por design, mas `server.mjs:3803-3805` exige `if (spotifyClientId && spotifyClientSecret)` e `server.mjs:6117` **nem passa `spotifyAuth`** para `searchMusic`!
   - **Cuidado crítico ao destravar:** `mapSpotifyTrack` (`src/providers.js:994`) ainda junta múltiplos artistas com `.join(", ")` sem preencher `artistNames`, um bug que o próprio projeto já mediu derrubar o acerto no YouTube Music de **100% para 17%**. E `spotifyCollection` (`server.mjs:3982, 4002`) precisa ser blindado contra as quebras de **Fev/Mar 2026** da Spotify Web API (`403` em `/top-tracks` e renomeação `tracks` → `items` em playlists).

3. **A verdade técnica sobre pegar áudio direto do Spotify em 2025–2026:**
   - **Não existe áudio direto gratuito do Spotify:** conta **Spotify Premium** é exigida server-side em Web Playback SDK, `librespot`, Web API Playback e no novo CLI oficial **Spotify Soloist** (lançado em 13/Ago/2026, binário fechado que expira a cada 90 dias).
   - **Web Playback SDK dentro do Electron:** bloqueado no Electron stock (sem Widevine CDM/VMP). Mesmo com `castlabs/electron-releases` (**MIT**), a assinatura VMP de desenvolvimento falha com **HTTP 500/403** em `api.spotify.com/v1/widevine-license/v1/audio/license` no Windows/macOS; VMP de produção exige cadastro EVS/termos Widevine e segue sem suporte oficial da Spotify.
   - **`librespot-org/librespot` (Rust, MIT):** funciona apenas até **320 kbps Ogg Vorbis** (FLAC Lossless foi trancado atrás do **PlayPlay DRM**, issue `#1583` encerrada como *won't fix*), aboliu usuário/senha (apenas OAuth/Zeroconf), e em 2025–2026 enfrenta bloqueio progressivo **`error audio key 0 1`** (`#1649`, `#1664`, `#1735`) em contas Premium novas/migradas sem correção garantida no cliente. Bulk downloaders (`zotify`/`votify`) geram **banimentos permanentes de conta**.
   - **Caminho vencedor no Roquetify:** **(a)** destravar catálogo Spotify via sessão PKCE + **Ponte ISRC-first → YouTube Music / SoundCloud / Bandcamp** (100% funcional para contas Free e Premium, zero DRM/ban); **(b)** opcionalmente, para usuários Premium que queiram ouvir direto da fonte Spotify (inclusive Lossless), oferecer **Controle Remoto Spotify Connect** usando métodos já presentes em `src/spotify-api.js:590-718` ou Web Playback SDK apenas quando aberto no navegador real.

4. **A cascata de resolução (`/api/music-resolve`) tem 6 bugs fáceis de corrigir + zero fallback cross-provider:**
   - **Bug de sobrescrita ISRC (`server.mjs:3495, 3506`):** mesmo quando o ISRC casa perfeitamente (`isrc-verified`, `casamentoAproximado: false`), `resolveMusic` sobrescreve ambos para `"approximate"` / `true`!
   - **Bug MusicBrainz ISRC (`src/providers.js:221`):** `String(recording.isrcs?.[0] ?? "")` vira `"[object Object]"` no JSON do WS/2.
   - **Gate obsoleto de iframe (`server.mjs:1242-1273`):** `youtubePlayable` exige `/oembed` (iframe embeddable), descartando Art Tracks oficiais que tocam normalmente via `<audio>` InnerTube.
   - **Vazamento SoundCloud Go+ 30 s (`src/soundcloud.mjs:108-139, 230`):** não filtra `policy === "SNIP"`, `access === "preview"`, `full_duration` vs `duration`, `/preview/hls`, soma `#EXTINF:` do `.m3u8` nem envia `track_authorization`, violando o contrato ADR-003 (`fullOnly: true`).
   - **Zero fallback cross-provider:** quando o YouTube Music não encontra uma faixa indie ou sofre `403`/`429`, `resolveMusic` pula direto para prévia de 30 s da Deezer (que `app.js:9966` rejeita) sem tentar **Local → SoundCloud Full → Bandcamp → Audius → Piped/Invidious**.

5. **Resiliência do YouTube/InnerTube contra HTTP 403, SABR/UMP e BotGuard `poToken` (100% MIT):**
   - A trinca **`LuanRT/YouTube.js` + `LuanRT/BgUtils` + `LuanRT/googlevideo` (`SabrStream`)** — toda sob licença **MIT** — resolve a exigência 2025–2026 de `poToken` (com *content binding* por `videoId` e rotação pareada com `visitorData`) e streams *SABR-only* (yt-dlp `#12482`), sem encostar no plugin GPL `bgutil-ytdlp-pot-provider`.
   - No `src/youtube-music.mjs:206-242` atual, `visitorData` só é enviado para `VISIONOS` (os fallbacks `IOS`, `ANDROID` e `ANDROID_VR` vão sem `visitorData`!). Estender `visitorData` + circuit-breaker por cliente + failover HTTP para API pública **Piped/Invidious** (zero código AGPL copiado) fecha o ciclo anti-403.

6. **Como multiplicar o acervo musical e substituir recomendações sem risco jurídico:**
   - **P0 — OpenSubsonic Client (`Apache-2.0` spec):** 1 cliente HTTP desbloqueia **Navidrome, Gonic, Funkwhale e Jellyfin (via plugin `Subfin` MIT)** com **FLAC bit-perfect (`stream?format=raw`)** direto da biblioteca pessoal/NAS do usuário.
   - **P0 — ListenBrainz API (`CC0` dados) + MusicBrainz:** substitui definitivamente `/v1/recommendations` e `/related-artists` deprecados pelo Spotify em Nov/2024 (`similar-artists`, `lb-radio`, `explore/lb-radio`, `playlists/createdfor` — sem API key, comercialmente limpo, respeitando 1 req/s com cache).
   - **P1 — Catálogo legítimo adicional:** **Hearthis.at API v2** (eletrônica/DJ sets/indie, `stream_url` direto, sem API key), **Jamendo API v3.0** (corrigindo `code: 11` com `client_id` oficial próprio em `devportal.jamendo.com`), **Internet Archive `etree`** (shows ao vivo em FLAC 16/24-bit, obrigatoriamente sem anúncios/paywall).
   - **P2 (Opcional desacoplado) vs VETO:** tendência dominante na `linux.do` (`MusicFree` AGPL — só inspiração clean-room; `TuneFree` MIT) é sistema de plugins opcionais do usuário para nichos regionais (**Bilibili DASH 192k WBI** para anime/Vocaloid/VGM, **JioSaavn 320k**, **NetEase**). **VETO definitivo** para proxies de lossless pago (`GD Studio`, `hifi-api`/`monochrome` backend, `lucida.to`, `dab.yeet.su`, `squid.wtf`) por DMCA/ToS e quedas constantes.

---

## Arquitetura Alvo Integrada (Busca Filtrada + Cascata de Resolução)

```mermaid
flowchart TD
    U["Usuario (#search-input + #platform-nav + @atalhos)"] --> P["Parser Puro (src/search-sources.mjs)"]
    P -->|"sources=local"| LOC["Local + Offline + Biblioteca (0 ms, sem rede)"]
    P -->|"sources=plataforma unica"| ONE["1 Provedor Selecionado (sem dedup cross-provider)"]
    P -->|"sources=all ou multi"| FED["Fan-out com Timeout por Provedor (3-5 s)"]
    FED --> SP["Spotify PKCE (GET /v1/search limit<=10 + ISRC)"]
    FED --> YTM["YT Music / Videos (WEB_REMIX)"]
    FED --> IND["SoundCloud Full / Bandcamp / Audius / Hearthis / Jamendo / Archive"]
    FED --> OS["OpenSubsonic (Navidrome / Jellyfin+Subfin / Funkwhale FLAC)"]
    ONE --> RES["/api/music-resolve (Cascata 7 Estagios ADR-003)"]
    FED --> RES
    RES --> S1["1. Local / Offline (TSRC/ISRC + Identidade)"]
    S1 --> S2["2. YT Music ISRC Exact Match (InnerTube player, sem oembed)"]
    S2 --> S3["3. YT Music Identity+Duration (Multi-client + visitorData + BgUtils/SABR)"]
    S3 --> S4["4. SoundCloud Full (Non-SNIP + track_auth + #EXTINF check)"]
    S4 --> S5["5. Bandcamp Full (streamable + tralbum + retry 403/410)"]
    S5 --> S6["6. Audius / Hearthis / Internet Archive CC"]
    S6 --> S7["7. Piped / Invidious HTTP Failover (Circuit-Breaker, API publica)"]
```

---

## Parte 1 — Filtro de Plataforma na Busca (Auditoria + UX + Contrato Técnico)

### 1.1 Inventário Atual de Provedores e Paridade PC vs. Android

| Provedor | PC `tabelaDeProvedores` (`server.mjs:279-313`) | PC `searchMusic` (`server.mjs:3796-3832`) | Android `/api/providers` (`ServidorLocal.java:874-884`) | Android `/api/music-search` (`ServidorLocal.java:887-940`) | Gap Medido |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `youtube-music` | Sim (`full`) | Sim (`MUSIC_ONLY_PARAMS`) | Sim (`audio: true`) | **Sim** | Android não envia `MUSIC_ONLY_PARAMS` (`L5810-5814`), misturando vídeos e músicas. |
| `youtube-video` | **Omitido** | Só `videos` ou `expandida=1` | **Omitido** | Só `videos` ou `expandida=1` | Ausente em `/api/providers` e em `NOME_DA_FONTE` (`app.js:2118-2133`). |
| `spotify` | Condicional a `CLIENT_SECRET` | **Desligado no fluxo PKCE** (`L3803`) | Não | Não | `spotifyAuth` (PKCE) existe no PC e Android, mas nunca é usado na busca. |
| `deezer` | Sim (`preview`/`youtube-resolve`) | Sim | Sim (`audio: false`) | **NÃO CONSULTADO** | `buscarDeezer` já existe em `ServidorLocal.java:6534-6613`, mas não entra na busca. |
| `soundcloud` | Sim (`full`, prio 1) | Sim (até 10) | Não | Não (`HTTP 422`) | Vazamento de prévias Go+ 30s; indisponível no Android. |
| `bandcamp` | Sim (`full`, prio 2) | Sim (até 8, N+1) | Não | Não (`HTTP 422`) | Itens `streamable: false` vazam; indisponível no Android. |
| `audius` | Sim (`full`, prio 2) | Sim | Sim (`audio: true`) | **NÃO CONSULTADO** | Proxy `/api/music-stream/` já existe no Android (`L1550`), mas busca não chama. |
| `itunes` | Sim (`preview`/`youtube-resolve`) | Sim | Sim (`audio: false`) | **NÃO CONSULTADO** | Android já consulta iTunes em `resolverArtwork` (`L7946`). |
| `internet-archive` | Sim (`full`, CC) | Sim (N+1 até 6-8 reqs) | Sim (`audio: true`) | **NÃO CONSULTADO** | Proxy `/api/music-stream/archive` existe (`L1533`), mas busca não chama. |
| `radio-browser` | Sim (`live`) | Sim (`offset===0`) | Sim (`audio: true`) | **NÃO CONSULTADO** | Proxy `/api/music-radio/` existe (`L1528`), mas busca não chama. |
| `musicbrainz` | Sim (`metadata`) | Sim (fila serial 1,1s!) | Não | Não | Trava cauda da busca; bug `isrcs[0]` vira `"[object Object]"`. |
| `local` (Pastas PC + Offline) | **Omitido** | **NÃO CONSULTADO** | Não | Não | `carregarBibliotecaLocalPC` (`app.js:16888`) não cria índice buscável; `mergeSearchResults` (`src/search.js:229`) zera `localItems`. |

### 1.2 Por Que Remixes, Masters e Arquivos Locais Desaparecem Hoje

1. **`src/rank.mjs:2300-2303` (`deduplicarPorIdentidade`):** remove `remaster|remastered|deluxe|explicit` da chave de dedup; além disso, `pesoDoEscopo` (`full > partial > preview`) só desempataria em **empate exato de nota** (`L2390`), mas Deezer/Spotify recebem `+25` de ISRC e bônus de popularidade — vencendo e apagando faixas de áudio direto do Bandcamp/SoundCloud.
2. **`src/fila-inteligente.mjs:72-86, 200-252, 328-430` (`deduplicarGravacoesEquivalentes`):**
   - `PESO_FONTE`: Deezer/Spotify (`50`) ≈ **185 pts** vs Bandcamp (`25`) ≈ **85 pts** vs SoundCloud (`5 - 75 ehProvavelUploaderHandle`) ≈ **-70 pts** vs Local (fora da tabela + `temCapaValida` rejeita `/api/local-library/cover` em `L312`).
   - `ehProvavelUploaderHandle` aplica **-75 pts** a qualquer beatmaker/DJ com handle minúsculo/hífen/underscore no SoundCloud e canais `VEVO`/`Oficial`/`Topic` no YouTube, e depois `colapsaSemArtista` (`L424-425`) funde faixas de **artistas diferentes** sempre que `!d1 || !d2 || |d1-d2| <= 10` (duração `0` vira wildcard!).
   - `PRESERVAR_VERSAO_RE` (`L7-8`) não protege `flip`, `bootleg`, `edit`, `vip`, `rework`, `dub`, `remaster`, `extended`, `club mix`, `demo`, `unreleased`, `mixtape`, `session`.

### 1.3 Proposta de UX & Contrato (Baseada em Music Assistant `Apache-2.0`, VS Code `MIT`, Material Design 3 e NN/G)

- **Barra `#platform-nav` (sempre estilizada em `src/theme.css`, nunca tocando `styles.css`):**
  - Layout `flex-wrap: wrap; gap: 8px` (zero scrollbar horizontal), alvos de toque `>= 48px` no mobile, progressive disclosure (`Mais fontes ▾`) em telas estreitas.
  - **12 chips canônicos:** `Todas` · `Local` · `YouTube Music` · `Vídeos YT` · `Spotify` · `Deezer` · `SoundCloud` · `Bandcamp` · `Audius` · `iTunes` · `Archive` · `Rádios` (+ contadores discretos pós-busca e estado `aria-disabled` com tooltip quando não configurado/indisponível).
- **Seleção Híbrida (Material Design 3 + NN/G):**
  - **Clique simples = Single-Select (Choice Chip):** troca instantânea, consulta 1 provedor (resposta ~300–600 ms) e **desliga deduplicação cross-provider** (`dedupMode: "intra-provider"`), preservando 100% dos remixes do SoundCloud, masters do Bandcamp e versões do YouTube.
  - **Multi-Select sob demanda (Filter Chip):** `Ctrl/Cmd+Clique` no desktop ou botão `+ Combinar` no mobile (com checkmark + debounce de 350 ms).
- **Atalhos `@plataforma` no `#search-input` (VS Code / Raycast):**
  - `@local`, `@ytm`/`@yt`, `@ytv`, `@sp`, `@dz`, `@sc`, `@bc`, `@au`, `@it`, `@ia`, `@radio`, `@mb` reconhecidos somente no início da busca + espaço (sem conflitar com URLs ou `letra:`), com popover de autocompletar ao digitar `@` e sincronização com `#platform-nav`.
- **Clareza de Selos (`data-delivery` em `sourceBadge`):**
  - `Local · Pasta do PC` / `Offline` (`local`)
  - `<Fonte> · Áudio Direto` (`direct`: YT Music, SoundCloud, Bandcamp, Audius, Archive, OpenSubsonic)
  - `<Fonte> · Catálogo · Faixa Integral` (`catalog-resolve`: Spotify, Deezer, iTunes — informa claramente que toca inteira via ponte)
  - `Rádio · Ao Vivo` / `Parcial` / `Amostra 30s` (transparência ADR-003)
- **Contrato HTTP e Rotas:**
  - `GET /api/music-search?q=...&sources=soundcloud,bandcamp` (cache key `search:v3` no servidor e no frontend `src/search.js`).
  - `parseRoute()` (`src/app.js:5091-5121`) passa a dividir `[caminhoHash, queryHash]` antes do `.split("/")`, suportando deep-links `#/search/dilla/all?sources=soundcloud`.
  - Timeouts individuais por provedor no modo `"Todas"` (3 s para Archive/MusicBrainz/Bandcamp/Radio; 5 s para YT Music/Deezer/SoundCloud/Audius/Spotify/iTunes; teto global 6 s em vez de 12 s).

---

## Parte 2 — Spotify End-to-End (Catálogo, PKCE, Áudio Direto e Políticas 2024–2026)

### 2.1 Mudanças Quebradoras da Spotify Web API (Nov 2024 → Dez 2026)

| Data | Mudança Oficial (`developer.spotify.com`) | Impacto no Roquetify |
| :--- | :--- | :--- |
| **27 Nov 2024** | Remoção de `/recommendations`, `/audio-features`, `/audio-analysis`, `/related-artists`, Featured/Category Playlists e `preview_url` (30 s) para novos apps / Dev Mode | Exige motor de descoberta aberto (**ListenBrainz CC0**) e confirma que áudio completo deve vir da ponte ISRC, nunca de `preview_url`. |
| **Fev / Mar 2026** | Dev Mode exige **Spotify Premium** no dono do app; teto de **5 usuários** na allowlist; **`GET /v1/search` cai para `limit <= 10`**; playlists renomeiam `tracks` → `items` e só retornam itens se o usuário for dono/colaborador; **`/artists/{id}/top-tracks` retorna `403`**; `external_ids` (`isrc`) parcialmente restaurado em Mar/2026 | `server.mjs:3698` já limita busca a `10` (ótimo!), mas `server.mjs:3982, 4002` (`spotifyCollection`) quebram com `502`/`403` sem fallback! |
| **18 Jun 2026** | **Refresh tokens expiram em 180 dias** (renovar access token não estende prazo) | Tratar `400 invalid_grant` com mensagem amigável pedindo reconexão. |
| **23 Jul 2026** | Até 25 apps por conta, mas **cota compartilhada por conta de desenvolvedor** | Pool multi-OAuth só multiplica cota se os Client IDs vierem de contas distintas. |
| **13 Ago 2026** | **Spotify Soloist** (CLI oficial Spotify Connect) | Binário proprietário fechado, exige Premium + API key e expira a cada **90 dias**. |
| **8 Dez 2026** | 3 níveis: **Personal Tier** (≤5 usuários), **Business Tier** (sem barreira 250k MAU, exige verificação **KYB**), **Partner Tier** | Modelo local-first onde cada usuário opcionalmente usa seu próprio Client ID (Personal Tier) segue viável para catálogo/playlists. |

### 2.2 O Que Destravar no Código Atual do Roquetify (ROI Imediato, Risco Zero)

1. **Conectar sessão PKCE ao `/api/music-search` e `/api/music-collection` no PC (`server.mjs:308, 3788, 3803, 3977, 6117, 6129`):** criar `resolveSpotifyCatalogToken(request, spotifyAuth, signal)` tentando `spotifyAuth.token(cookie)` primeiro e caindo para Client Credentials só se existir no `.env`; incluir `Boolean(spotifyToken)` na chave de cache.
2. **Corrigir `mapSpotifyTrack` (`src/providers.js:994`):** usar `creator = artists[0]` + `artistNames: artists` (evitando a queda já medida de 100% → 17% em faixas com feat.).
3. **Blindar `spotifyCollection` (`server.mjs:3971-4029` e `ServidorLocal.java:3300-3310`):** capturar `403` em `/top-tracks` com fallback para `GET /v1/search?q=artist:"<nome>"&type=track&limit=10&market=BR`; migrar playlists para `/v1/playlists/{id}/items` com fallback Pathfinder/Embed para playlists de terceiros.
4. **Conectar busca Spotify PKCE no Android (`ServidorLocal.java:862-931`):** usar `spObterTokenValido` + `spMapearTrackDireto` (que já extrai `artists[0]` e `isrc` em `L3449-3456`!) em paralelo ao YouTube Music.

### 2.3 Comparativo das 3 Opções para Áudio Direto do Spotify (Usuários Premium)

| Opção | Mecanismo & Licença | Qualidade | Bloqueios Reais em 2025–2026 | Recomendação |
| :--- | :--- | :--- | :--- | :--- |
| **A. Ponte Catálogo PKCE + ISRC → YT/SC/BC** | Web API PKCE + `/api/music-resolve` | Opus/AAC/MP3/FLAC (conforme fonte) | Nenhum bloqueio DRM/ban; funciona para **Free e Premium** | **P0 — Padrão para todos** |
| **B. Controle Remoto Spotify Connect (Web API)** | `src/spotify-api.js:590-718` controlando app oficial / Soloist | Qualidade nativa do alvo (**inclui Lossless!**) | Exige Premium + outro app Spotify aberto + escopos `user-modify-playback-state` | **P1 — Melhor opt-in seguro para Premium** |
| **C. Sidecar `librespot` (Rust, MIT)** | Protocolo nativo Spotify Connect (apenas 1x real-time, nunca ripping) | Teto **320 kbps Ogg Vorbis** (FLAC bloqueado por PlayPlay `#1583`) | **`error audio key 0 1`** (`#1649`/`#1735`) quebra contas Premium novas/migradas; sem solução garantida | **P2 — Somente experimento opt-in no PC** com fallback automático para ponte ISRC |
| **D. Web Playback SDK (EME/Widevine)** | JS oficial da Spotify | AAC 256 kbps | **Bloqueado no Electron stock** e falha HTTP 500/403 em `castlabs/electron-releases` sem VMP de produção | **Inviável no Electron**; apenas se aberto no navegador real |

---

## Parte 3 — Cascata de Resolução de Áudio, ISRC & Hardening Direct-Stream

### 3.1 Correções P0 de Bugs Medidos no Código

| Bug Medido | Local (`arquivo:linha`) | Correção Cirúrgica |
| :--- | :--- | :--- |
| Sobrescrita silenciosa de `isrc-verified` para `approximate` | `server.mjs:3495, 3506` | Preservar `matchConfidence` e `casamentoAproximado` devolvidos por `searchYouTubeDirect`. |
| ISRC do MusicBrainz vira `"[object Object]"` | `src/providers.js:221` | Ler `typeof raw === "string" ? raw : raw?.id ?? ""`. |
| `youtubePlayable` exige iframe (`/oembed`) e rejeita Art Tracks oficiais | `server.mjs:1242-1273, 1393` | Validar via InnerTube `player` (`resolverYouTubeAudioComLoudness`), que já confirma `playabilityStatus === "OK"` e popula o cache de áudio! |
| `recording-candidates.mjs` aplica duração estrita antes do relaxamento | `src/recording-candidates.mjs:104, 119` | Alinhar `list()` e `resolve()` com `classificarDuracao(...) !== 'incompativel'` e aceitar `isrc`. |
| `provarQueAServe` não envia `userAgent` e não roda em `/api/ytmusic-stream` | `src/estado-de-stream.mjs:125-129`, `server.mjs:2228` | Passar `{ headers: { "user-agent": resolved.userAgent } }` e conectar `classificarFalhaDaCascata` (`server.mjs:37`). |
| `visitorData` só enviado ao `VISIONOS` | `src/youtube-music.mjs:222, 297-300` | Enviar `visitorData` também em `ANDROID_VR`, `IOS`, `ANDROID` + circuit-breaker por cliente. |
| SoundCloud Go+ 30s vaza na busca/stream + falta `track_authorization` + stampede de `client_id` | `src/soundcloud.mjs:41-97, 108-139, 230, 246-278`, `server.mjs:3160-3162` | Filtrar `policy`/`access`/`monetization_model`/`full_duration`/`/preview/hls` + validar soma `#EXTINF:` do `.m3u8` + passar `track_authorization` + single-flight `clientIdEmVoo` + propagar HTTP 422. |
| Bandcamp vaza `streamable: false`, ignora `expiresAt` e não faz retry em `403`/`410` | `src/bandcamp.mjs:47-55, 234-239`, `server.mjs:3022-3067` | Filtrar `detalhe.streamable === false`, decodificar todas entidades HTML em `lerTralbum`, honrar `expiresAt`, invalidar cache + 1 retry em `403`/`410` e tratar `close`/`drain`. |

### 3.2 Enriquecimento de ISRC & Cascata de 7 Estágios (100% ADR-003)

1. **Hidratação de ISRC na origem + sob demanda (< 500 ms com cache 24h):**
   - Extrair `TSRC`/`ISRC` de arquivos locais (`src/biblioteca-local-node.mjs`) e `publisher_metadata.isrc` no SoundCloud (`src/soundcloud.mjs`).
   - Quando `!isrc && catalogSource === "deezer"` com `remoteId`, consultar `GET https://api.deezer.com/track/{id}` (1,2 s timeout, cache 24h) para desbloquear ISRC em 100% da busca/charts Deezer!
   - Quando `isrc` existir mas faltar duração ou título estiver poluído, hidratar via `GET https://api.deezer.com/track/isrc:{ISRC}`.
2. **Ordem da Cascata (cada estágio com `AbortSignal` isolado, nunca caindo em prévia 30 s quando `fullOnly !== false`):**
   - **Estágio 1 — Local / Offline (`< 20 ms`):** `offlineAudio` + `localLibrary` por ISRC ou identidade+duração.
   - **Estágio 2 — YT Music ISRC Exact Match (`3,5 s`):** busca `"ISRC"` em `MUSIC_ONLY_PARAMS`, comparando contra `nucleoDoTitulo(title)` + `compararVersoes` + `pontuarDuracao`, validado via InnerTube `player`.
   - **Estágio 3 — YT Music Identity + Duration (`4 s`):** `consultasEmProgressao`, fallback InnerTube WEB, rotação `VISIONOS → ANDROID_VR → IOS → ANDROID → TV` (+ pilha MIT `LuanRT/BgUtils` + `LuanRT/googlevideo` `SabrStream` para *SABR-only* e `poToken`).
   - **Estágio 4 — SoundCloud Full (`3,5 s`):** somente faixas aprovadas pelo portão estrito anti-Go+ + verificação `#EXTINF:`.
   - **Estágio 5 — Bandcamp Full (`3,5 s`):** `streamable === true` + fallback HTML `/search?item_type=t`.
   - **Estágio 6 — Audius Full (+ Internet Archive CC em domínio público) (`3 s`):** exigindo `is_streamable && !is_stream_gated`.
   - **Estágio 7 — Piped / Invidious HTTP Failover (`4 s`):** apenas quando InnerTube local sofre `403`/`429`/`compartilhada` (`GET {host}/streams/{videoId}` ou `/api/v1/videos/{videoId}` com circuit-breaker + suporte a instância própria do usuário; zero código AGPL copiado).

---

## Parte 4 — Expansão do Acervo Global, Self-Hosted FLAC & Auditoria Completa de Licenças

| Fonte / Ferramenta | Origem / Repositório | Licença Verificada | Veredito (`--target proprietary`) | Qualidade / Escopo | Prioridade |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **`YouTube.js` + `BgUtils` + `googlevideo`** | `LuanRT/YouTube.js`, `LuanRT/BgUtils`, `LuanRT/googlevideo` | **MIT** | **PERMITIDO (código/dep)** | Opus 128–160k / AAC 128k; resolve SABR/UMP e BotGuard `poToken` | **P0** |
| **OpenSubsonic Client** (Navidrome / Gonic / Funkwhale / Jellyfin+Subfin) | `opensubsonic/open-subsonic-api` (spec); `williamkray/subfin-plugin` (`MIT`) | Spec **Apache-2.0** (consumo HTTP de servidores GPL/AGPL é limpo) | **PERMITIDO** (nunca copiar código servidor GPL/AGPL) | **FLAC / ALAC / WAV bit-perfect (`format=raw`)** da biblioteca pessoal/NAS | **P0** |
| **ListenBrainz API + MusicBrainz** | `api.listenbrainz.org/1/`, `labs.api.listenbrainz.org` | **CC0 (Dados/API)** | **PERMITIDO (inclusive comercial)** | Artistas similares, `lb-radio`, `explore/lb-radio`, `Weekly Jams/Exploration` (substitui Spotify Recommendations) | **P0** |
| **`spotDL` (padrões de matching)** | `spotDL/spotify-downloader` | **MIT** | **PERMITIDO** | Referência ISRC-first, `pontuarDuracao`, cascata `audio_providers` | **P0** |
| **Hearthis.at API v2** | `https://api-v2.hearthis.at` | API Pública Oficial | **PERMITIDO** | MP3 320k + lossless; eletrônica, DJ sets, underground; `stream_url` direto sem API key | **P1** |
| **Jamendo API v3.0** | `https://api.jamendo.com/v3.0` (`devportal.jamendo.com`) | API Oficial (CC) | **PERMITIDO** (registrar `client_id` oficial para eliminar `code: 11`; >500k/comercial falar c/ Jamendo) | MP3 96–320k / Ogg / FLAC; >600k faixas indie CC | **P1** |
| **Internet Archive `etree`** | `archive.org/advancedsearch.php?q=collection:etree` | API Aberta (Taper Policy **Não-Comercial**) | **PERMITIDO apenas sem anúncios/paywall** | **FLAC 16/24-bit** de shows ao vivo autorizados | **P1** (grátis) |
| **Piped / Invidious (HTTP Failover)** | `TeamPiped/Piped`, `iv-org/invidious` | **AGPL-3.0 [VETO código]** | **Apenas cliente HTTP REST** (BYO / instâncias públicas com circuit-breaker) | Failover anti-403/429 para `videoId` | **P1** (fallback) |
| **Deezer Public API** | `https://api.deezer.com` | API Proprietária (**ToS Não-Comercial**) | Atenção: uso comercial exige aprovação escrita | Charts, rádios, relacionados, `/track/{id}` & `/track/isrc:{ISRC}` | **P1** (pessoal) / **P2** (comercial) |
| **`librespot-org/librespot`** | `github.com/librespot-org/librespot` | **MIT** | **PERMITIDO (código)** | Spotify Connect 320k Vorbis (sem FLAC; sujeito a `error audio key 0 1`) | **P2** (opt-in PC) |
| **Last.fm API** | `ws.audioscrobbler.com/2.0/` | API Proprietária (ToS Não-Comercial) | Opt-in scrobbling / contrato comercial | Tags, similaridade e scrobbling | **P2** |
| **Sistema de Plugins Clean-Room (padrão `linux.do`)** | Inspiração arquitetural em `MusicFree` (**AGPL VETO**) / `TuneFree` (**MIT**) | **Implementação própria clean-room** | **VETO copiar MusicFree**; SDK próprio permitido | Desacopla nichos regionais (**Bilibili DASH 192k WBI**, **JioSaavn 320k**, **NetEase**) do core | **P2** |
| **Clientes GPL/AGPL (`Metrolist`, `OuterTune`, `SimpMusic`, `Harmony-Music`, `Spotube`, `LX Music`, `AnyListen`, `Nuclear`, `Muffon`, `go-librespot`, `NewPipeExtractor`, `bgutil-ytdlp-pot-provider`)** | GitHub / GitLab | **GPL-3.0 / AGPL-3.0 / Non-Commercial** | **VETO ABSOLUTO para cópia de código** | Apenas referência pública de arquitetura/UX/issues | **VETO (código)** |
| **GD Studio, `hifi-api`/`monochrome` backend, `lucida.to`, `dab.yeet.su`, `squid.wtf`, Kugou/Kuwo** | Proxies não-oficiais | **NOASSERTION / ToS-Violating** | **AVOID / VETO** | Risco severo de DMCA, banimentos Tidal/Qobuz, rate limits e queda de domínios | **AVOID** |

---

## Parte 5 — Decisões e Próximas Ondas Sugeridas (Para Conversar com yonsko)

Antes de implementar código na busca ou no acervo, vale alinhar a prioridade entre 4 frentes independentes:

1. **Onda A — Filtro de Plataforma na Busca + Destravamento Spotify PKCE (PC + Android):**
   - Barra `#platform-nav` (Single-Select padrão + Multi-Select `Ctrl+Clique` / `+ Combinar`) + atalhos `@sc/@yt/@sp/@dz/@bc/@local` + selos claros (`Áudio Direto` vs `Catálogo · Faixa Integral` vs `Local`).
   - `?sources=` no backend com timeouts individuais por provedor, desligamento de dedup cross-provider em plataforma única, pasta local do PC + offline como plataforma `Local` (`0 ms`), destravamento do Spotify PKCE (`server.mjs` + fix `mapSpotifyTrack` + blindagem Fev/2026) e paridade no Android (`deezer`, `itunes`, `audius`, `internet-archive`, `radio-browser`, `spotify` PKCE).
2. **Onda B — Blindagem da Cascata de Áudio (`/api/music-resolve`) & ISRC Exact Matching:**
   - Corrigir os 6 bugs P0 (`isrc-verified` sobrescrito, MusicBrainz `[object Object]`, remover `youtubeEmbeddable`, duração em `recording-candidates`, `visitorData` nos fallbacks YT, portão estrito anti-Go+ SoundCloud + `track_authorization` + single-flight `client_id`), enriquecimento on-demand Deezer `/track/{id}` e cascata real de 7 estágios (`Local → YT ISRC → YT Identity → SoundCloud Full → Bandcamp → Audius → Piped/Invidious`).
3. **Onda C — Expansão do Acervo Legítimo (FLAC + Descoberta Aberta + Novas Fontes):**
   - Cliente **OpenSubsonic** (Navidrome/Gonic/Funkwhale/Jellyfin+Subfin em FLAC bit-perfect), **ListenBrainz (CC0)** para rádio/similares/descoberta semanal, **Hearthis.at API v2** (eletrônica/DJ), **Jamendo v3** (com `client_id` oficial) e **Internet Archive `etree`** (FLAC ao vivo).
4. **Onda D — Opcionais Avançados (Decisão de Produto):**
   - **Spotify Premium:** Controle Remoto Spotify Connect (zero risco, suporta Lossless via app oficial/Soloist) vs experimento opt-in `librespot` (MIT, 320k Vorbis, sujeito a `error audio key 0 1`).
   - **Padrão `linux.do` / Nichos Asiáticos:** arquitetura clean-room de plugins opcionais carregados pelo usuário (para Bilibili anime/VGM, JioSaavn, etc.) mantendo o core 100% limpo.
