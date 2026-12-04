# AUDIT.md — Fase 0: Auditoria do Repositório e Baseline Visual (`roquefity-pc`)

> Inventário técnico e diagnóstico forense da linha de base (`before`) do aplicativo **Roquetify Desktop** (`v5.1.0`), fundamentado exclusivamente em arquivos reais do repositório, nos resultados de `recon_repo` (`task-522.log`), na sonda estática `sondas/a-auditoria-de-alinhamento.py` (`task-521.log`) e nas medições DOM/bounding-box em `1440×900` registradas em `audit_before/metrics.json`.

---

## 1. Inventário Técnico do Repositório

| Item | Evidência Medida no Repositório |
| :--- | :--- |
| **Nome / Versão** | `roquetify` `v5.1.0` (`package.json:2-3`) |
| **Runtime Desktop** | `electron: "44.9.1"`, `electron-builder: "^26.15.3"` (`package.json:18-19`), empacotamento `asar: true` com `bin/ffmpeg.exe` em `asarUnpack` |
| **Arquitetura Frontend** | Vanilla HTML5 (`index.html`, `2.429` linhas) + ES Modules nativos (`"type": "module"`, sem bundler/transpiler) + CSS em 3 folhas (`styles.css` `12.675` linhas, `src/theme.css` `592` linhas, `mobile.css` `4.456` linhas) |
| **Volume de Código** | `810` arquivos JavaScript (`173.042` LOC) + `506` arquivos Python (`90.420` LOC, concentrados em `sondas/`) — fonte: `task-522.log` |
| **Arquivos Mais Densos** | `src/app.js` (`15.568` LOC), `src/visualizador-desenho.mjs` (`5.452` LOC), `server.mjs` (`4.377` LOC), `src/rank.mjs` (`2.461` LOC), `src/qol-ui.mjs` (`1.498` LOC), `electron/main.mjs` (`1.102` LOC) |
| **Cobertura de Testes** | `231` arquivos de teste em `test/` executados via `npm test` (`node --test`) |
| **Sistema de Temas** | **12 temas** registrados em `src/galeria-de-temas.mjs` e estilizados entre `:root` (`styles.css`, tema `dark`) e 11 blocos em `src/theme.css`: `dark`, `black`, `midnight`, `soft` (app); `fluent`, `galaxy`, `hazy`, `retroblur` (Spicetify MIT); `ocean`, `wine`, `paper`, `mint` (Roquetify). São **9 temas escuros** e **3 temas claros** (`hazy`, `paper`, `mint`). |
| **Offline / Cache / CSP** | Service Worker `sw.js` sincronizado com querystrings de `index.html:57-60` (`styles.css?v=274`, `theme.css?v=73`, `mobile.css?v=420`, `theme-bootstrap.js?v=75`) e validado por `test/sw.test.js`. CSP em `index.html:33` restringe `script-src 'self'` e `font-src 'self' data:`. |
| **Guardas Estáticos Críticos** | 1. `test/as-regras-nao-se-repetem.test.js`: trava contagem exata de regras em `styles.css` (`REGRAS_ESPERADAS = 1072`).<br>2. `test/css-na-media-certa.test.js`: trava contagem de `@media` em `styles.css` (`5..36`, atual `36`), proíbe alvos de `44px` restritos a media estreita e exige preservação do comentário de `0x0`.<br>3. `test/motion-performance.test.js`: proíbe `infinite`, `backdrop-filter`, `will-change`, `transition: all`, obriga `@keyframes` exclusivamente em `transform`/`opacity`, valida `--motion-fast` (`100–200ms`, atual `150ms`), `--motion-panel: 180ms` e `:active` com `scale(.96)`.<br>4. `test/o-recorte-cabe-no-aro.test.js`: valida a geometria do `clip-path` (`caminhoDaCapa`), coincidência de onda entre recorte e anel, `MODOS_DO_DISCO = ["capa", "redondo"]` e vigia `relogioDoTamanho`. |

---

## 2. Diagnóstico Forense dos Defeitos `before` (Viewport `1440×900`)

Todos os números abaixo foram medidos no baseline `audit_before/metrics.json` (com `docOverflow: 0`) e confirmados no código-fonte.

### Defeito 1 — Capas Gigantes, Proporção Quebrada e Inclinação em Repouso (Home e Busca)

