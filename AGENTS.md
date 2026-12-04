# AGENTS.md — ZYON / CODEX / WINDOWS APP RECONSTRUCTION

## Mission

Reconstruct the Spotify Desktop experience for Windows with maximum verifiable visual and functional fidelity.

Produce a complete, runnable application, not a static mockup, a generic music player, or a design proposal.

Use the original application as a reference for observable behavior. Inspect available artifacts and tools before choosing an implementation strategy.

## Target

- Platform: Windows 10/11 x64.
- Reference: Spotify Desktop.
- Primary reverse-engineering tool: REA.
- REA repository: https://github.com/morluto/rea
- Secondary analysis workstation: https://github.com/biniamf/ai-reverse-engineering
- Development agent: OpenAI Codex.
- Integration: local MCP servers and available development tools.

## Mandatory Tool Discovery

At the beginning of the task:

1. Read this file completely.
2. Inspect the current repository and existing files.
3. Check Node.js, npm, Git, PowerShell, available SDKs, and build tools.
4. Check Codex MCP registrations and confirm REA tools are available in the active session.
5. Read the installed REA instructions and discover its actual tool schemas.
6. Inspect the secondary repository's documentation and deployment requirements.
7. Determine which binary analysis providers support the target on Windows.
8. Record results in the Obsidian vault note `ROQUEFITY/02 - Engenharia/Ambiente de desenvolvimento.md` and link it from `ROQUEFITY/00 - Inicio/Mapa da documentacao.md`.

Do not invent tools, commands, API responses, or analysis results.

Do not assume the Spotify installation is Electron simply because it is a desktop application.

## Target Evidence

Use available installation files, authorized test artifacts, screenshots, UI inspection, resource inventories, and observable behavior.

Determine which evidence is actually available before deciding what can be reconstructed.

For native executable analysis, use REA and its supported provider when compatible.

For JavaScript/Electron artifacts, use the corresponding REA workflow if the artifact type is supported.

Use Rev·Deck/Ghidra as a complementary analysis workstation when appropriate. Do not assume it exposes an MCP interface.

Do not execute extracted binaries or scripts merely to inspect them. Prefer static analysis. Perform runtime observation only when the environment and access permit it.

Document confirmed findings separately from hypotheses.

## Fidelity Requirements

Reproduce the observable target experience as closely as available evidence allows:

- Main window layout and dimensions.
- Navigation sidebar.
- Home, search, and library screens.
- Playlist and album views.
- Track lists and context menus.
- Mini-player and expanded player.
- Playback controls, seek bar, volume, queue, and repeat/shuffle states.
- Dialogs, tooltips, hover states, loading indicators, and empty states.
- Typography, spacing, iconography, color palette, and responsive behavior.
- Keyboard shortcuts and window behavior when observable.
- Persistent state and navigation transitions.

Use screenshots at matching viewport dimensions to compare the reference and implementation.

Do not invent target behavior when evidence is unavailable. Document uncertainty and implement the closest verified behavior.

## Implementation Requirements

Select the implementation stack after examining the target and the installed environment.

Prefer a Windows-compatible desktop framework appropriate to the requirements. Consider Electron, Tauri, or a native Windows framework only after evaluating their trade-offs.

Create a maintainable architecture with clear separation between UI, application state, media playback, local persistence, search/library operations, backend integrations, configuration and error handling.

Implement actual interactions. No dead buttons, empty handlers, placeholder pages, or fake successful operations.

Use playable local media or an authorized streaming integration. Keep the player state synchronized with actual playback events.

If remote Spotify services are unavailable, do not claim to provide the original account, catalog, or streaming backend. Implement and test the features supported by the available environment.

Use original branding and assets only where their use is authorized. Otherwise, implement a visually faithful independent recreation.

## Execution Policy

Do not stop after planning. Proceed through inspection, specification, implementation, build, launch, and testing. Make incremental changes and verify each major milestone. Before overwriting existing files, inspect them and preserve important work.

Do not modify the installed Spotify application, its account data, or its protected binaries. Do not expose credentials, API keys, cookies, or personal account data.

## Verification Gates

1. Environment: tools and MCP connectivity verified or missing dependencies documented.
2. Evidence: platform, artifacts, screens and observable behaviors documented.
3. Implementation: primary screens and core interactions implemented.
4. Build: real production build completes successfully.
5. Runtime: application launches and primary workflows are tested.
6. Fidelity: screens/interactions are compared against available evidence and discrepancies repeated.
7. Delivery: launch instructions work, test results and limitations are documented.

Never mark a gate as passed without evidence.

## Windows Build and Recovery

Use the project's actual package manager and scripts. Inspect `package.json` before Node scripts and prefer the package manager matching the lockfile. Inspect native project files and installed SDKs before selecting a native build.

