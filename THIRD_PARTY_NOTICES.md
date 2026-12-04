# Third-Party Notices — Roquefity PC

Este documento registra os softwares, ativos, binários externos e referências de terceiros utilizados ou estudados pelo **Roquefity PC** (Electron + Node ESM), verificados nos arquivos do repositório em **2026-12-04**.

> **Nota prática de conformidade:** esta relação é uma triagem técnica de licenças, não parecer jurídico. Para distribuição comercial ou pública ampla — especialmente quanto à redistribuição de `bin/ffmpeg.exe` (build GPL-3.0) — validar os requisitos exatos com advogado.

---

## 1. Componentes distribuídos / empacotados

### Electron `44.9.1`
- **Fonte:** `https://github.com/electron/electron` (declarado em `package.json`)
- **Licença:** `MIT` (inclui Chromium, Node.js e V8 com avisos próprios empacotados em `LICENSES.chromium.html` e `LICENSE` na build distribuída)
- **Uso:** runtime desktop do aplicativo PC (`devDependencies` empacotado via `electron-builder ^26.15.3`, também MIT).

```text
MIT License

Copyright (c) Electron contributors
Copyright (c) 2013-2020 GitHub Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

### Phosphor Icons
- **Fonte:** `https://github.com/phosphor-icons/core` (`https://phosphoricons.com`)
- **Licença:** `MIT`
- **Uso:** 31 ícones SVG (`regular` e `fill`) em `icons/phosphor/` (cópia local com aviso original em `icons/LICENSE.md`).

```text
MIT License

Copyright (c) Phosphor Icons

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

### FFmpeg `8.0-essentials_build-www.gyan.dev`
- **Fonte:** `https://ffmpeg.org/` · Build empacotada: `https://www.gyan.dev/ffmpeg/builds/` (`bin/ffmpeg.exe`, `98.730.496 bytes`, verificado via `ffmpeg.exe -version` em 2026-12-04).
- **Licença da build empacotada:** `GPL-3.0` (`configuration: --enable-gpl --enable-version3 --enable-static ... --enable-libmp3lame`).
- **Uso:** binário externo desempacotado fora do ASAR (`package.json`, `asarUnpack: ["bin/**/*"]`) e invocado exclusivamente em processo separado via CLI (`node:child_process` `spawn` em `electron/converter-audio.mjs`) para remux M4A (`-c copy`) ou transcodificação AAC -> MP3 (`-c:a libmp3lame -b:a 192k`).
- **Atenção de distribuição (GPL/LGPL):** a invocação via processo separado não torna o aplicativo Electron obra derivada, porém **redistribuir** o binário `ffmpeg.exe` compilado com `--enable-gpl --enable-version3` exige acompanhar o texto da GPL-3.0 e disponibilizar o código-fonte correspondente da build (ou substituir o binário por uma build **LGPL-2.1**, suficiente para `-c copy` e `libmp3lame`, acompanhada do texto LGPL e fonte).

```text
FFmpeg version 8.0-essentials_build-www.gyan.dev
Copyright (c) 2000-2025 the FFmpeg developers
Licensed under the GNU General Public License version 3 (GPL-3.0) because this
binary was built with --enable-gpl --enable-version3.
Full license text: https://www.gnu.org/licenses/gpl-3.0.html
```

---

## 2. Atribuições de cortesia — Ideias e protocolos assimilados (reimplementação limpa, zero código copiado)

Os projetos permissivos abaixo foram estudados nas rodadas de assimilação de **2026-12-04**. **Nenhum arquivo, dependência de runtime ou trecho de código foi copiado literalmente** para o Roquefity PC; apenas especificações de protocolo, contratos de API, curvas DSP e checklists de interface foram reimplementados de forma idiomática. Os avisos abaixo são mantidos por cortesia e rastreabilidade.

### LuanRT/YouTube.js `18.3.0`
- **Fonte:** `https://github.com/LuanRT/YouTube.js@77703fa` (2026-11-18)
- **Licença:** `MIT` — Copyright (c) 2021 LuanRT
- **Uso:** reimplementação limpa — referência de versões/cabeçalhos de clientes InnerTube (`VISIONOS`, `IOS`, `ANDROID`, `ANDROID_VR`, `WEB_REMIX`), `?prettyPrint=false&alt=json`, estrutura JSON de `/sw.js_data` e filtragem de trilha de áudio original (`ADR-A1`).

### tranxuanthang/lrclib `0.1.0`
- **Fonte:** `https://github.com/tranxuanthang/lrclib@ffdfed4` (2026-11-11)
- **Licença:** `MIT` — Copyright (c) 2024 tranxuanthang
- **Uso:** reimplementação limpa — cliente HTTP direto contra a API pública do LRCLIB (`/api/get`, `/api/search`, tolerância `±2.0s`, cabeçalho `Lrclib-Client`, tratamento de `503 Retry-After` e schema JSON completo com `syncedLyrics`, `ADR-A2`).

### Regosen/Gapless-5 `1.6.2`
- **Fonte:** `https://github.com/Regosen/Gapless-5@98096ed` (2026-05-14)
- **Licença:** `MIT` — Copyright (c) 2014 Regaip Sen
- **Uso:** reimplementação limpa — referência para curva equal-power `sqrt(x)`, clamp `endpos/2`, tick 27 ms, janela de pré-carga limitada a 1 slot em `audioB` e handoff antecipado de fim de faixa sem FFmpeg (`ADR-A3`).

### spotDL/spotify-downloader `4.6.0`
- **Fonte:** `https://github.com/spotDL/spotify-downloader@58ced9a` (2026-10-26)
- **Licença:** `MIT` — Copyright (c) 2021 spotDL Developers
- **Uso:** reimplementação limpa — referência para busca prioritária por ISRC (corroborada por identidade), pontuação contínua de duração `exp(-0.1 * |Δt|)` e palavras de edição condicionadas ao pedido (`8d`/`bassboost`, `ADR-A4`).

