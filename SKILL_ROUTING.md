# SKILL_ROUTING.md — Roteamento de Skills, Autoridade e Cadeia de Direção (`roquefity-pc`)

> Documento normativo da Seção 3 do protocolo **Diretor de Design Geral** aplicado ao repositório `roquefity-pc` (Roquetify Desktop v5.1.0). Define autoridade única de direção, divisão de papéis entre skills, referências pesquisadas/adotadas/descartadas e o mapeamento completo das 11 etapas da cadeia.

---

## 1. Classificação da Tarefa e da Superfície

| Dimensão | Definição Verificada |
| :--- | :--- |
| **Tipo da tarefa** | Redesign estrutural, saneamento de regressões visuais/geométricas e estabelecimento de Design System e QA Visual contínuo em aplicação desktop já em produção. |
| **Tipo da superfície** | **Console Acústico Desktop & Vitrine de Escuta Imersiva** — Electron `44.9.1` + HTML5 semântico + CSS nativo (`styles.css`, `src/theme.css`, `mobile.css`) + JavaScript ES Modules sem bundler (`src/app.js` e módulos `.mjs`) + Canvas 2D (`src/visualizador-desenho.mjs`). |
| **Objetivo do usuário** | Operar uma experiência de escuta musical desktop fiel à disciplina espacial de um console de áudio moderno (inspiração funcional no Spotify Desktop com identidade própria Roquetify), sem controles crus de navegador, sem distorções de escala de capas, com barra superior em linha única, visualizador radial coerente com o disco de vinil e 12 temas consistentes (9 escuros + 3 claros). |
| **Restrições arquiteturais do alvo** | Zero framework SPA, zero bundler, CSP estrita em `index.html:33` (`script-src 'self'`, `font-src 'self' data:`), pre-cache de Service Worker (`sw.js`) auditado por `test/sw.test.js`, guardas estáticos de CSS e performance (`test/as-regras-nao-se-repetem.test.js`, `test/css-na-media-certa.test.js`, `test/motion-performance.test.js`, `test/o-recorte-cabe-no-aro.test.js`). |

---

## 2. Matriz de Roteamento e Autoridade das Skills

> **Regra de autoridade única:** em caso de conflito estético ou estrutural, prevalece **`ui-ux-pro-max`** como autoridade principal de direção, condicionada pelos contratos verificáveis em `FRONTEND_CONTRACT.md` e pelos guardas reais do repositório.