| Evidência | Medição `before` (`metrics.json`) | Origem no Código (`file:line`) | Impacto no Usuário |
| :--- | :--- | :--- | :--- |
| **Capas gigantes no carrossel da Home** | `12` imagens `.cover` medindo **`1132×1132 px`** (`x: 299`, empilhadas de `y: 998` até `y: 14214`, empurrando o grid seguinte para `y: 15547`). | `src/app.js:4851-4852` cria `<div class="carrossel-horizontal">`, mas o único CSS de `.carrossel-horizontal` existe dentro de `mobile.css:1520-1580` (restrito ao breakpoint móvel). Em `styles.css` desktop a classe não existe e cai em `display: block`. | Uma única seção consome mais de 14.000 px verticais e transforma cards em pôsteres gigantes que destroem a leitura da Home. |
| **Hero art desproporcional na Home** | `.featured-art img` mede **`397×475 px`** em `(x: 997, y: 469)`. | `styles.css:1451` (`.home-hero` com `min-height: 340px`, `grid-template-columns: minmax(380px, 1.25fr) minmax(260px, .75fr)`) e `styles.css:1609`. | O bloco hero rouba altura excessiva da primeira dobra quando somado ao cabeçalho `.home-spotify` acima dele. |
| **Busca sem resultados acima da dobra** | `.search-heading` (`min-height: 190px`) + `.hero-result` (`min-height: 320px`, `margin-bottom: 36px`, `h3` até `5rem`) + `padding-top: 24px` consomem > `650 px` somados à topbar (`148 px`). | `styles.css:1786-1787` e `styles.css:2162-2172`. | Em `1440×900`, **100% das `.track-row`** de resultado são empurradas abaixo da dobra inicial; o usuário precisa rolar para ver a lista de músicas. |
| **Capas inclinadas em repouso** | `--giro-da-capa: -6deg` aplicado permanentemente em `.album-card .cover` e `.result-card .cover`, com `overflow: visible`. | `styles.css:1691-1696` e `styles.css:1770-1774`. | Todas as capas da grade ficam visualmente tortas em repouso, gerando aspecto desorganizado em vez de precisão editorial. |

---

### Defeito 2 — Botões Crus de Navegador (Win95 / Chromium `rgb(107, 107, 107)` + `border: outset`)

| Componente | Medição `before` (`metrics.json`) | Origem no Código (`file:line`) | Causa Raiz |
| :--- | :--- | :--- | :--- |
| **`.qol-mais` (`⋯`) nos cards do carrossel** | `12` botões com **`w: 1030, h: 29`**, `bg: rgb(107, 107, 107)`, `border: outset` (`metrics.json:864-1304`). | `src/qol-celular.mjs:236-261` injeta `<button class="qol-mais">⋯</button>` em **todos** os itens de `SELETOR_DE_ITEM` via `MutationObserver`, sem restrição de viewport e sem folha de estilo desktop correspondente em `styles.css`. | Como `.album-card` é `display: grid`, o botão sem estilização vira uma faixa cinza nativa esticada na largura inteira do card (`1030 px` no carrossel e `223 px` na grade, `metrics.json:1333-1772`). |
| **`.qol-mais` (`⋯`) nas linhas `.track-row`** | Adicionado como 7º filho direto em um grid de 6 colunas explícitas. | `src/qol-celular.mjs:259` + `styles.css:2176` (`grid-template-columns: 34px 48px minmax(180px, 1.25fr) minmax(100px, .65fr) 54px auto`). | Força uma 7ª coluna implícita com aparência `outset` que desalinha as ações da faixa. |
| **Topo `.home-spotify` sem estilo desktop** | `.home-historico` (`40×34`), `.home-chip` (`52×27` e `72×27`), `8× .home-atalho` (`182–308×71`) e `8× .qol-mais` internos (`30×29`) — **todos** com `bg: rgb(107, 107, 107)` e `border: outset` (`metrics.json:565-810`). | `src/home-spotify.mjs:80-197` monta o cabeçalho em `#home-view` via `src/app.js:5197`, porém suas regras visuais ficaram apenas em `mobile.css`. | No desktop, o primeiro bloco acima da dobra aparece inteiro como botões padrão não estilizados do Chromium. |

---

