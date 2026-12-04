---
name: roquetify-obsidian-acoustic-console
version: 1.0.0
product: Roquetify Desktop (v5.1.0)
direction: Obsidian Acoustic Console
authority: ui-ux-pro-max
tokens:
  color:
    black: "#000000"
    base: "#121212"
    raised: "#181818"
    highlight: "#242424"
    soft: "#2a2a2a"
    line: "#343434"
    text: "#ffffff"
    subtext: "#b3b3b3"
    muted: "#808080"
    brand: "#1ed760"
    brandActive: "#3be477"
    brandForeground: "#000000"
    veu: "rgb(255 255 255 / 0.06)"
    veuForte: "rgb(255 255 255 / 0.16)"
    veuSuave: "rgb(255 255 255 / 0.04)"
    iconeFraco: "rgb(255 255 255 / 0.62)"
    textoSuave: "rgb(255 255 255 / 0.66)"
  typography:
    display: '"Space Grotesk", "Segoe UI Variable", "Segoe UI", sans-serif'
    ui: '"Plus Jakarta Sans", "Segoe UI Variable", "Segoe UI", Arial, sans-serif'
    numericFeature: "tabular-nums"
  spacing:
    unit: 4px
    grid: 8px
    routePadding: "clamp(20px, 3vw, 38px)"
    shellGap: 8px
    sectionGap: 32px
  radius:
    thumb: 4px
    cover: 6px
    panel: 8px
    card: 10px
    dialog: 18px
    pill: 999px
  coverScale:
    compactRow: 40px
    trackRow: 48px
    shortcutAndDock: 56px
    carouselAndGridCard: "176px..192px (max 220px)"
    heroFeatured: "240px (max 280px)"
    vitrineDiscRim: "68%"
  buttonScale:
    chip: 34px
    secondaryCompact: "38px..40px"
    touchAndPrimary: 44px
    controlStandard: 48px
  motion:
    fast: 150ms
    panel: 180ms
    ease: "cubic-bezier(0.3, 0, 0, 1)"
    discSpinDuration: 20s
---

# DESIGN.md — Design System e Tokens (`Obsidian Acoustic Console`)

> Contrato normativo do sistema visual do **Roquetify Desktop** (`roquefity-pc`), mapeado diretamente aos tokens reais de `styles.css` e `src/theme.css`. Nenhuma alteração de interface deve introduzir cores hexadecimais avulsas, sombras ad-hoc ou dimensões fora das escalas abaixo.

---

## Overview

O **Roquetify** adota a direção **`Obsidian Acoustic Console`**: chassi escuro em camadas sólidas de alto contraste no tema padrão (`dark`), arquitetura 100% dirigida por CSS Custom Properties para suportar integralmente **12 temas** (9 escuros e 3 claros), disciplina geométrica ortogonal para listas e grades de música, e protagonismo cinético concentrado na Vitrine com disco de vinil e coroa espectral radial em Canvas 2D.

---

## Colors

### 1. Tokens Semânticos Reais (`:root` em `styles.css` e `html[data-theme]` em `src/theme.css`)

