# Roquetify PC (v5.1.0)

Player desktop independente para música pública e biblioteca pessoal, construído em **Electron 44 + Node.js ESM + HTML/CSS/JS vanilla** (zero frameworks de UI em runtime), com identidade visual **Obsidian Acoustic Console**, **Vitrine / Imersão Radial** com simetria bilateral de espectro e pipeline de áudio local com equalizador paramétrico/gráfico, letras sincronizadas (LRCLIB), download offline e conversão via FFmpeg.

---

## Requisitos

- **Node.js** 20+ (ESM nativo + `node:test`)
- **Windows 10/11 x64** para o empacotamento desktop com `electron-builder`
- **FFmpeg** empacotado em `bin/ffmpeg.exe` (desempacotado via `asarUnpack` no build Electron para remux M4A e transcodificação MP3)

---

## Configuração inicial

1. Instale as dependências de desenvolvimento (`electron` e `electron-builder`):

```bash
npm install
```

2. *(Opcional)* Copie `.env.example` para `.env` caso queira configurar variáveis locais de provedores ou gateway. **Nunca versione `.env`** (protegido pelo `.gitignore` e validado por `test/segredos-no-pacote.test.js`).

---

## Comandos principais

| Comando | O que faz |
|---|---|
| `npm start` / `npm run dev` | Inicia o servidor local HTTP + UI web em `server.mjs` |
| `npm run desktop` | Abre o aplicativo desktop diretamente no Electron |
| `npm test` | Executa a suíte completa de testes unitários e de contrato (`node --test`) |
| `npx electron-builder --win dir` | Gera o build desempacotado em `dist-windows/win-unpacked/Roquetify.exe` |
| `npm run dist:win` | Gera pacotes Windows `portable` e `zip` em `dist-windows/` |

---

## Estrutura do projeto

- `index.html`, `styles.css`, `mobile.css`, `sw.js`, `manifest.webmanifest` — shell de interface, design system **Obsidian Acoustic Console** e Service Worker offline.
- `server.mjs` — servidor local Node ESM (resolução de fontes públicas, rádio automática por gênero `/api/music-related` com 5 artistas relacionados + deduplicação de reuploads, Google/YouTube OAuth PKCE `/api/youtube/auth/*` + `/api/youtube/playlists`, `/api/artwork`, `/api/artist-similar`, letras LRCLIB com fallback canônico por título e duração, sincronização de playlists e proxy seguro com proteção SSRF).
- `electron/` — processo principal (`main.mjs`), ponte isolada com `sandbox: true` (`preload.cjs`) e conversão de áudio com FFmpeg (`converter-audio.mjs`).
- `src/` — módulos ESM do player, catálogo, busca, biblioteca offline, fila inteligente por gênero e deduplicação (`src/fila-inteligente.mjs`), núcleo Studio Pedraotify (`src/pedraotify-core.mjs`), Google/YouTube OAuth PKCE + `@canal` (`src/youtube-auth.mjs`), barra ondulada sinusoidal clean-room (`src/barra-ondulada.mjs`), Estúdio Glass da Vitrine sem colisão + EQ 10 bandas + Tempo & Pitch `preservesPitch` + `.lrc` (`src/vitrine-estudio.mjs`), resolvedor resiliente de capas (`src/capa-resolver.mjs`), equalizador DSP + limiter (`src/equalizador-dsp.mjs`, `src/equalizador-audio.mjs`), espectro perceptual (`src/espectro-perceptual.mjs`), normalização/anti-race (`src/track-fingerprint.mjs`), brilho de carregamento (`src/brilho-e-onda.mjs`, `src/sombra-suave.mjs`), True Fisher-Yates Shuffle (`src/fila-shuffle.mjs`), lista de bloqueio (`src/lista-bloqueio.mjs`), playlists inteligentes (`src/playlists-inteligentes.mjs`), paleta de comandos `Ctrl+K` (`src/paleta-de-comandos.mjs`), controles de estúdio Loop A–B + Fade de Sono + Skip Silêncio (`src/estudio-controles.mjs`), aura dinâmica da capa + cenas da vitrine (`src/ambiente-da-capa.mjs`), 16 temas (`src/galeria-de-temas.mjs`) e visualizador radial (`src/visualizador-desenho.mjs`, `src/visualizador-runtime.mjs`, `src/visualizador-preferencia.mjs`).
- `presets/` e `icons/` — presets de equalização e ícones Phosphor SVG.
- `test/` — suíte de testes unitários e contratos (`node --test`).
- `sondas/` — instrumentos de medição e auditoria Playwright/Node (documentados em `sondas/README.md`).

---

## Governança de Design, QA e Licenças

- [DESIGN.md](DESIGN.md) — sistema de design, tokens, tipografia e estados de interação.
- [DIRECTION.md](DIRECTION.md) — direção visual **Obsidian Acoustic Console**.
- [FRONTEND_CONTRACT.md](FRONTEND_CONTRACT.md) — contratos técnicos de layout, alinhamento e acessibilidade.
- [PAGE_BRIEF.md](PAGE_BRIEF.md) — escopo funcional de telas e superfícies.
- [AUDIT.md](AUDIT.md) — auditoria de interface de ponta a ponta.
- [QA_REPORT.md](QA_REPORT.md) — relatório de verificação Playwright e métricas pós-correção.
- [FRONTEND_REVIEW.md](FRONTEND_REVIEW.md) — revisão final de acabamento.
- [SKILL_ROUTING.md](SKILL_ROUTING.md) — roteamento metodológico da rodada de design e QA.
- [RESEARCH_LEDGER.md](RESEARCH_LEDGER.md) — registro de referências assimiladas (Onda 2 MIT) e vetos de licença.
- [AGENTS.md](AGENTS.md) — regras operacionais do repositório.
- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) — licenças de componentes empacotados e atribuições de cortesia.