### Defeito 3 — `.topbar` em Duas Linhas, Corte Superior e Assimetria de Botões

| Aspecto | Medição `before` (`metrics.json`) | Origem no Código (`file:line`) | Diagnóstico |
| :--- | :--- | :--- | :--- |
| **Quebra em 2 linhas em `1440×900`** | Linha 1 (`cy = 68`): `#history-back` (`x: 336, y: 46, 44×44`), `#history-forward` (`x: 388, y: 46, 44×44`), `#busca-expandida` (`x: 920, y: 44, 129×48`).<br>Linha 2 (`cy = 124`): `#recording-choose` (`x: 1160, y: 102, 124×44`), `#source-settings` (`x: 1294, y: 100, 46×48`), `#source-configuracoes` (`x: 1346, y: 100, 48×48`). | `styles.css:1326-1327` (`flex-wrap: wrap; row-gap: 8px;`) combinado à soma das larguras de `#search-form` (`min(460px, 54vw)`), `#busca-expandida` e `.topbar-actions`. | Desalinhamento vertical de **`56 px`** (`|124 - 68|`) entre os blocos da mesma barra em largura desktop padrão (`1440 px`), duplicando a altura do cabeçalho sticky. |
| **Deslocamento negativo no topo** | `.topbar` puxada para cima em `-8px` sobre o topo do container. | `styles.css:12231-12234` (`.topbar { top: -8px; margin-top: -8px; }`). | Remendo criado para tapar a fresta do gradiente do `.workspace` que introduz risco de recorte superior (`y < 0` relativo ao viewport/scroll container). |
| **Assimetria entre botões irmãos** | `#source-settings`: `46×48 px` vs `#source-configuracoes`: `48×48 px`. | `styles.css:1416`, `1825`, `1855-1863`. | `#source-settings` recebe padding e altura distintos do botão engrenagem irmão, além de não harmonizar largura/altura com `#recording-choose` (`44px`). |

---

### Defeito 4 — Vitrine & Visualizador de Áudio (Geometria, Vinil, Costura às 5h e Sobreposição)

| Problema | Evidência Medida (`metrics.json` & Código) | Origem (`file:line`) | Diagnóstico Técnico |
| :--- | :--- | :--- | :--- |
| **Furo central do vinil `~207 px` fora do eixo** | `.vitrine-capa-area` ocupa `(x: 72, y: 96, w: 544, h: 525)`. O pseudo-elemento `::after` usa `top: 0; left: 50%; margin-left: -8px;` → posicionado em **`(344, 96)`** (centro em `(344, 104)`). Enquanto isso, `.vitrine-disco` (`x: 72, y: 96, 414×414`) e `.vitrine-capa-aro` (`x: 161, y: 185, 237×237`) têm centro real em **`(279, 303)`**. | `styles.css:9626-9639` (`body[data-disco="redondo"] .vitrine-capa-area::after`). | O furo foi ancorado em `.vitrine-capa-area` (que inclui título e artista) com `top: 0`, flutuando **`+65 px` à direita** e **`-207 px` acima** do centro do disco (`√(65² + 199²) ≈ 209 px` centro-a-centro; `207 px` em Y). Deve ser ancorado ao centro de `.vitrine-capa-aro` ou `.vitrine-disco`. |
| **Efeito "tampinha de garrafa" no aro** | `.vitrine-capa-aro` mede `237×237 px` dentro de `.vitrine-disco` de `414×414 px` (`55%` do disco). | `styles.css:9214-9220` (`width: 55%`). | A redução agressiva para `55%` encolheu demais a capa do álbum em relação à coroa espectral. Subir para **`68%`** devolve protagonismo à arte mantendo `32%` de coroa útil para o anel. |
| **Degrau abrupto às 5h no espectro circular** | `bandasDoAnalisador: 48` (`metrics.json:1924`) percorrido linearmente de `i = 0` (graves altos) até `i = 47` (agudos baixos) ao longo de `0..2π`. | `src/visualizador-desenho.mjs:3372-3456` (`a = i * passo + fase`) e `L2502-2545` / `L2608-2626`. | Colocar a banda `0` colada à banda `47` em círculo fechado produz salto abrupto de amplitude (costura visível por volta das 5h conforme `fase`). Exige mapeamento simétrico espelhado C1-contínuo. |
| **Raio fixo legado `0.4095` desacoplado do aro** | `raioCapa = Math.min(largura, altura) * 0.4095` (que corresponde a `81.9% / 2`). | `src/visualizador-desenho.mjs:638` (`desenharCurvaEmAnel`) e `L1078` (`desenharCurvaEmArco`). | O raio da curva/arco não acompanha a largura real do `.vitrine-capa-aro` (`55%` hoje, `68%` alvo), criando vão morto entre a capa e o desenho. |
| **Painel `#vtr-visual-ajustes` sobrepondo controles** | `#vtr-visual-ajustes` em `(x: 862, y: 70, w: 560, h: 812 → bottom: 882)` sobrepõe `#vtr-visual-painel` (`x: 1357, y: 48..82`, sobreposição de `12 px` no topo) e cobre a faixa direita de `.vitrine-transporte` (`y: 822..866`, sobreposição de `44 px` na base). | `styles.css:4328-4341` + regra de posicionamento `top: 70px`. | O painel de ajustes invade simultaneamente o botão `Ajustar` que o abre/fecha e a barra de transporte inferior da Vitrine. |