| Token CSS | Valor Base (`dark`) | Papel Semântico Obrigatório | Regra de Uso |
| :--- | :--- | :--- | :--- |
| `--black` | `#000000` | Chassi externo (`.desktop-shell`, `#player-dock`) | Fundo estrutural onde os painéis pousam. |
| `--base` | `#121212` | Superfície principal (`.sidebar`, `.workspace`, `.topbar`, fieldsets opacos) | Nunca deixar transparente sob grids com `gap` (`styles.css:268`). |
| `--raised` | `#181818` | Superfície elevada (cards, diálogos, botões de ação de topo, campos de entrada) | Sempre pareado com `color: var(--text)`. |
| `--highlight` | `#242424` | Estado `:hover` / ativo de itens interativos e toggles `[aria-pressed="true"]` | Segundo canal visual obrigatório de estado ativo. |
| `--soft` | `#2a2a2a` | Hover secundário de linhas clicáveis (`.vitrine-faixa`, menus) | Sutilmente acima de `--highlight`. |
| `--line` | `#343434` | Bordas estruturais de `1px`, divisores e contornos de campos/chips | Deve permanecer visível em temas claros e escuros. |
| `--text` | `#ffffff` | Texto primário e títulos sobre superfícies do tema | Obrigatório declarar explicitamente em **todos** os temas claros (`hazy`, `paper`, `mint`). |
| `--subtext` | `#b3b3b3` | Texto secundário legível (artistas, subtítulos, letras inativas, rodapés pequenos) | Contraste confortável (`8.47:1` sobre `--base` no `dark`). |
| `--muted` | `#808080` | Texto terciário auxiliar (metadados não críticos) | Mínimo `4.53:1` sobre `--base` (`styles.css:51`); proibido para texto < `11px` ou sobre `--highlight`. |
| `--brand` | `#1ed760` | Cor de destaque (CTA primário, progresso, marca ativa, semente HSL do visualizador) | Customizável pelo usuário; texto interno usa `var(--brand-foreground, #000000)`. |
| `--brand-active` | `#3be477` | Hover/foco do CTA primário | Derivado do destaque. |
| `--bloco-tinta` | *(por bloco)* | Tinta local de blocos com gradiente escuro fixo (`.home-hero`, `.library-heading`, `.collection-hero`) | Garante contraste em blocos escuros independentemente do tema claro da página (`test/a-tinta-do-bloco-e-obrigatoria.test.js`). |

### 2. Sistema de Véus (`--veu*` — Luz no Escuro, Sombra no Claro)

> *"Não se pinta branco por cima de branco. Pinta-se luz no escuro e sombra no claro."* (`src/theme.css:7-19`, `styles.css:170-185`)

| Token | Temas Escuros (`dark` padrão) | Temas Claros (`hazy` / `paper` / `mint`) | Uso |
| :--- | :--- | :--- | :--- |
| `--veu-suave` | `rgb(255 255 255 / .04)` | `rgb(0 0 0 / .03)` (ou tonal quente/fria equivalente) | Realce mínimo de superfície (tutoriais, seções) |
| `--veu` | `rgb(255 255 255 / .06)` (`.08` nos demais escuros) | `rgb(0 0 0 / .05)` | Hover discreto, fundo circular de botões de histórico, anel interno do vinil |
| `--veu-forte` | `rgb(255 255 255 / .16)` | `rgb(0 0 0 / .10)` a `.11` | Hover intenso de ícones e chips |
| `--icone-fraco` | `rgb(255 255 255 / .62)` (`.70` nos demais) | `rgb(0 0 0 / .62)` | Ícones secundários do dock e ferramentas |
| `--texto-suave` | `rgb(255 255 255 / .66)` (`.72` nos demais) | `rgb(0 0 0 / .66)` a `.68` | Rótulos suaves sobre superfícies elevadas |

---

## Typography

| Papel | Família | Peso | Tamanho / Escala | Line-Height | Tracking / Recursos |
| :--- | :--- | :---: | :--- | :---: | :--- |
| **Display Hero** (`.home-hero h1`, `.search-heading h1`, `.library-heading h1`) | `Space Grotesk`, `"Segoe UI Variable"`, `"Segoe UI"`, sans-serif | `700–800` | `clamp(2rem, 3.8vw, 3.25rem)` (contido para preservar primeira dobra) | `1.05–1.12` (nunca `< 1.0`, protege acentos PT-BR) | `-0.03em` |
| **Título de Vitrine** (`.vitrine-titulo`) | `Space Grotesk`, `"Segoe UI Variable"`, sans-serif | `700` | `clamp(1.5rem, 2.8vw, 2.25rem)` | `1.15` | `-0.025em` |
| **Cabeçalho de Seção / Saudação** (`.home-saudacao-titulo`, `.section-heading h2`) | `Space Grotesk`, `"Segoe UI Variable"`, sans-serif | `700` | `clamp(1.25rem, 1.8vw, 1.65rem)` | `1.2` | `-0.02em` |
| **Corpo UI & Títulos de Faixa** | `Plus Jakarta Sans`, `"Segoe UI Variable"`, `"Segoe UI"`, Arial, sans-serif | `500–600` | `0.875rem–0.95rem` (`14–15px`) | `1.4` | `0` |
| **Metadados & Rótulos de Controle** | `Plus Jakarta Sans`, `"Segoe UI Variable"`, sans-serif | `500–700` | `0.75rem–0.82rem` (`12–13px`) | `1.35–1.45` | `0` (evitar `ALL-CAPS` excessivo) |
| **Letras na Vitrine** (`.vitrine-letra .lyrics-line`) | `Plus Jakarta Sans`, `"Segoe UI Variable"`, sans-serif | `700` | `clamp(1.05rem, 1.7vw, 1.5rem)` | `1.45` | `0` |
| **Tempos, Contadores & Estatísticas** (`#player-current`, `#player-duration`, `.track-duration`, `.history-stats-lista b`) | UI Sans | `500–700` | `0.75rem–0.85rem` | `1.2` | **`font-variant-numeric: tabular-nums`** obrigatório |