| Camada | Artefato / Skill Roteada | Caminho / Origem | Papel Exato nesta Sessão |
| :--- | :--- | :--- | :--- |
| **Direção Principal (Autoridade Única)** | `ui-ux-pro-max` | `C:\Users\ferna\.agents\skills\ui-ux-pro-max\SKILL.md` | Governa a hierarquia de prioridades 1→10 (Acessibilidade WCAG AA, alvos de toque ≥ 44px, performance/CLS, disciplina de ícones vetoriais sem emoji, contraste independente para temas claros e escuros, ritmo 4/8px, duração 150–300ms). |
| **Entrada Complementar de Direção** | `frontend-design` | `C:\Users\ferna\.agents\skills\frontend-design\SKILL.md` | Garante identidade autoral (evita templates SaaS genéricos, eyebrows em caixa alta repetitivos, cartões inclinados decorativos sem função, copy genérico e excesso de adornos), impondo o princípio *"gaste a ousadia em um único ponto focal"*. |
| **Camada de Crítica & Anti-Slop** | `ui-craft` + `taste-skill` + `frontend-design-review` + `vercel-labs/web-interface-guidelines` | Referências de revisão crítica e checklist de interface | Crítica implacável de alinhamento óptico, eliminação de botões nativos `outset`, proporção real acima da dobra (`1440×900` e `1280×800`), foco de teclado sem anel indesejado em `<dialog tabindex="-1">`, legibilidade e densidade. |
| **Contexto do Produto** | `PAGE_BRIEF.md` + `FRONTEND_CONTRACT.md` | Raiz do repositório `roquefity-pc` | Define público, fluxos e hierarquia por tela (`Home`, `Buscar`, `Biblioteca`, `Playlist`, `Fila/Dock`, `Vitrine/Visualizador`, `Preferências/Configurações`) e os limiares objetivos de aprovação. |
| **Design System & Tokens** | `design-md` + `DESIGN.md` | `C:\Users\ferna\.agents\skills\design-md\SKILL.md` + `DESIGN.md` | Contrato normativo dos tokens reais de `styles.css` e `src/theme.css`, escala de capas, botões, sombras duplas e compatibilidade dos 12 temas. |
| **Implementação** | Arquitetura Nativa Vanilla CSS/ESM + Canvas 2D | `styles.css`, `src/theme.css`, `mobile.css`, `src/app.js`, `src/visualizador-desenho.mjs` | Implementação direta sem adicionar dependências de runtime ou bundler, respeitando a separação desktop (`styles.css`) vs mobile (`mobile.css`) e a contagem controlada de regras e `@media`. |
| **Tipografia** | `Space Grotesk` (display/títulos) + `Plus Jakarta Sans` (UI/corpo) + `tabular-nums` | Hospedagem local (`font-src 'self' data:`) com pilha de fallback (`"Segoe UI Variable", "Segoe UI", sans-serif`) | Personalidade técnica e geométrica de console acústico sem depender de CDN externa bloqueada pela CSP; numerais tabulares obrigatórios em tempos, contadores e estatísticas. |
| **Motion** | CSS GPU-only (`transform` / `opacity`) + Canvas 2D 60fps | Tokens `--motion-fast: 150ms`, `--motion-panel: 180ms`, `--motion-ease: cubic-bezier(0.3, 0, 0, 1)` | Conformidade estrita com `test/motion-performance.test.js`: zero `infinite` em CSS, zero `backdrop-filter`, zero `will-change`, zero `transition: all`, `@keyframes` limitados a `transform`/`opacity` e suporte integral a `prefers-reduced-motion: reduce`. |
| **3D / WebGL** | **N/A — Explicitamente Descartado** | Decisão arquitetural registrada | Descartado por orçamento de GPU em app desktop de longa sessão (aberto horas em segundo plano), incompatibilidade com o teto de performance sem `backdrop-filter`/camadas persistentes e inadequação à tarefa (escuta e navegação de catálogo não ganham utilidade com cena 3D). |
| **Visualização de Áudio** | Canvas 2D radial simétrico | `src/visualizador-desenho.mjs` + `src/visualizador.mjs` + `src/espectro-perceptual.mjs` (`Geoxor/Amethyst@73bb10f` MIT + `crmne/spotifast@1b4b5dd` MIT + IEC 61672-1) | Espectro radial C1-contínuo sem degrau às 5h, acoplado ao raio real do aro da capa (`68%` do disco), mantendo compatibilidade com a guarda `test/o-recorte-cabe-no-aro.test.js`. |
| **Verificação & QA** | `ecc-e2e-testing` + Playwright multi-viewport + sondas Python/Node + `node --test` | `C:\Users\ferna\.agents\skills\ecc-e2e-testing\SKILL.md`, `sondas/a-auditoria-de-alinhamento.py`, `test/*.test.js` | Evidência observável em `1440×900`, `1280×800`, `820×900` e `390×844` (before/after com métricas DOM/geometria reais) + suite completa `node --test` (`231` arquivos de teste). |

---

## 3. Referências Pesquisadas, Escolhidas e Descartadas

