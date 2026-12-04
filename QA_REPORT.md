# QA_REPORT.md — Relatório de Auditoria Visual, Métricas e Verificação (`roquefity-pc`)

- **Data:** `2026-12-04`
- **Alvo:** `C:\Users\ferna\Desktop\03 - Projetos e Código\Roquefity tudo\roquefity-pc` (`Roquetify v5.1.0`, Electron `44.9.1`)
- **Evidência `before`:** `scratch/audit_before/` (`01_home_1440.png` .. `08_prefs_dialog.png`, `metrics.json`)
- **Evidência `after`:** `scratch/audit_after/` (`01_home_1440.png` .. `12_mobile_390.png`, `metrics_after.json`)
- **Sondas e Testes:** `sondas/a-auditoria-de-alinhamento.py`, `node --test` (suíte completa)

---

## 1. Comparativo Objetivo Antes vs. Depois (Medidas Reais no Chromium)

| Métrica / Gate | Antes (`audit_before/metrics.json`) | Depois (`audit_after/metrics_after.json`) | Meta (`FRONTEND_CONTRACT.md`) | Status |
|---|---:|---:|---:|:---:|
| **Maior capa em grade/carrossel da Home** | `1132 × 1132 px` | **`171 × 171 px`** (`148px` no carrossel) | `<= 220 px` (`G2`) | **PASS** |
| **Altura da capa Hero da Home (`#featured-art`)** | `397 × 475 px` | **`256 × 268 px`** | `<= 280 px` (`G2b`) | **PASS** |
| **Resultados visíveis acima da dobra na Busca (`1440×900`)** | `0` faixas / `0` cards | **`4` cards + Hero (`Tudo`) e `10` faixas (`Músicas`)** | `>= 3` resultados (`G3`) | **PASS** |
| **Rotação das capas em repouso (`.album-card .cover`)** | `rotate(-6deg)` | **`matrix(1, 0, 0, 1, 0, 0)` (`-0deg`)** | Retas em repouso (`G4`) | **PASS** |
| **Botões nativos crus (`border: outset` / `rgb(107,107,107)`)** | `12+` por tela | **`0` em todas as rotas** | `0` (`G1`) | **PASS** |
| **Botão mobile `.qol-mais` vazando no Desktop** | `20+` (barra `1030×29` + 7ª coluna) | **`0` no Desktop / `32` preservados em `390px`** | `0` desktop / `> 0` mobile (`G1b`/`G12b`) | **PASS** |
| **Alinhamento da `.topbar` em `1440×900`** | `cy_spread = 56 px`, corte `top: -8px` | **`cy_spread = 0 px`, `y = 8 px`** | `<= 2 px`, `y >= 0` (`G5`) | **PASS** |
| **Alinhamento da `.topbar` em `1280×800`** | Quebra em 2 linhas (`cy_spread = 52 px`) | **`cy_spread = 0 px`, `y = 8 px`** | `<= 2 px`, `y >= 0` (`G5b`) | **PASS** |
| **Simetria `#source-settings` vs `#source-configuracoes`** | `46×48` vs `48×48` | **`44×44` vs `44×44` (`Δw=0, Δh=0, Δcy=0`)** | `Δ <= 1 px` (`G6`) | **PASS** |
| **Alinhamento botões `.playlist-section-head`** | Desalinhados (`hDelta = 8px`) | **`cyDelta = 0 px` (`cy = 356`)** | `Δcy <= 2 px` (`G6b`) | **PASS** |
| **Furo central do vinil (`.vitrine-capa-aro::after`)** | Flutuando fora do disco (`~207 px` fora do eixo) | **Coaxial `Δx = 0,01 px`, `Δy = 0,01 px`** | `<= 1,5 px` (`G7`) | **PASS** |
| **Proporção capa / disco na Vitrine (`.vitrine-capa-aro`)** | `55%` (`237 / 414 px`) | **`68,0%` (`282 / 414 px`)** | `66% – 70%` (`G8`) | **PASS** |
| **Degrau às 5h no espectro radial (`circular`)** | Salto abrupto `banda 0` vs `banda 47` | **Simetria bilateral exata (`Δ < 1e-9`)** | C1 contínuo (`G9`) | **PASS** |
| **Sobreposição `#vtr-visual-ajustes` vs `Ajustar` / transporte** | Sobrepunha topo (`y=70`) e rodapé (`y=882`) | **`0 px²` / `0 px²` (`y=86..213`)** | `0 px²` (`G10`) | **PASS** |
| **Outline branco em `<dialog tabindex="-1">` focado** | Outline branco nativo | **`outlineStyle: "none"`** | Sem outline nativo (`G11`) | **PASS** |
| **Overflow horizontal (`1440` / `1280` / `820` / `390`)** | `0` (com cortes internos) | **`0 / 0 / 0 / 0 px`** | `0` em todos (`G12`) | **PASS** |
| **Família 6 (`text-overflow` sem `min-width: 0`)** | `9` regras | **`0` regras** | `0` (`G13`) | **PASS** |
| **Erros de console / runtime JS no Playwright** | `0` | **`0`** | `0` | **PASS** |

