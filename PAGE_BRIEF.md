# PAGE_BRIEF.md — Fase 1: Cognição do Produto e Arquitetura de Telas (`roquefity-pc`)

> Define o que o produto **Roquetify Desktop** é, quem o opera, qual é a hierarquia visual obrigatória em cada superfície e como cada estado de sistema deve se comportar sem cair em clichês de SaaS genérico.

---

## 1. Definição do Produto

- **Produto:** **Roquetify** (`v5.1.0`) — **Console Acústico Desktop & Vitrine de Escuta Imersiva** para descoberta de música pública multi-fonte, biblioteca local/offline, playlists com pastas e visualização espectral sincronizada com letras.
- **Público:** Ouvintes exigentes em desktop Windows (com suporte responsivo para janelas estreitas e uso móvel via `dev:mobile`), que deixam o player aberto por horas enquanto trabalham, alternam rapidamente entre busca, biblioteca e fila, e personalizam temas, equalizador e visualizador sem latência nem poluição visual.
- **Promessa de interface:** **Máxima presença para a arte musical e o controle de áudio; silêncio geométrico para o cromo.** Cada pixel de interface tem função operacional — nada compete com a capa, o título da faixa e o transporte.

---

## 2. Mapa de Telas, Objetivo e Hierarquia (`1º`, `2º`, `3º`)

| Tela / Superfície | Objetivo Principal do Usuário | 1º Foco Visual | 2º Foco Visual | 3º Foco Visual |
| :--- | :--- | :--- | :--- | :--- |
| **Home (`#home-view`)** | Retomar a escuta em 1 clique ou explorar seleções imediatas sem rolagem infinita. | **Topo de acesso rápido** (saudação contextual + grade compacta de atalhos 4×2 no desktop) + **Hero compacto** de destaque (capa ≤ 240–280px, CTA único de reprodução). | **Carrosséis horizontais** (`176–192px` por card) com scroll suave e seções claras (*Suas músicas mais ouvidas*, *Seus artistas*, *Em rotação*). | Ações secundárias sutis (fila, favoritos, menu contextual sob demanda). |
| **Buscar (`#search-view`)** | Encontrar a gravação certa entre múltiplas fontes e tocar ou enfileirar imediatamente. | **Lista de faixas (`.track-row`) visível já na primeira dobra** em `1440×900` e `1280×800`, com capa `48×48`, título, artista, duração tabular e ações alinhadas em grade fixa. | **Resultado principal compacto** (`.hero-result`, altura contida ≤ 220px) + filtros de categoria e toggle de *Busca expandida*. | Links externos de catálogo e histórico de buscas recentes. |
| **Biblioteca (`#library-view`)** | Gerenciar músicas curtidas, downloads offline e playlists/pastas com acesso rápido a filtro e ordenação. | **Cabeçalho de controle unificado** (busca local, filtro offline, ordenação, alternância lista/grade, botão *Nova playlist*). | **Grade de playlists** (`168–192px`) com mosaico de capas e **lista de faixas salvas** com marcas explícitas de estado (`local` sólido vs `nuvem` contorno). | Metadados de contagem, backup e importação. |
| **Playlist / Coleção (`#playlist-view`, `#collection-view`)** | Inspecionar, tocar, reordenar ou limpar uma coleção específica. | **Cabeçalho editorial compacto** (capa quadrada `176–220px`, título legível com `--bloco-tinta`, CTA primário *Tocar* e ações secundárias alinhadas). | **Tabela de faixas** com coluna numérica tabular, miniatura `48×48`, artista, duração e menu contextual limpo. | Edição de nome, compartilhamento/importação e remoção com confirmação explícita. |
| **Fila & Dock de Player (`#player-dock`, `#queue-panel`, `#lyrics-panel`)** | Controlar reprodução contínua a qualquer momento sem perder o contexto da tela ativa. | **Transporte central** (play/pause `44px`, anterior/próximo, barra de progresso com tempo atual/total em `tabular-nums`). | **Identidade da faixa atual** à esquerda (capa `48–56px`, título/artista com elipse limpa e botão de abrir Vitrine). | Ferramentas à direita (letra, fila, equalizador, volume, mini-player) com estado ativo evidente em dois canais (cor + superfície `--highlight`). |
| **Vitrine / Visualizador (`#vitrine`)** | Imersão de escuta em tela cheia com disco/capa, espectro em tempo real e letra sincronizada. | **Conjunto Disco + Coroa Espectral** (`.vitrine-disco` com aro de capa a `68%`, furo central do vinil no eixo exato `|Δx|,|Δy| ≤ 1.5px`, espectro radial simétrico C1-contínuo sem degrau às 5h). | **Coluna de letras sincronizadas** à direita (ou palco centralizado em `.sem-letra`) com bloco ativo realçado e leitura confortável (`line-height: 1.45`). | Barra superior discreta (`Fechar`, ligar visualizador, `Ajustar`), painel `#vtr-visual-ajustes` sem colidir com topo nem transporte, e barra `.vitrine-transporte` desobstruída na base. |
| **Preferências & Configurações (`#source-dialog`)** | Personalizar aparência (12 temas + acento + densidade), fontes de áudio e backup sem perder orientação. | **Navegação clara entre abas** (*Preferências* vs *Configurações*) + **Galeria visual dos 12 temas** com prévia real e crédito de autoria. | **Seletor de destaque/cor** e controles agrupados com respiro de `16px`, altura consistente (`44px`) e zero scrollbar horizontal. | Rodapé de ações colado apenas no último grupo, com foco gerenciado para o primeiro controle útil (nunca outline branco ao redor do `<dialog>`). |

