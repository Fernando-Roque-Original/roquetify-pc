# DIRECTION.md — Fase 2: Exploração e Escolha da Direção Visual (`roquefity-pc`)

> Avaliação comparativa de 3 direções visuais distintas para o **Roquetify Desktop** e justificativa técnica e estética da escolha final sob as restrições reais do repositório (12 temas claro/escuro, proibição de `backdrop-filter`, disciplina de 60fps em Electron e referência funcional ao Spotify Desktop).

---

## 1. As 3 Direções Avaliadas

### Opção 1 — `Obsidian Acoustic Console` *(Escolhida)*
- **Conceito:** Um console de áudio de estúdio de alta precisão — superfícies obsidianas em degraus tonais rígidos (`--black` → `--base` → `--raised` → `--highlight`), divisórias cirúrgicas (`--line`), capas editoriais rigorosamente ortogonais com sombra de contato dupla (`--sombra-cartao` / `--sombra-capa`) e **um único ponto focal cinético**: a Vitrine com disco de vinil em proporção áurea (`68%` capa / `32%` coroa) cercado por espectro radial simétrico C1-contínuo derivado da cor de destaque (`--brand`).
- **Tipografia & Ritmo:** `Space Grotesk` para títulos e cabeçalhos (técnico, geométrico, com personalidade acústica) pareada com `Plus Jakarta Sans` para corpo e metadados + `tabular-nums` em toda telemetria temporal e numérica. Espaçamento estrito em múltiplos de `4px / 8px`.
- **Compatibilidade com os 12 temas:** Excelente — depende exclusivamente da hierarquia de contraste entre camadas sólidas e véus semânticos (`--veu*`), funcionando com a mesma nitidez no `dark`, `black`, `ocean`, `wine` e nos três temas claros (`hazy`, `paper`, `mint`), sem `backdrop-filter`.

### Opção 2 — `Editorial Vinyl Press`
- **Conceito:** Estética de revista musical impressa / encarte de vinil — serifas de alto contraste nos títulos, linhas finas (`hairline`), cantos quase retos (`0–2px`), grandes blocos editoriais de capa e espaços negativos amplos à maneira de catálogo de gravadora independente.
- **Prós:** Personalidade cultural marcante em telas de destaque e playlists.
- **Por que foi descartada:**
  1. Conflita com a alta densidade operacional exigida por `AGENTS.md` (busca rápida com faixas acima da dobra, sidebar de pastas, barra de ferramentas compacta e mini-player `464×237`).
  2. Serifas de display e bordas zero perdem legibilidade em rótulos densos de `12–13px` e destoam dos temas portados do Spicetify (`fluent`, `galaxy`, `retroblur`).
  3. Corre alto risco de cair no clichê editorial de jornal (*broadsheet*) apontado na calibração de `frontend-design`.

### Opção 3 — `Minimal Broadcast Deck`
- **Conceito:** Mesa de transmissão minimalista — interface ultra-espartana inspirada em equipamentos modulares (Teenage Engineering / Roon simplificado), reduzindo cores secundárias a neutro absoluto, botões retangulares uniformes e visualizador estritamente técnico (barras finas monocromáticas estilo VU meter).
- **Prós:** Limpeza estrutural extrema e excelente previsibilidade geométrica.
- **Por que foi descartada:**
  1. Subutiliza o diferencial mais valorizado do Roquetify — os **12 temas personalizáveis** e a **Vitrine imersiva** com campo fluido, letras sincronizadas e coroa espectral reativa ao `--brand`.
  2. Em sessões longas de escuta pessoal, a frieza excessiva de um deck técnico reduz o apelo emocional da arte dos álbuns e se afasta da fidelidade ergonômica ao Spotify Desktop estabelecida em `AGENTS.md`.

---

## 2. Matriz Comparativa de Decisão

| Critério | 1. Obsidian Acoustic Console | 2. Editorial Vinyl Press | 3. Minimal Broadcast Deck |
| :--- | :---: | :---: | :---: |
| **Fidelidade espacial ao workspace desktop (`AGENTS.md`)** | **Alta** | Média | Média |
| **Densidade operacional acima da dobra (`1440×900` / `1280×800`)** | **Alta** | Baixa | Alta |
| **Harmonia nos 12 temas (9 escuros + 3 claros)** | **Alta** | Média | Baixa |
| **Protagonismo das capas + Vitrine espectral** | **Alta** | Média | Baixa |
| **Orçamento GPU (0 `backdrop-filter`, 0 `infinite`)** | **Totalmente aderente** | Aderente | Aderente |
| **Passa no teste sem logotipo** | **Sim** | Parcial (parece blog/revista) | Parcial (parece DAW fria) |

---

## 3. Direção Escolhida: `Obsidian Acoustic Console`

### Assinatura Visual (O Teste Sem Logotipo)
Se o logotipo e o nome **Roquetify** forem ocultados em qualquer captura de tela, o aplicativo permanece imediatamente reconhecível pela combinação de quatro traços estruturais:
1. **Arquitetura de chassi em 3 planos sólidos** — moldura externa (`--black`), superfícies operacionais (`--base`) com cantos suaves de `8px` e controles táteis elevados (`--raised` / `--highlight`) sem neblina falsa (`backdrop-filter: none`).
2. **Ordem ortogonal absoluta no catálogo** — capas quadradas sem inclinação permanente em repouso (`0deg`), proporcionais à distância de leitura (`176–192px` em carrossel/grade, `≤ 280px` no hero), com sombras duplas de contato + ambiente que fazem cada capa *assentar* na superfície em vez de flutuar com borrão genérico.
3. **Topbar de linha única com precisão de instrumento** — navegação, busca em cápsula de alto contraste, toggle de busca expandida e ações da conta/preferências no mesmo eixo horizontal (`|Δcy| ≤ 2px`), sem quebras nem botões crus do sistema.
4. **Palco da Vitrine como único ponto de ousadia cinética** — disco circular (`68%` do conjunto `.vitrine-disco`) com furo central rigorosamente coaxial (`|Δx|,|Δy| ≤ 1.5px`) envolvido por coroa espectral radial simétrica C1-contínua, cuja cor nasce do `--brand` do tema ativo com desvio harmônico controlado (`34°`), acompanhada de letras de alto respiro à direita.

### O Que Esta Direção Proíbe Explicitamente
- Capas gigantes de `1132px` ou heros que empurram as faixas da busca para fora da primeira dobra.
- Qualquer elemento nativo com `border: outset` ou cinza de botão padrão do navegador (`rgb(107, 107, 107)`).
- Inclinação decorativa estática (`rotate(-6deg)`) em repouso nos cards de álbum.
- Costura abrupta às 5h no espectro circular ou furo de vinil fora do centro do disco.
- Sobreposição de painéis flutuantes (`#vtr-visual-ajustes`) sobre seus próprios botões de gatilho ou sobre `.vitrine-transporte`.