---

## 3. Onda 2 — Atribuições de cortesia e referências permissivas auditadas (2026-12-04)

Os repositórios permissivos abaixo passaram por varredura formal de licença em **2026-12-04** (`RESEARCH_LEDGER.md`). **Nenhum código-fonte ou dependência de runtime foi copiado literalmente**; apenas algoritmos, curvas calibradas de EQ, heurísticas e checklists de design foram especificados para reimplementação limpa (`ADR-A5` a `ADR-A8`).  
*(Nota de conformidade: `hvianna/audioMotion-analyzer@bd226d1` foi confirmado como `AGPL-3.0-or-later` e formalmente **vetado** sem leitura de código-fonte; não integra este projeto.)*

### crmne/spotifast `0.17.3`
- **Fonte:** `https://github.com/crmne/spotifast@1b4b5dd` (2026-12-01)
- **Licença:** `MIT` — `Copyright (c) 2026 Carmine Paolino` (ícones em `assets/icons/LICENSE.txt` sob `ISC`, não utilizados)
- **Uso:** reimplementação limpa — passo fixo 60 Hz e gravidade de peak-hold (`src/espectro-perceptual.mjs`), largura de banda em oitavas e preset `Night Listening` (`src/equalizador-dsp.mjs`), limiter soft-knee, normalização canônica de título/artista/duração e busca com debounce 280 ms + anti-race serial (`src/track-fingerprint.mjs`) (`ADR-A5`, `ADR-A6`, `ADR-A7`).

### ChocoMeow/Vocard `2.7.3`
- **Fonte:** `https://github.com/ChocoMeow/Vocard@9447b0a` (2026-05-09)
- **Licença:** `MIT` — `Copyright (c) 2023 Choco` / `Copyright (c) 2023 - present Vocard Development`
- **Uso:** reimplementação limpa — validação por escopo de filtros DSP e descritores de presets (`src/equalizador-dsp.mjs`) (`ADR-A6`).

### Geoxor/Amethyst
- **Fonte:** `https://github.com/Geoxor/Amethyst@73bb10f` (2026-09-06)
- **Licença:** `MIT` — `Copyright (c) 2025 Geoxor`
- **Uso:** reimplementação limpa — interpolação parabólica logarítmica de 3 pontos (`src/espectro-perceptual.mjs`) e pausa automática de renderização de visuais quando a janela perde foco (`src/visualizador-runtime.mjs`) (`ADR-A5`).

### Sandakan/Nora
- **Fonte:** `https://github.com/Sandakan/Nora@e8ef8ae` (2026-12-04)
- **Licença:** `MIT` — `Copyright (c) 2023 Sandakan Nipunajith`
- **Uso:** reimplementação limpa — curvas calibradas para equalizador gráfico de 10 bandas ISO (`32..16000 Hz`, `src/equalizador-dsp.mjs`) (`ADR-A6`).

### pear-devs/pear-desktop
- **Fonte:** `https://github.com/pear-devs/pear-desktop@e41fbd3` (2026-12-01)
- **Licença:** `MIT` — `Copyright (c) th-ch <th-ch@users.noreply.github.com>`
- **Uso:** referência comparativa avaliada e descartada (confirmou superioridade da cascata em série do equalizador próprio do Roquefity frente à topologia paralela).

### chayotic/Open-Source-Music-Streaming-Apps
- **Fonte:** `https://github.com/chayotic/Open-Source-Music-Streaming-Apps@8924528` (2026-11-28)
- **Licença:** `CC0-1.0` (Creative Commons Zero v1.0 Universal — domínio público)
- **Uso:** catálogo curado usado exclusivamente para descoberta de aplicativos desktop open source e triagem de licenças.

### vercel-labs/web-interface-guidelines
- **Fonte:** `https://github.com/vercel-labs/web-interface-guidelines@434b7f9` (2026-10-05)
- **Licença:** `MIT` — `Copyright (c) 2025 Vercel Labs`
- **Uso:** diretrizes de acessibilidade, foco visível, performance de lista e dark mode no Windows/Chromium incorporadas em `RESEARCH_LEDGER.md` (`ADR-A8`).

### educlopez/ui-craft
- **Fonte:** `https://github.com/educlopez/ui-craft@70b19c6` (2026-12-01)
- **Licença:** `MIT` — `Copyright (c) 2026 Eduardo Calvo`
- **Uso:** metodologia de revisão (Finish Bar, Evidence Gate, tokens dark mode e orçamento de motion por frequência) incorporada em `RESEARCH_LEDGER.md` (`ADR-A8`).

### Leonxlnx/taste-skill
- **Fonte:** `https://github.com/Leonxlnx/taste-skill@952435f` (2026-11-27)
- **Licença:** `MIT` — `Copyright (c) 2026 Leonxlnx`
- **Uso:** orçamento de performance (`CLS < 0.1`, prevenção de canvas vazio, `@media (hover: hover) and (pointer: fine)`) incorporado em `RESEARCH_LEDGER.md` (`ADR-A8`).

### microsoft/skills (`frontend-design-review` & `frontend-ui-dark-ts`)
- **Fonte:** `https://github.com/microsoft/skills@47eb388` (2026-11-20)
- **Licença:** `MIT` — `Copyright (c) Microsoft Corporation.`
- **Uso:** estrutura de revisão em 3 pilares (*Frictionless*, *Quality Craft*, *Trustworthy*) e disciplina de tokens dark mode incorporadas em `RESEARCH_LEDGER.md` (`ADR-A8`).
