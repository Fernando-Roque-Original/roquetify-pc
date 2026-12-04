# FRONTEND_REVIEW.md — Revisão de Design, Anti-Slop e Qualidade Visual (`roquefity-pc`)

- **Data:** `2026-12-04`
- **Produto / Superfície:** Roquetify PC (`v5.1.0`, Electron `44.9.1`, Vanilla HTML/CSS/ESM + Canvas 2D)
- **Direção Visual Aplicada:** **Obsidian Acoustic Console** (`DIRECTION.md`, `DESIGN.md`)
- **Autoridade de Direção:** `ui-ux-pro-max` (principal) + `frontend-design` (entrada)
- **Camada de Crítica / Revisão:** `educlopez/ui-craft@70b19c6` (MIT — Finish Bar & Evidence Gate), `Leonxlnx/taste-skill@952435f` (MIT — Gate & Perf), `microsoft/skills@47eb388` (MIT — `frontend-design-review` 3 pilares), `vercel-labs/web-interface-guidelines@434b7f9` (MIT — Acessibilidade, Foco e Dark Mode Windows)

---

## 1. Veredito Executivo e Scorecard

| Dimensão / Pilar | Fonte de Critério | Antes (`audit_before`) | Depois (`audit_after`) | Veredito |
|---|---|---:|---:|:---:|
| **Frictionless Insight to Action** (primeira dobra, busca, atalho imediato) | `microsoft/skills` (`frontend-design-review`) | 4,0 / 10 | **9,4 / 10** | **PASS** |
| **Quality is Craft** (alinhamento geométrico, tokens, zero botões crus, 12 temas) | `ui-craft` + `web-interface-guidelines` | 3,5 / 10 | **9,5 / 10** | **PASS** |
| **Visual Identity & Anti-Slop** (console acústico tátil, zero SaaS genérico) | `ui-ux-pro-max` + `DIRECTION.md` | 5,0 / 10 | **9,2 / 10** | **PASS** |
| **Audio Stage & Visualizer Craft** (disco vinil 68%, furo coaxial, coroa radial simétrica) | `FRONTEND_CONTRACT.md` (G7–G10) | 3,0 / 10 | **9,5 / 10** | **PASS** |
| **Performance & Motion Hygiene** (`transform`/`opacity`, 0 `backdrop-filter`, 0 `will-change`, `prefers-reduced-motion`) | `taste-skill` + `motion-performance.test.js` | 8,5 / 10 | **9,8 / 10** | **PASS** |
| **Responsive & Multi-Viewport Integrity** (`1440`, `1280`, `820`, `390`, `docOverflow = 0`) | `ecc-e2e-testing` + `FRONTEND_CONTRACT.md` | 5,5 / 10 | **9,6 / 10** | **PASS** |
| **Média Geral** | **Score Consolidado** | **4,9 / 10** | **9,5 / 10** | **APROVADO** |

---

## 2. Revisão pelos 10 Passes do Finish Bar (`ui-craft@70b19c6`)