---

### Defeito 5 — Polimento, Foco de Diálogos e Higiene Estática (`task-521.log`)

1. **Outline branco nativo em `<dialog tabindex="-1">`**: ao abrir Preferências/Configurações chamando `sourceDialog.focus()`, a regra global `:focus-visible { outline: 3px solid white; outline-offset: 3px; }` (`styles.css:522`) ou foco programático de container destaca toda a moldura externa do `<dialog>` com borda branca grossa, sem valor para navegação por teclado.
2. **Assimetria em `.playlist-section-head`**: `.playlist-create` (`min-height: 48px`, borda `1px solid var(--line)`, `styles.css:7944-7993`) convive com `.text-button` sem contorno e métricas diferentes de padding/alinhamento visual.
3. **9 regras com `text-overflow: ellipsis` sem `min-width: 0` no mesmo bloco** (detectadas por `sondas/a-auditoria-de-alinhamento.py`, Família 6 em `task-521.log:56-66`):
   - `styles.css:1011` `.balao-da-pasta-topo h2`
   - `styles.css:1053` `.balao-da-pasta-item span`
   - `styles.css:4514` `.vitrine-ajustes .pref-disco-e-eq select > option`
   - `styles.css:5533` `.played-at`
   - `styles.css:6614`, `6684`, `11108` `body.is-mini-player .player-copy span`
   - `styles.css:8061` `.playlist-card-name`
   - `styles.css:10364` `.file-picker-nome`
4. **Símbolo Unicode em CSS estrutural (`task-521.log:17`)**: `.busca-expandida::before { content: "☁"; }` em `styles.css:5891` viola a diretriz `no-emoji-icons` da skill principal (`ui-ux-pro-max`), devendo migrar para ícone SVG vetorial consistente com o restante da barra.
5. **Títulos com `line-height` abaixo de `1.0` (`task-521.log:43, 45, 48`)**: `.home-hero h1, .search-heading h1, .library-heading h1` (`0.9` em `styles.css:1454`), `.hero-copy-result h3` (`0.92` em `styles.css:2171`) e `.collection-hero-copy h1` (`0.95` em `styles.css:5622`) correm risco de colisão de diacríticos em português (`Á`, `Ã`, `Ç`, `Ó`, `É`) em títulos de múltiplas linhas.

---

## 3. Verificação Pendente no Ambiente Runtime

- No momento da coleta estática (`task-521.log:82-86`), a análise visual via CDP (`porta 9333`) do processo Electron não estava conectada (`fetch failed` — Electron não iniciado com `ROQUETIFY_DEBUG=1`).
- As medições DOM/bounding-box em `audit_before/metrics.json` foram coletadas via servidor web local (`server.mjs`) + Playwright a `1440×900`, cobrindo `home` e `vitrine` (`search` retornou arrays vazios sem consulta ativa na captura inicial). A rodada de verificação `after` deverá capturar explicitamente `home`, `search` (com query populada), `library`, `playlist`, `vitrine` (disco redondo + ajustes abertos) e `preferences` nos 4 viewports contratuais (`1440×900`, `1280×800`, `820×900`, `390×844`).