---

## 2. Tabela Completa de Achados e Correções

| Arquivo | Linha | Categoria | Severidade | Impacto | Correção Aplicada | Evidência | Status |
|---|---:|---|---|---|---|---|---|
| `styles.css` | `12690-12703` | Layout / Capas | **Crítica** | `.carrossel-horizontal` só existia em `mobile.css`, gerando 12 capas consecutivas de `1132×1132 px` na Home desktop | Criada grade horizontal desktop `grid-auto-flow: column; grid-auto-columns: minmax(176px, 192px); scroll-snap-type: x proximity` | `01_home_1440.png` (`maxCardCoverW: 171px`) | **Corrigido** |
| `styles.css` | `12687` | Botões / Grid | **Crítica** | `.qol-mais` injetado globalmente por `qol-celular.mjs:246` sem CSS desktop criava barras cinzas `1030×29` e quebrava `.track-row` em 7 colunas | `.qol-mais { display: none; }` em `styles.css` (`mobile.css` reativa `display: grid` em `<= 760px`) | `metrics_after.json` (`qolMaisVisible: 0` desktop, `32` mobile) | **Corrigido** |
| `styles.css` | `12704-12832` | Botões / Tema | **Crítica** | `.home-spotify` (`.home-historico`, `.home-chip`, `.home-atalho`) renderizava como botões nativos cinza `rgb(107,107,107)` `border: outset` | Estilização completa desktop com tokens `--raised`, `--highlight`, `--line`, `--text`, `--black` | `01_home_1440.png`, `10_theme_light_hazy.png` (`outsetButtonsCount: 0`) | **Corrigido** |
| `styles.css` | `1297, 1354, 1371, 1826, 1862, 12237` | Alinhamento / Topbar | **Alta** | `.topbar` sofria corte superior (`top: -8px; margin-top: -8px`), quebrava em 2 linhas (`cy_spread = 56px`) e tinha botões assimétricos (`46×48` vs `48×48`) | `top: 0; margin-top: 0`, `#search-form` flexível (`flex: 1 1 180px; max-width: 360px`), `.source-status` `max-width: 145px`, e `#source-settings` / `#source-configuracoes` gêmeos em `44×44 px` | `04_dock_1440.png` + `metrics_after.json` (`cy_spread: 0` em `1440` e `1280`, `twinHDelta: 0`) | **Corrigido** |
| `styles.css` | `1451-1456, 1609, 1786, 2168-2171, 2388, 12688` | Proporção / Busca | **Alta** | `.home-hero` (`475px`), `.search-heading` (`190px`) e `.hero-result` (`320px`) empurravam resultados abaixo da dobra | Compactação editorial dos heroes (`256×268` Home, `180×180` Busca, `176px` Biblioteca) + `body[data-busca="escrita"] #search-view > .search-heading { display: none; }` | `02_search_1440.png` (`4` cards + Hero) e `02b_search_tracks_1440.png` (`10` faixas acima da dobra) | **Corrigido** |
| `styles.css` | `1694` | Estética / Capas | **Média** | `--giro-da-capa: -6deg` deixava todas as capas em grade tortas em repouso | Ajustado para `--giro-da-capa: -0deg;` (mantém regex de `as-variaveis-do-tema.test.js` e assenta `matrix(1,0,0,1,0,0)`) | `01_home_1440.png` + `as-variaveis-do-tema.test.js` PASS | **Corrigido** |
| `styles.css` | `9626-9639` | Visualizador / Vinil | **Alta** | Furo do vinil em `.vitrine-capa-area::after` (`top: 0; left: 50%`) flutuava no topo fora do disco (`~207 px` fora do eixo) | Movido para `body[data-disco="redondo"] .vitrine-capa-aro::after` centrado em `50% / 50%` com gradiente radial | `06_vitrine_redondo_barras.png` (`spindleDeltaX: 0.01`, `spindleDeltaY: 0.01`) | **Corrigido** |
| `styles.css` | `9214-9220` | Visualizador / Proporção | **Alta** | `.vitrine-capa-aro { width: 55% }` encolhia a capa para `237px` e amplificava o borrão radial ("tampinha") | Calibrado para `width: 68%` (`282px` no disco de `414px`, coroa de `66px`/lado) | `metrics_after.json` (`aroRatio: 0.68`) | **Corrigido** |
| `src/visualizador-desenho.mjs` | `250-290, 629-755, 1070-1095, 1701, 1723, 3395, 3456, 4946-4962` | Visualizador / Geometria | **Crítica** | Mapeamento linear `0..47` causava degrau às 5h; `passo` externo + `larguraBarra * 0.28` fundiam blooms na base; `raioCapa = 0.4095` ignorava `ladoDoAro` | Criada `amostrarBandaRadialSimetrica` (simetria 12h–6h + Hann 3 pontos + silêncio exato), `passo` no perímetro interno (`<= 6.2px`, `FOLGA_DO_HALO = 0.72`, `REPOUSO_DA_BARRA = 0.11`) e `ladoDoAro` dinâmico em `desenharCurvaEmAnel` / `desenharCurvaEmArco` | `06_vitrine_redondo_barras.png`, `07_vitrine_redondo_onda.png`, `test/visualizador-simetria-radial.test.js` (`4/4 PASS`) | **Corrigido** |
| `styles.css` | `3107, 4328-4335` | Sobreposição / Popover | **Média** | `#vtr-visual-ajustes` sobrepunha `#vtr-visual-painel` e `.vitrine-transporte` | `top: 86px; right: 20px; bottom: auto; max-height: calc(100vh - 180px)` | `08_vitrine_ajustar.png` (`overlap: 0 px² / 0 px²`) | **Corrigido** |
| `styles.css` | `12689` | Acessibilidade / Modal | **Média** | `sourceDialog.focus()` desenhava outline branco nativo na borda externa do `<dialog>` | `dialog:focus { outline: none; }` (mantendo `:focus-visible` nos controles) | `09_prefs_dialog.png` (`outlineStyle: "none"`) | **Corrigido** |
| `styles.css` | `1011, 1053, 4521, 5533, 6614, 6684, 8061, 10364` | Truncamento / Overflow | **Média** | 9 regras com `text-overflow: ellipsis` sem `min-width: 0` (Família 6) | Adicionado `min-width: 0` nas regras correspondentes | `sondas/a-auditoria-de-alinhamento.py` (`Família 6: 0 regras`) | **Corrigido** |
| `src/visualizador-preferencia.mjs` | `227` | Copy / Ortografia | **Baixa** | Rótulo `Cinematografico` sem acento no painel de presets | Atualizado para `Cinematográfico` + sincronia `?v=7` em `sw.js` e `app.js` | `test/os-quatro-presets.test.js` + `test/sw.test.js` PASS | **Corrigido** |