> **Nota normativa de CSP (`index.html:33`):** a política de segurança atual declara `font-src 'self' data:`. As famílias `Space Grotesk` e `Plus Jakarta Sans` só devem ser carregadas a partir de arquivos `.woff2` hospedados localmente no repositório (e registrados em `sw.js` e `package.json:build.files`) — nunca via CDN externa — mantendo `"Segoe UI Variable", "Segoe UI", Arial, sans-serif` como fallback imediato sem FOIT (`font-display: swap`).

---

## Layout

### 1. Escala de Espaçamento (`4px / 8px`)
- **Micro (`4px`, `6px`, `8px`):** gap entre ícone e texto (`8px`), padding de botões compactos, gap do chassi `.desktop-shell` (`8px`).
- **Componente (`10px`, `12px`, `14px`, `16px`):** padding interno de cards (`12–14px`), gap entre itens de grade (`14–16px`), respiro entre campos de formulário (`16px`).
- **Seção (`20px`, `24px`, `32px`):** margem entre seções da Home (`24–32px`), `--route-padding: clamp(20px, 3vw, 38px)`.

### 2. Escala de Capas (Normativa — Sem Capas Gigantes)

| Contexto | Dimensão Alvo | Teto Contratual | Aspect Ratio |
| :--- | :--- | :--- | :---: |
| Linha compacta (`data-density="compact"`) | `40×40 px` | `40 px` | `1 / 1` |
| Linha de faixa (`.track-row`, `.library-row`, `.vitrine-faixa`) | `44–48×44–48 px` | `48 px` | `1 / 1` |
| Atalho Home (`.home-atalho img`) & Dock (`.now-playing img`) | `52–56×52–56 px` | `56 px` | `1 / 1` |
| Carrossel horizontal (`.carrossel-horizontal`) & Grade (`.album-grid`, `.result-grid`, `.playlist-list`) | `176–192 px` | **`≤ 220 px`** | `1 / 1` |
| Hero de destaque (`.featured-art`, `.hero-art`) | `200–240 px` | **`≤ 280 px`** | `1 / 1` |
| Disco da Vitrine (`.vitrine-capa-aro` dentro de `.vitrine-disco`) | **`68%`** do `.vitrine-disco` | `max-width: min(560px, 46vh)` no pai `.vitrine-disco` | `1 / 1` |

### 3. Breakpoints & Estrutura do Shell
- **Desktop largo (`1440×900` e `1280×800`):** `.desktop-shell` com sidebar `282px` + `.workspace` com rolagem interna (`overflow-y: auto`), `.topbar` em **linha única**, carrosséis horizontais na Home e lista `.track-row` visível na primeira dobra da Busca.
- **Janela estreita / Tablet (`820×900`):** `.topbar` sem overflow horizontal (`docOverflow === 0`), `.vitrine-corpo` passa para coluna única com rolagem limpa.
- **Mobile (`390×844`):** governado por `mobile.css`, preservando barra de busca, timeline acessível e controles mínimos de `44px`.

---

## Elevation & Depth