When a command fails: capture the exact error and exit code; classify environment/dependency/configuration/source/runtime; inspect logs; apply a minimal correction; rerun the command and affected tests. Do not repeatedly reinstall dependencies without evidence.

If MCP is unavailable, diagnose registration, startup, dependencies and active Codex session before continuing independent tasks.

## Required Documentation

Maintain project documentation in the `ROQUEFITY` Obsidian vault. Use the canonical engineering notes and `ROQUEFITY/00 - Inicio/Mapa da documentacao.md`; preserve versions, commands, evidence, decisions, tests, failures, fixes and unresolved limitations there. Do not recreate the former `docs/environment.md`, `docs/reverse-engineering.md`, `docs/target-specification.md` or `docs/test-results.md` files outside the vault.

## Definition of Done

The application must build successfully, launch on Windows, implement primary navigation/workflows, perform actual playback where claimed, preserve required state, pass tests, have primary interactions tested at runtime, be compared with available evidence and include reproducible commands.

Report every unverified feature honestly. Do not claim perfect fidelity or 100% success without comprehensive evidence.

## Final Output

Provide source, build artifacts, exact launch commands, test results, verified features, visual comparison results and remaining limitations. Start with environment discovery and continue through the complete implementation and validation workflow.

---

## Governança de Frontend, Design System e QA Visual

Toda alteração em HTML, CSS, layout, componentes interativos, temas ou visualizador de áudio neste repositório deve obedecer à cadeia documental de direção e aos contratos verificáveis abaixo (localizados na raiz de `roquefity-pc`):

1. **Roteamento de Skills e Autoridade:** [SKILL_ROUTING.md](./SKILL_ROUTING.md) — define `ui-ux-pro-max` como autoridade única de direção visual, combinada a `frontend-design`, `design-md` e `ecc-e2e-testing`, sem frameworks ou bundlers extras.
2. **Auditoria de Baseline e Cognição do Produto:** [AUDIT.md](./AUDIT.md), [PAGE_BRIEF.md](./PAGE_BRIEF.md) e [DIRECTION.md](./DIRECTION.md) — registram a direção escolhida (**`Obsidian Acoustic Console`**), hierarquia visual por tela e defeitos de baseline que não podem regredir.
3. **Design System e Tokens:** [DESIGN.md](./DESIGN.md) — fonte normativa de cores semânticas (`--black`, `--base`, `--raised`, `--highlight`, `--soft`, `--line`, `--text`, `--subtext`, `--muted`, `--brand`, `--veu*`, `--sombra-*`), escalas de capa (`40 / 48 / 56 / 176–192 / ≤ 280px / 68%` disco), botões, motion (`--motion-fast: 150ms`, `--motion-panel: 180ms`, GPU-only) e compatibilidade obrigatória nos **12 temas** (9 escuros + 3 claros: `hazy`, `paper`, `mint`).
4. **Contrato Verificável e Gates de Aceitação:** [FRONTEND_CONTRACT.md](./FRONTEND_CONTRACT.md) — trava os limiares objetivos (`0` botões `outset`/`rgb(107,107,107)`, capas de grade/carrossel `<= 220px`, hero `<= 280px`, `.topbar` em 1 linha com `|Δcy| <= 2px` e `min(y) >= 0`, furo do vinil coaxial `|Δx|,|Δy| <= 1.5px`, espectro radial simétrico C1-contínuo sem degrau às 5h, `#vtr-visual-ajustes` sem sobreposição, `docOverflow === 0` em `1440 / 1280 / 820 / 390` e suporte a `prefers-reduced-motion: reduce`).
5. **Guardas Automatizados Obrigatórios antes de Fechar Qualquer Mudança Visual:**
   - `node --test test/as-regras-nao-se-repetem.test.js` (contagem consciente de regras em `styles.css`).
   - `node --test test/css-na-media-certa.test.js` (controle de `@media` e alvos de toque fora de media estreita).
   - `node --test test/motion-performance.test.js` (zero `infinite`, zero `backdrop-filter`, zero `will-change`, zero `transition: all`, `@keyframes` somente em `transform`/`opacity`).
   - `node --test test/o-recorte-cabe-no-aro.test.js` (encaixe do `clip-path` no `.vitrine-capa-aro` e dois modos de disco `capa`/`redondo`).
   - `node --test test/sw.test.js` (sincronia entre `index.html`, imports ESM e pre-cache `sw.js`).
   - Suite completa `npm test` + auditoria `sondas/a-auditoria-de-alinhamento.py` + evidência Playwright multi-viewport (`1440×900`, `1280×800`, `820×900`, `390×844`).