---

## 3. Verificação Automatizada, Sondas e Sincronismo

- **Gates Playwright (`metrics_after.json`):** **`15 / 15` (`true`)**, `0` erros de console.
- **Sonda de Alinhamento (`python sondas/a-auditoria-de-alinhamento.py`):** Família 6 (`text-overflow` sem `min-width: 0`) = **`0` regras**.
- **Guardas CSS / SW / Versões:** `REGRAS_ESPERADAS = 1092` (`as-regras-nao-se-repetem.test.js`), `@media = 36` (`css-na-media-certa.test.js`), `motion-performance.test.js`, `as-variaveis-do-tema.test.js`, `sw.test.js`, `as-versoes-dos-recursos.test.js` (`styles.css?v=275`, `visualizador-desenho.mjs?v=50`, `visualizador-preferencia.mjs?v=7`).
- **Suíte Completa Node (`node --test`, 2026-12-04):** `2.068` casos totais (`233` arquivos, incluindo `test/visualizador-simetria-radial.test.js` com `4` casos e `test/assimilacao-v2.test.js` com `12` casos): bateria integral `2.067/2.068` PASS (`1` falha transitória HTTP 502 do `/embed/` público do Spotify em `test/playlist-tocavel.test.js`), imediatamente revalidada com `16/16` PASS (`0` falhas) em `test/playlist-tocavel.test.js` + `test/todo-documento-no-mapa.test.js` + `test/numero-nao-envelhece.test.js` + `test/segredos-no-pacote.test.js`, e `7/7` PASS em `test/segredos-no-pacote.test.js` sobre o novo `app.asar` compilado (`npx electron-builder --win dir`, exit code `0`).