---

## 3. Contrato de Estados do Produto

Cada tela precisa comunicar o estado real do sistema em linguagem direta, ativa e sem texto genérico:

| Estado | Comportamento Obrigatório |
| :--- | :--- |
| **`loading`** | Feedback finito (proibida animação CSS `infinite` por `test/motion-performance.test.js`), mensagem específica do que está carregando (*"Carregando faixas públicas…"*), preservação do espaço estrutural para evitar salto de layout (`CLS ≈ 0`) e controles não travados. |
| **`empty`** | Convite acionável no lugar de tela morta: explica o porquê em 1 frase curta e oferece o CTA direto (ex.: *"Nenhuma faixa salva ainda"* + botão para buscar ou importar playlist). |
| **`error`** | Causa objetiva + caminho de recuperação (tentar novamente, trocar gravação em `#recording-choose` ou alternar fonte), sem pedidos de desculpa vagos nem mensagens técnicas cruas quando houver explicação clara. |
| **`offline`** | Distinção inequívoca entre faixas disponíveis localmente (marca sólida `--local`), faixas em cache (`--nuvem`) e itens indisponíveis offline; filtro `#offline-filter` mantém contraste legível em todos os 12 temas. |
| **`playing`** | Estado sincronizado entre dock, linha ativa na lista, vitrine e botão `aria-pressed`/ícone de pausa; no modo `redondo`, o disco gira com `--disco-voltas` incremental e o visualizador anima a 60fps. |
| **`paused`** | O disco estaciona no estado de repouso sem saltar, o visualizador reduz energia para repouso controlado (sem colapsar para `0px` quebrado), e todos os rótulos acessíveis refletem `"Reproduzir"`. |

---

## 4. Regras Anti-SaaS Genérico (Calibração `frontend-design`)

Para que o Roquetify tenha presença de instrumento de áudio autoral e nunca pareça um painel administrativo gerado por template:

1. **Zero cromos de dashboard genérico:** não adicionar KPIs falsos, badges decorativos coloridos em cada card, rótulos `ALL-CAPS` rastreados acima de cada bloco ou contadores artificiais (`01 / 02 / 03`) onde não existe sequência real.
2. **Zero controles crus de sistema operacional:** nenhum `<button>` visível pode herdar `border: outset` ou fundo cinza padrão do navegador (`rgb(107, 107, 107)`).
3. **Ousadia concentrada em um ponto focal:** a assinatura estética do aplicativo vive na **Vitrine (disco + coroa espectral radial)** e na **precisão das superfícies sob as capas**. Cards da Home, linhas de faixa e controles da topbar permanecem calmos, alinhados e ortogonais (sem capas inclinadas a `-6deg` em repouso).
4. **Capas são protagonistas, nunca paredes:** uma capa em carrossel/grade respeita a janela de leitura (`176–192px`, máximo `220px`); a capa de destaque/hero nunca ultrapassa `280px`; a arte da Vitrine ocupa `68%` do disco.
5. **Copy funcional e direto:** verbos ativos (*Ouvir*, *Fila*, *Ajustar*, *Escolher gravação*, *Preferências*), sem setas `→` ornamentais coladas em texto de botão e sem emojis como ícones estruturais.