Sombras duplas portadas da relação `soft_shadow.frag` (contato curto + ambiente largo), já registradas em `styles.css:494-512` e verificadas por `test/a-sombra-suave.test.js`:

| Token | Valor Real (`styles.css:496-511`) | Aplicação |
| :--- | :--- | :--- |
| `--sombra-cartao` | `0 2px 10px rgb(0 0 0 / .40), 0 8px 22px rgb(0 0 0 / .30)` | Capas em cards e grades (`.cover`, `.album-card`, `.result-card`) |
| `--sombra-painel` | `0 6px 24px rgb(0 0 0 / .40), 0 24px 56px rgb(0 0 0 / .34)` | Hero, menus de topo (`.menu-do-topo`), painéis laterais e `#vtr-visual-ajustes` |
| `--sombra-flutuante` | `0 8px 28px rgb(0 0 0 / .45), 0 28px 64px rgb(0 0 0 / .38)` | Botões flutuantes (`.favorite-button`, FABs de play) |
| `--sombra-capa` | `0 4px 18px rgb(0 0 0 / .45), 0 18px 44px rgb(0 0 0 / .35)` | Capa/disco da Vitrine (`.vitrine-capa`) |

> **Proibição de `backdrop-filter`:** nenhuma superfície flutuante, sticky ou modal usa `backdrop-filter` (`test/motion-performance.test.js:69`). A separação de profundidade ocorre por opacidade de fundo (`var(--raised)` ou `color-mix(in srgb, var(--base) 94%, transparent)`), borda `1px solid var(--line)` e `--sombra-*`.

---

## Shapes

| Elemento | `border-radius` |
| :--- | :--- |
| Miniaturas de lista / sidebar (`40–48px`) | `4px` |
| Capas de card e atalhos Home | `6px` |
| Painéis do shell, cards de álbum, hero, `.vitrine-ajustes` | `8px–10px` |
| Capa quadrada da Vitrine (`data-disco="capa"`) e menu de topo | `12px` |
| Diálogos (`.source-dialog`, `.import-dialog`, `.seletor-de-playlists`) | `18px` |
| Cápsula de busca, chips, CTAs primários/secundários, ícones circulares, vinil | `999px` / `50%` |

---

## Components

### 1. Escala de Botões e Alvos Interativos

| Variante | Altura Visual / Alvo | Superfície & Borda | Uso |
| :--- | :--- | :--- | :--- |
| **Chip / Filtro** (`.home-chip`, `.category-chip`) | `34px` (min-height `34px` desktop; `44px` toque quando exigido) | `var(--raised)` / `1px solid var(--line)` / ativo: `var(--text)` ou `var(--brand)` com texto contrastante | Filtros rápidos da Home e Busca |
| **Botão Secundário Compacto** (`.extension-actions button`, `.menu-item`, `#vtr-visual-painel`) | `38–40px` (ou `44px` onde alvo tátil é travado por teste) | `var(--raised)` + `1px solid var(--line)` + hover `var(--highlight)` | Ações auxiliares da topbar e vitrine |
| **Botão Primário / CTA & Alvo de Toque** (`.primary-button`, `.secondary-button`, `.play-button`, `.icon-button` principal, `#source-settings`, `#source-configuracoes`, `#vitrine-close`, `.history-controls button`) | **`44px`** (ou `48px` em `--altura-do-controlo` da Biblioteca) | Primário: `var(--brand)` + `var(--brand-foreground)`; Secundário em hero: `rgba(0,0,0,.58)` + `#ffffff`; Ícone: `transparent` + hover `var(--veu-forte)` | Ações principais e botões icônicos |
| **Botão Contextual `.qol-mais` (`⋯`)** | `32–36px` quadrado circular (ou `hidden`/discreto integrado ao canto do card e dentro da coluna de ações da `.track-row`) | `background: transparent`, `border: 0`, `color: var(--subtext)`, hover `var(--veu)` / `var(--text)` | **Proibido** `border: outset`, **proibido** `rgb(107, 107, 107)`, **proibido** quebrar grid de 6 colunas da `.track-row` ou esticar em barra horizontal no card |