| Referência | Decisão | Motivo Objetivo |
| :--- | :--- | :--- |
| **Spotify Desktop (Windows)** | **Escolhida (referência funcional e espacial)** | Exigência explícita de `AGENTS.md` e base das medições históricas do projeto (`--motion-fast: 150ms`, `--motion-ease: cubic-bezier(0.3, 0, 0, 1)`, sidebar fixa + coluna `.workspace` rolável, carrossel horizontal na Home, linha de faixa revelando controles sem piscar fundo). |
| **`Geoxor/Amethyst@73bb10f` & `crmne/spotifast@1b4b5dd` (MIT) + IEC 61672-1** | **Escolhida (visualização radial & física de picos)** | Substituição limpa 100% MIT para o visualizador radial simétrico: interpolação parabólica 3 pontos, peak-hold 60 Hz independente de FPS, ponderação perceptual IEC 61672-1 e coloração por ângulo derivada de `--brand`. |
| **`hvianna/audioMotion-analyzer@bd226d1` (`AGPL-3.0-or-later`)** | **Descartada (VETO formal de licença)** | Varredura `license_scan.py --target proprietary --json` retornou `AGPL-3.0-or-later` (`NETWORK_COPYLEFT`). Zero código-fonte lido ou copiado; substituído integralmente pelas fontes MIT acima. |
| **Spicetify Themes (MIT) & Swiftify QML** | **Escolhida parcialmente (temas e sombra dupla)** | Origem dos 4 temas portados (`fluent`, `galaxy`, `hazy`, `retroblur`) com crédito explícito em `src/galeria-de-temas.mjs` e inspiração matemática das sombras duplas (`--sombra-cartao`, `--sombra-painel`, `--sombra-capa`) com núcleo de contato + queda ambiente. |
| **React / Tailwind / shadcn-ui / Vite** | **Descartada** | O repositório é Vanilla HTML/CSS/ESM puro (`package.json` tem apenas `electron` e `electron-builder` como `devDependencies`) com `231` suites acopladas a `styles.css`, `index.html` e `sw.js`. Introduzir bundler quebraria o ciclo offline/SW e violaria a política de edição cirúrgica. |
| **Glassmorphism com `backdrop-filter`** | **Descartada** | Explicitamente proibido por `test/motion-performance.test.js:69` (`avoid full-surface blur compositing`) devido ao custo contínuo de composição sobre listas roláveis e vitrine com Canvas 2D. |
| **Three.js / WebGL 3D na Vitrine** | **Descartada** | Alto consumo de VRAM/GPU em sessões contínuas no Electron, zero ganho funcional sobre um disco de vinil 2D nítido com coroa espectral simétrica em Canvas 2D. |
| **Capas inclinadas (`rotate(-6deg)`) em repouso** | **Descartada** | A inclinação permanente em repouso (`styles.css:1694`) gera ruído óptico e sensação de grid quebrado em listas densas; em `Obsidian Acoustic Console` a capa repousa ortogonal e nítida, reservando a resposta cinética apenas para foco/hover sutil. |
| **CDNs de fontes externas (Google Fonts remoto)** | **Descartada (em modo remoto)** | Bloqueada pela CSP de `index.html:33` (`font-src 'self' data:`) e contrária à operação offline/PWA do `sw.js`. Fontes customizadas só entram empacotadas localmente (`self`). |

---

## 4. Mapeamento das 11 Etapas da Cadeia (`DIRETOR DE DESIGN GERAL`)

| Etapa | Fase | Artefato(s) / Entrega | Responsável / Verificação |
| :---: | :--- | :--- | :--- |
| **01** | Descoberta & Roteamento de Skills | `SKILL_ROUTING.md` | Subagent B — autoridade única (`ui-ux-pro-max`) e matriz de skills travadas. |
| **02** | Fase 0 — Auditoria do Repo & Baseline Visual | `AUDIT.md` + `scratch/audit_before/metrics.json` | Coordenador (captura) + Subagent B (diagnóstico forense grounded em `file:line`). |
| **03** | Fase 1 — Cognição do Produto | `PAGE_BRIEF.md` | Subagent B — escopo por tela, hierarquia `1º/2º/3º`, estados e diretrizes anti-slop. |
| **04** | Fase 2 — Exploração & Escolha de Direção | `DIRECTION.md` | Subagent B — 3 direções avaliadas → escolha fundamentada de **`Obsidian Acoustic Console`**. |
| **05** | Fase 3 — Design System & Tokens | `DESIGN.md` | Subagent B — mapeamento exato aos tokens reais de `styles.css` e `src/theme.css` + 12 temas. |
| **06** | Contrato Verificável de Frontend | `FRONTEND_CONTRACT.md` | Subagent B — gates numéricos, invariantes geométricas e lista de testes obrigatórios. |
| **07** | Governança Permanente do Repositório | `AGENTS.md` (seção apendada) | Subagent B — preserva 100% do texto prévio e vincula futuras alterações ao contrato. |
| **08** | Implementação Estrutural (CSS + JS + Canvas) | `styles.css`, `src/theme.css`, `src/app.js`, `src/qol-celular.mjs`, `src/visualizador-desenho.mjs` | Implementação cirúrgica guiada por `DESIGN.md` e `FRONTEND_CONTRACT.md`. |
| **09** | Conformidade de Guardas Estáticos & Unitários | `npm test` (`node --test`) | Atualização consciente de contadores (`as-regras-nao-se-repetem.test.js`, `sw.js` se query mudar) com 100% das suites verdes. |
| **10** | QA Visual Multi-Viewport & Crítica `after` | `FRONTEND_REVIEW.md` + `QA_REPORT.md` + captura `after` | Playwright em `1440×900`, `1280×800`, `820×900`, `390×844` + `sondas/a-auditoria-de-alinhamento.py`. |
| **11** | Fechamento & Evidência Verificável | Relatório final com diff before/after e saídas reais | Zero afirmação sem evidência; limiares residuais documentados honestamente. |