1. **Hierarquia de Valor (`Value -> Ease of Use -> Delight`):** Na Home (`01_home_1440.png`), o usuário vê em 1 quadro o cabeçalho de contexto (`Boa noite` + chips `Tudo`/`Músicas` + 8 atalhos rápidos 4×2), o destaque editorial compacto (`256×268 px`) e a primeira fileira horizontal de `Feito para você` (`148–171 px`) — antes, a primeira dobra era consumida por botões cinzas nativos e capas empilhadas de `1132×1132 px`.
2. **Controle de Proporção de Capas:** Todas as capas em carrossel e grade agora respeitam `148–192 px` com `transform: matrix(1, 0, 0, 1, 0, 0)` em repouso (`--giro-da-capa: -0deg`), eliminando o aspecto "torto/gigante" sem quebrar o contrato de moldura de 4 cantos (`test/as-variaveis-do-tema.test.js`).
3. **Topbar de Linha Única & Simetria de Ações:** A `.topbar` passou de `cy_spread = 56 px` (quebra em 2 linhas + corte superior `-8px`) para **`cy_spread = 0 px`** tanto em `1440×900` quanto em `1280×800`, com `#source-settings` e `#source-configuracoes` idênticos em `44×44 px` (`twinWDelta = 0`, `twinHDelta = 0`, `twinCyDelta = 0`).
4. **Higiene de Controles Nativos:** Eliminados 100% dos controles `border-style: outset` e `rgb(107, 107, 107)` (`outsetButtonsCount: 0` em todas as rotas). O botão mobile `.qol-mais` foi ocultado no desktop (`styles.css` — preservando os 32 alvos no mobile `<= 760px` em `12_mobile_390.png`).
5. **Busca Acima da Dobra:** Em `#/search`, recolher `.search-heading` quando `body[data-busca="escrita"]` e compactar `.hero-result` (`180×180 px`) trouxe `4` cards de artistas + `hero-result` acima da dobra em `Tudo` (`02_search_1440.png`) e **`10` linhas `.track-row` completas acima da dobra** na aba `Músicas` (`02b_search_tracks_1440.png`).
6. **Palco da Vitrine & Visualizador Radial:**
   - O furo central do vinil saiu de `.vitrine-capa-area::after` (`top: 0` flutuando `207 px` fora do eixo) para `.vitrine-capa-aro::after` (`top: 50%; left: 50%; margin: -9px 0 0 -9px`), medido com desvio coaxial de **`0,01 px`**.
   - A proporção capa/disco subiu de `55%` para **`68%`** (`282 px` num disco de `414 px`), e a geometria das 48 barras radiais em `src/visualizador-desenho.mjs` passou a ancorar o passo no perímetro interno do aro (`larguraBarra <= 6.2 px`, `FOLGA_DO_HALO = 0.72`, `REPOUSO_DA_BARRA = 0.11`) com **simetria bilateral exata (`amostrarBandaRadialSimetrica`)**, eliminando de vez o degrau às 5h e o efeito "tampinha de garrafa" (`06_vitrine_redondo_barras.png`, `07_vitrine_redondo_onda.png`).
   - `#vtr-visual-ajustes` reposicionado em `top: 86px; max-height: calc(100vh - 180px)` com **`0 px²` de sobreposição** sobre `Ajustar` e `.vitrine-transporte` (`08_vitrine_ajustar.png`).
7. **Diálogos & Foco de Teclado (`web-interface-guidelines`):** Removido o retângulo branco nativo em `<dialog tabindex="-1">` via `dialog:focus { outline: none; }` (`09_prefs_dialog.png`), mantendo intacto `:focus-visible` em todos os controles interativos.
8. **Compatibilidade Multi-Tema (12 Temas):** Validado no tema escuro padrão (`Escuro`) e no tema claro (`Hazy`, `10_theme_light_hazy.png`) com contraste AA preservado em cabeçalhos, chips, atalhos, topbar e dock.
9. **Truncamento & Overflow (`taste-skill`):** Família 6 da sonda `a-auditoria-de-alinhamento.py` (`text-overflow: ellipsis` sem `min-width: 0`) zerada (**`9 -> 0`**); `docOverflow = 0` e `wsOverflow = 0` em `1440`, `1280`, `820` e `390 px`.
10. **Estados e Segurança de Contratos:** Todos os `8` estados (`Idle`, `Loading`/skeletons, `Empty`, `Error`, `Success`, `Partial`, `Offline` via SW, `Playing`/`Paused`) preservados; `0` erros de console/página no Playwright; `REGRAS_ESPERADAS = 1092` exato e `36` `@media` dentro do limite.

---

## 3. Observações Não-Bloqueantes (Follow-ups Futuros)

1. **Fontes locais (`Space Grotesk` / `Plus Jakarta Sans`):** A CSP em `index.html:33` restringe `font-src 'self' data:`; caso o operador queira servir `Space Grotesk` e `Plus Jakarta Sans` em máquinas sem essas fontes instaladas, empacotar os arquivos `.woff2` localmente em `fonts/` e adicioná-los ao `sw.js` `SHELL` e `package.json:build.files`.
2. **Exposição na UI dos 15 presets de estúdio (`src/equalizador-dsp.mjs`) e `track-fingerprint.mjs`:** Os três módulos puros da Onda 2 (`espectro-perceptual.mjs`, `equalizador-dsp.mjs`, `track-fingerprint.mjs`) já estão integrados em `src/` e 100% cobertos por `test/assimilacao-v2.test.js`; conectar seletores extras de UI para `nightcore`/`8d`/presets de estúdio fica como evolução opcional sem alterar o contrato atual do painel de equalizador.
3. **Glifos Unicode na Família 4 (`a-auditoria-de-alinhamento.py`):** 12 ocorrências residuais (setas de atalho `←/→/↑/↓` em `<kbd>`, `♪` em fallback de letra vazia e `☁` em `mobile` `.busca-expandida::before`) permanecem documentadas como candidatas de baixa prioridade.