### 2. `.topbar` (Linha Única no Desktop)
- Estrutura em `display: flex; align-items: center; gap: 10px;` com **`flex-wrap: nowrap`** em desktop (`≥ 1024px`).
- `#search-form` flexível (`flex: 1 1 280px; max-width: 440px; min-width: 180px;`) para nunca empurrar `.topbar-actions` para uma segunda linha.
- Remover deslocamento negativo cortante (`top: -8px; margin-top: -8px` em `styles.css:12231`) para garantir `min(y) >= 0` sem faixa cortada.
- Alinhar verticalmente `#history-back`, `#history-forward`, `#search-form`, `#busca-expandida`, `#recording-choose`, `#source-settings` e `#source-configuracoes` no mesmo centro vertical (`|Δcy| ≤ 2px`).

### 3. Cards de Catálogo & `.carrossel-horizontal` no Desktop
- `.carrossel-horizontal` deve possuir regra desktop explícita em `styles.css`: `display: flex; flex-wrap: nowrap; gap: 16px; overflow-x: auto; scroll-snap-type: x proximity;` com filhos de largura fixa (`flex: 0 0 184px; width: 184px;`), garantindo capas `≤ 192px` e fim definitivo das capas `1132×1132`.
- `.album-card .cover` e `.result-card .cover`: **`--giro-da-capa: 0deg`** em repouso (sem inclinação torta estática); hover sutil com `transform: translateY(-2px)` ou `scale(1.02)` apenas via GPU.

### 4. Vitrine, Disco de Vinil & Visualizador Radial
- `.vitrine-capa-aro`: **`width: 68%`** de `.vitrine-disco` (substitui o `55%` "tampinha de garrafa"), preservando `aspect-ratio: 1`, `border-radius: 50%` no modo `redondo` e `clip-path` sincronizado por `test/o-recorte-cabe-no-aro.test.js`.
- **Furo central do vinil**: mover o pseudo-elemento `::after` de `.vitrine-capa-area::after` para **`.vitrine-capa-aro::after`** (ou `.vitrine-disco::after`) com `top: 50%; left: 50%; transform: translate(-50%, -50%); z-index: 3;` para que o centro do furo coincida geometricamente com o centro do disco (`|Δx|,|Δy| ≤ 1.5px`) em qualquer viewport e com ou sem letra.
- **Visualizador radial (`src/visualizador-desenho.mjs`)**:
  - Mapear o espectro circular de forma **simétrica espelhada C1-contínua** (ex.: espelhamento bilateral `[0..23]` ↔ `[23..0]` com cosseno/interpolação suave nas junções 12h e 6h), eliminando o degrau abrupto às 5h onde `banda[0]` encostava em `banda[47]`.
  - Substituir o fator fixo `0.4095` em `desenharCurvaEmAnel` (`L638`) e `desenharCurvaEmArco` (`L1078`) por derivação proporcional ao raio real do aro (`ladoDoAro / 2`, ou `0.34 * menor` para `68%`), mantendo a coroa ancorada exatamente na borda da capa.
- **Painel `#vtr-visual-ajustes`**: ancorar abaixo do cabeçalho `.vitrine-topo` (`top: 92px` ou `calc(var(--altura-da-barra, 0px) + 60px)`) com `bottom: 84px` / `max-height: calc(100% - 176px)`, eliminando 100% da sobreposição com `#vtr-visual-painel` (`Ajustar`) e com `.vitrine-transporte`.

### 5. Diálogos (`<dialog>`) & Truncamento (`min-width: 0`)
- `<dialog:focus:not(:focus-visible)>` e `dialog[tabindex="-1"]:focus`: suprimir outline bruto na moldura externa do `<dialog>` enquanto preserva `:focus-visible` nítido (`outline: 2px solid var(--brand)`) em todos os controles internos alcançáveis por `Tab`.
- Todos os seletores com `text-overflow: ellipsis` (incluindo os 9 sinalizados por `sondas/a-auditoria-de-alinhamento.py`) devem declarar `min-width: 0` no mesmo bloco (ou em seu ancestral direto de grid/flex quando aplicável).

---

## Motion

| Token | Valor Normativo | Regra Contratual (`test/motion-performance.test.js`) |
| :--- | :--- | :--- |
| `--motion-fast` | `150ms` (faixa travada: `100–200ms`) | Micro-interações de botões, hovers e ícones |
| `--motion-panel` | `180ms` | Entrada de painéis (`.queue-panel`, `.source-dialog`), assentamento de capas |
| `--motion-ease` | `cubic-bezier(0.3, 0, 0, 1)` | Saída rápida, chegada amortecida — idêntica ao padrão medido no Spotify |
| **Propriedades permitidas em `@keyframes`** | Exclusivamente `transform` e `opacity` | Proibidos `width`, `height`, `top`, `left`, `margin`, `padding`, `background` em keyframes |
| **Restrições absolutas** | Zero `infinite`, zero `will-change`, zero `transition: all`, zero `backdrop-filter` | Giro do vinil usa `--disco-voltas` incremental controlado por JS apenas com `body.is-tocando` |
| **`prefers-reduced-motion: reduce`** | `animation: none !important`, `transition: none !important`, `.vitrine-visualizador { display: none; }`, `.lyrics-line { filter: none; transform: none; }` | Respeito integral ao sistema operacional |

---

## Compatibility Contract for the 12 Themes

Todo novo componente ou ajuste visual **deve** operar corretamente nos **12 temas** oficiais (`src/galeria-de-temas.mjs` + `src/theme.css`):

| Grupo | Temas | Polaridade | Requisito de Contrato |
| :--- | :--- | :---: | :--- |
| **Do app (4)** | `dark` (`:root`), `black`, `midnight`, `soft` | Escuros | Véus brancos (`rgb(255 255 255 / α)`), texto claro (`#ffffff`), contraste mínimo `≥ 4.5:1`. |
| **Do Spicetify MIT (4)** | `fluent`, `galaxy`, `retroblur` / **`hazy`** | 3 Escuros + **1 Claro** | Em `hazy`, `--text: #14181f` e véus pretos (`rgb(0 0 0 / α)`). Nenhum botão pode fixar `background: black` com `color: var(--text)`. |
| **Do Roquetify (4)** | `ocean`, `wine` / **`paper`**, **`mint`** | 2 Escuros + **2 Claros** | Em `paper` (`--text: #1f1a12`) e `mint` (`--text: #10221e`), véus escuros tonais; botões dentro de blocos escuros fixos (`.home-hero`, `.collection-hero`) usam `--bloco-tinta` ou par explícito sobre o gradiente escuro. |

---

## Do's and Don'ts

- **DO** usar exclusivamente os tokens semânticos (`--base`, `--raised`, `--highlight`, `--line`, `--text`, `--subtext`, `--brand`, `--veu*`, `--sombra-*`) para garantir compatibilidade instantânea com os 12 temas.
- **DO** manter `.topbar` em uma única linha no desktop, capas de carrossel/grade em `176–192px` e resultados `.track-row` visíveis acima da dobra na Busca.
- **DO** usar ícones SVG vetoriais (substituindo símbolos Unicode como `☁` em `styles.css:5891`) com `width`/`height` explícitos (`18px` junto a texto, `20–24px`/`32px` em ícone isolado).
- **DO** atualizar conscientemente `REGRAS_ESPERADAS` em `test/as-regras-nao-se-repetem.test.js` e o cache `sw.js` se querystrings mudarem, nunca desabilitando guardas.
- **DON'T** deixar qualquer `<button>` sem reset de aparência (`border: 0`, `background`, `color: inherit`) sujeito a renderizar `outset` / `rgb(107, 107, 107)`.
- **DON'T** introduzir `backdrop-filter`, `will-change`, `transition: all`, animações `infinite` ou regras de alvo de toque `44px` aprisionadas dentro de `@media (max-width: ...)`.
- **DON'T** duplicar regras CSS existentes ou exceder o teto de `36` blocos `@media` em `styles.css` sem revisão explícita da guarda `test/css-na-media-certa.test.js`.
