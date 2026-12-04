# Sondas — os scripts de medição

## Estado atual — Electron em execução real, download em arquivo, 20/10/2026

**703/703 testes Node.** Duas frentes fechadas nesta rodada, e a segunda só apareceu porque o Electron foi **instalado e executado** pela primeira vez.

### O bug que 703 testes não pegaram

```
Unable to load preload script: electron\preload.mjs
SyntaxError: Cannot use import statement outside a module
```

Com `sandbox: true`, o preload **não** é carregado como ES module — roda como script clássico. O `import` falhava, o script não executava, e **`window.roquetifyDesktop` nunca existia**. Tudo que passa pela ponte estava morto, incluindo o `setMiniPlayer`, que já existia antes.

`node --test` roda em Node puro, onde `.mjs` **é** ES module e `import` funciona. **Teste unitário não alcança o runtime.**

**Correção:** `preload.mjs` → `preload.cjs` com `require`. `sandbox: false` foi descartado — entregaria acesso a Node no renderer.

- `node sondas/electron-ponte.mjs` — **6/6**: a ponte existe no renderer com os três flags intactos.
- `node sondas/electron-download.mjs` — **5 arquivos gravados no disco**, com as guardas provadas:

| Entrada | Arquivo gravado |
|---|---|
| `Froid` / `Fran's Cafe` | `Froid - Fran-s-Cafe [ytAAA111].m4a` |
| mesma faixa de novo | `... (2).m4a` — **não sobrescreveu** |
| `../../../Windows` / `..\..\autoexec` | `Windows - autoexec [etcpasswd].mp3` — **travessia neutralizada** |
| `A\0B` / `C\x1fD` | `A-B - C-D [x].m4a` — **controle removido** |
| `CON` / `NUL` | `CON-faixa - NUL-faixa [x].m4a` — **reservados do Windows** |
| título vazio | *(recusado)* — motivo devolvido, nada gravado |

Relatórios no cofre: `Electron em execucao real - o bug que 703 testes nao pegaram - 2026-10-20.md` e `ADR-004 - Download em arquivo real vs cache.md`.

### Importação de playlist: SoundCloud e Bandcamp

A cadeia tem **quatro elos**, e dois quebravam em silêncio: `playlist-sync.mjs:17` e `server.mjs:2862` **não passavam `url`**. Sem isso o Bandcamp falharia mesmo com o parser certo — o catálogo dele vive no **subdomínio do artista**.

Correção **condicional**: `url` só vai para o Bandcamp. Mandar sempre quebrou um teste de contrato (`test/playlist-provenance.test.js:24`) que exige o corpo do Spotify como exatamente `{ provider, id }` — e o teste estava certo: **o corpo do POST é fronteira observável**.

Bug de segurança achado pelo teste de cadeia: a validação aceitava `..`. Corrigido nos dois lugares.

### Busca: o apóstrofo foi corrigido; o 1º lugar NÃO

`Fran's Cafe` do Froid saiu de **último** para **2º**. O 1º continua sendo `Café` de `Frans Lourens` — e **três hipóteses de correção reprovaram na medição** antes de qualquer alteração:

| Hipótese | Por que caiu |
|---|---|
| Fuzzy por string | `frans hals` vs `frans cafe` = **0,700**. Não existe limiar sem falso positivo |
| Soltar `doArtista > 0` | Faz o **upload de terceiro** vencer a gravação oficial (`adele hello`) |
| Cobertura total | O impostor **também cobre 2/2** — `frans` no artista dele |

Os dois itens são **textualmente equivalentes**. O que separa é saber que *Froid* é o artista certo — conhecimento externo. Registrado como limite, não como bug.

Medidores: `medir-fuzzy.mjs`, `simular-divisao.mjs`, `medir-divisao.mjs`, `medir-cobertura.mjs`, `medir-ranking-froid.mjs`.

### SoundCloud: 19 s até o primeiro byte

621 segmentos eram baixados **em série** na faixa de 1h43. Paralelizar tudo **quebrou 3 testes de lifecycle** — com serial, abortar no segmento 1 evita os outros 19; com paralelo, já gastou 6 downloads.

**Paralelismo adaptativo:** ≤ 60 segmentos serial (preserva o abort barato), > 60 paralelo com teto 6. Ordem preservada nos dois: cada worker grava **na posição do índice**.

`test/soundcloud-paralelo.test.js` cobre a ordem e o abort.

---

## Checkpoint anterior — restrições de áudio portáteis, v70, 18/10/2026

**596/596 testes Node, recursos v70.** Exportar/reimportar e backup/restauração não apagam mais as restrições de um vídeo escolhido: `partial`, `preview`, `live`, `previewSeconds`, `truncatedAt` e `isLive`. A persistência do player também conserva `isLive: true`. Catálogo sem vídeo continua pendente de resolução, sem herdar prévia antiga como se fosse o áudio resolvido.

- Oito regressões em `test/playback-scope-portability.test.js`, com RED→GREEN no roundtrip e na função real de persistência.
- `validar-offline-browser.mjs` acrescenta seis casos de export/import restrito: propriedades preservadas e download recusado antes de gravar cache. Continua validando WAV completo, recarga offline, Blob, retomada e remoção.
- Seis sondas Chrome passaram em v70: offline, completude, backup, player (24 verificações), sync 130→131 e ocorrências A/B/A. Todas usam fixtures; não são validação de conta Spotify real ou novo EOF remoto.
- FCC–DSH externo ao player: revisão real única concluída pela River/DeepSeek V4.1 Flash, zero ferramentas, perfil isolado com janela declarada 1.048.576 e saída 8.192. Onze testes próprios passaram. Não foi ensaio de entrada com 1Mi nem alteração do modelo global. A nota da rodada v69 abaixo registra o bloqueio anterior, já resolvido com autorização do usuário.

Relatório no cofre: `Entrega - audio restrito portatil River 1Mi e sincronizacao - 2026-10-18.md`. Documentos externos recuperados: `Sincronizacao - duas pastas ROQUEFITY e fontes externas - 2026-10-18.md`. Sem EXE, credenciais e biblioteca reais preservadas.

## Checkpoint anterior — completude persistente, v69, 18/10/2026

**588/588 testes Node, recursos v69.** O contrato `importCompleteness` acompanha provedor/HTTP, gravação, exportação/importação e backup. `unknown`/`partial` não podem substituir uma playlist existente por origem, mesmo se o aviso transitório desaparecer. Legados continuam carregáveis; a visão pública de 100 itens não ganhou contagem total inventada.

- `rtk proxy node sondas/validar-completude-playlist-browser.mjs`: 100 ocorrências sintéticas em Chrome isolado; guarda `unknown`, recarrega, exporta e tenta reimportar o arquivo na mesma origem. Rejeita a substituição, deixa prévia vazia e preserva a biblioteca. Zero pedidos externos/áudio/contas reais. A fixture foi corrigida para esperar `null` da sessão não autenticada do servidor, não `undefined`; não houve correção de produção para esse falso erro inicial da sonda.
- `rtk proxy node sondas/validar-spotify-sync-browser.mjs` e `validar-playlist-occurrences-browser.mjs`: paginação/autorização fictícias e A/B/A, com evidência de completude explícita nas fixtures.
- `rtk proxy node sondas/validar-offline-browser.mjs`: shell/reload e áudio sintético salvo; não é ensaio físico mobile nem EOF de música remota nesta rodada.

Relatório no cofre: `Entrega - completude persistente e colaboracao FCC DSH - 2026-10-18.md`. O worker FCC–DSH tem perfil isolado fora de APP, sete testes próprios e prompt pronto; **envio real pendente**, bloqueado antes da execução. Não confundir o teste nativo `--help` com resposta de um modelo. Nenhum EXE.

## Checkpoint anterior — créditos reordenados, v68

**577/577 testes Node, recursos v68.** A ordem dos intérpretes não descarta mais uma referência com créditos estruturados consistentes; o bônus também é estável entre essas ordens. Nomes inteiros/bandas, fonte contraditória, desconhecidos, covers e edições continuam protegidos. O caminho estruturado preserva participantes explícitos E/And em vez de apagá-los como conectores. Feat. sem evidência completa não foi liberado por palavras soltas.

- `rtk proxy node --test test/structured-credits.test.js`: 14 testes, incluindo corpus de cinco referências de metadados públicos e 25 consultas construídas: 10 positivos e 15 negativos sintéticos, nenhum falso aceite nesse conjunto limitado. Não é precisão geral/acústica.
- `rtk proxy node sondas/validar-creditos-reordenados-publico.mjs`: opt-in de metadados HTTP reais, cinco consultas com ordem invertida, sem baixar áudio. IDs vêm da fixture `test/fixtures/creditos-publicos-20261018.json`; divergência deve ser investigada, não substituída automaticamente.
- `rtk proxy node sondas/validar-colaboracao-player-publico.mjs --creditos-invertidos`: SOLTO com Coyote Beatz, Hot, Djonga no pedido; EOF real em 219,201 s, 2× medido, sem erro/seleção manual. O comando sem opção mantém o crédito original.

Cinco sondas sintéticas em v68 aprovadas: player, escolha, offline, velocidade e busca por trecho. Relatório no cofre: `Entrega - creditos reordenados e corpus de identidade - 2026-10-18.md`. Não gerar EXE.

## Checkpoint anterior — créditos de colaborações, v67

**563/563 testes Node; shell v67.** Créditos estruturados do catálogo YouTube Music podem corroborar o artista principal do metadado fresco somente para o mesmo videoId, mantendo os gates de título/edição/duração e exigindo canal inteiro do intérprete. Não dividir nomes de bandas em artistas por pontuação. O frontend também preserva a velocidade selecionada ao carregar outro áudio.

- `rtk proxy node sondas/validar-colaboracoes-publicas.mjs`: opt-in, metadados públicos de SOLTO (três artistas), Die With A Smile (dupla) e controle Luiz Lins; confere IDs de referência observados em 18/10, duração e caminho do catálogo. Não baixa áudio nem demonstra identidade acústica ou precisão geral.
- `rtk proxy node sondas/validar-colaboracao-player-publico.mjs`: opt-in, áudio público real de SOLTO em Chromium isolado/mudo a 2× até EOF; confere créditos enviados pelo app, ausência de escolha manual e duração. Usa perfil temporário, não a biblioteca do usuário. Não confundir EOF com comprovação acústica da gravação.
- `rtk proxy node --test test/collaboration-identity.test.js`: extração dos intérpretes, corroborar somente o mesmo vídeo, controles negativos, bandas inteiras, canal exato e cancelamento/manual sem alternativa silenciosa.
- `rtk proxy node sondas/validar-velocidade-player-browser.mjs`: WAV sintético; selecionar 1,5× na UI, trocar a faixa e comparar seleção com playbackRate real. RED 1× versus 1,5× antes da correção; GREEN depois.

Medição pública de SOLTO nesta rodada: 219,201 s, EOF real, playbackRate efetivamente medido em 2, sem erro de mídia ou escolha manual salva. A primeira sonda expirou porque definia playbackRate antes da carga, que o navegador restaurava para 1×. A sonda nova escolhe 2× pela UI após carregar e registra o valor real. Não tratar as constantes 2× em sondas históricas como medições da velocidade efetiva.

Guia/resultados e limites no cofre: `Entrega - creditos de colaboracoes e identidade do audio - 2026-10-18.md`. Backups de testes devem usar sufixo `.bak`: `node --test` também descobre `*.test.js` dentro de backups.

## Histórico — integridade por link em 18/10/2026

Complemento de integridade por link: **498/498 testes Node; shell continua v61**, pois a mudança desta continuação está no servidor/adaptador, não nos recursos do frontend. O paginador Spotify recusa contagem ausente/inválida/divergente, total alterado, offset de resposta incompatível, salto de próxima página e snapshot alterado/ausente no início. Erros 409 são sanitizados até a UI, sem fornecer prévia parcial confirmável. Versão final diferente ou ausente não é aceita. Não há limite de tamanho de playlist acrescentado.

`validar-spotify-sync-browser.mjs` agora usa o adaptador real com upstream substituído: 130/131 itens percorrem três páginas cada; salto de página e mudança de snapshot deixam a biblioteca idêntica, sem habilitar confirmação. Conta real continua pendente. Os 490 testes abaixo são a fotografia anterior desta mesma data.

**490/490 testes Node, recursos v61.** Os números anteriores abaixo são históricos. Seis sondas Chromium sintéticas aprovadas: QoL, player, offline, backup, descoberta por trechos e OAuth/sincronização Spotify. O player tem agora **24 verificações**, incluindo ícones SVG, repeat dos três players, continuação do mesmo artista, fonte protegida e recusa de preview em importações fullOnly.

- `rtk proxy node sondas/validar-discovery-browser.mjs`: letra sintética consultada no LRCLIB substituído → busca real por conteúdo → título correto na UI; provedor global ausente gera aviso, sem fallback falso por título. Sem conta real.
- `rtk proxy node sondas/validar-spotify-sync-browser.mjs`: autorização Spotify substituída, cookie HttpOnly real no servidor local e importador fictício. Importa 130 itens e atualiza a mesma lista para 131 com confirmação, sem tokens em localStorage/sessionStorage. Não prova autorização da conta do usuário nem acesso a qualquer playlist pública.
- `rtk proxy node sondas/validar-luiz-lins-publico.mjs`: **opt-in com rede real**, fora da suíte/CI. Resolve alternativa pública independente, valida título e toca silenciosamente em Chromium isolado a 2× até EOF. Medição desta rodada: vídeo t5SEyQ-Lqps, duração 175,021 s, ended=true, sem erro de mídia. Não comprova identidade acústica com o SoundCloud e não decripta a fonte protegida.

As sondas de exportação podem ter `download.path: canceled` no sandbox. A sonda mínima `probe-download-18.mjs`, no workspace Codex, reproduziu até com JSON sintético sem app: 18 bytes recebidos, cancelamento no sandbox, sucesso fora dele. QoL/backup v61 foram então aprovados por execução autorizada fora do sandbox, sem perfil real. Não desativar a segurança do Chrome nem alterar a exportação por esse sintoma.

Capturas novas: `player-soft-desktop.png` (player real com WAV sintético, preset suave e ícones), `qol-soft-desktop.png`. Heap/latências são ensaio local isolado, não RAM do Electron ou desempenho das APIs externas. Nenhum EXE gerado. Entrega, configuração OAuth e pendências no cofre: `Entrega - player fila descoberta e audio Luiz Lins - 2026-10-18.md`.

Estes arquivos **não fazem parte do app**. São as ferramentas de medição usadas
durante as rodadas de correção, guardadas porque o *método* vale mais que o
resultado: quando o mesmo defeito voltar, a sonda que o provou é o caminho mais
curto para prová-lo de novo.

Foram movidos para cá porque estavam soltos na raiz do `APP`, misturados com
`server.mjs`, `index.html` e `styles.css`. Um diretório de produção com 28
scripts de diagnóstico na raiz não diz o que é o quê.

## O que cada família faz

| Prefixo | Serve para |
|---|---|
| `prova-*` / `provar-*` | Demonstrar que um comportamento existe, com número |
| `medir-*` | Ler uma grandeza (bytes, segundos, popularidade) |
| `diagnosticar-*` / `investigar-*` | Encontrar a causa de um sintoma |
| `validar-*` | Percorrer o app de ponta a ponta e conferir o resultado |
| `buscar-*` | Procurar onde uma regra está decidida no código |
| `canario-*` / `varrer-*` / `teto-*` / `derrubar-*` | Sondas de um defeito específico |

## Como são feitas

**`.mjs`** — rodam com `node <arquivo>.mjs` de dentro do `APP`. Importam os
módulos reais ou usam `fetch` cru. Preferir `fetch` cru: importar um interno
cria acoplamento com a estrutura de hoje, e a sonda precisa sobreviver ao
refactor que ela vai motivar.

**`.py`** — Playwright, sempre **Python** (o Node não tem o Playwright
instalado aqui). O padrão é:

```python
from playwright.sync_api import sync_playwright
pw.chromium.launch(
    executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    headless=True)
```

## Três armadilhas que já custaram tempo

1. **A sonda é código, e código erra.** Um `p.wait_for_timeout = None` deixado
   para trás derrubou uma medição inteira com `TypeError: 'NoneType' object is
   not callable`. Antes de culpar o app, releia a sonda.

2. **Um filtro que traz tudo não é um filtro.** Uma varredura que listou *todos*
   os `.exe` da árvore como "novos" estava certa sobre os arquivos e errada
   sobre a pergunta — o defeito era a janela de tempo.

3. **Conte o que importa, não o que é fácil de contar.** Contar "itens com
   marcador de versão" numa lista deu 14 de 55 e parecia uma regressão. O que
   importa é **em que posição ficou o vencedor** — e o vencedor era a versão de
   estúdio nas três buscas. Uma contagem do que é fácil medir não é uma medição
   do que se quer saber.

## Relação com os testes

Nada aqui roda na suíte. As sondas **descobrem**; os testes em `test/`
**fixam**. Quando uma sonda encontra um defeito e a correção estabiliza, a
sonda vira um caso em `test/` — e a sonda original fica aqui, como registro de
como o defeito foi encontrado.

## Novas sondas de integração — 16/10/2026

- `validar-offline-browser.mjs`: Chromium isolado, servidor temporário e WAV sintético; baixa uma faixa, desliga a rede, recarrega pelo service worker, toca via Blob e remove o download. Não usa serviços musicais ou credenciais. Usa Playwright Node do runtime do Codex; `ROQUETIFY_PLAYWRIGHT_MODULE` e `ROQUETIFY_CHROME` permitem informar outros caminhos. Execute `rtk proxy node sondas/validar-offline-browser.mjs` a partir do APP.
- `revisar-qol-cassandra.mjs`: revisão isolada dos módulos offline e LRC, sem shell e sem conversa Web compartilhada. **Não executada:** revisão automática bloqueou o envio de código privado à API externa configurada. Requer autorização explícita para esse envio. Nenhuma revisão gerada pela Cassandra foi validada nesta rodada.

A observação antiga de que não existe Playwright Node nesta máquina não se aplica ao runtime de dependências fornecido pelo Codex, usado pela nova sonda.

## Rodada QoL — 17/10/2026

- `validar-qol-browser.mjs`: valida temas após recarga, importação com prévia antes de gravar, texto hostil sem execução, exportação portátil, token Spotify transitório, cancelamento e acesso às preferências no celular. Usa adaptador remoto fictício; não acessa contas reais. Gera `qol-desktop.png` e `qol-mobile.png` neste diretório.
- `validar-offline-browser.mjs` também confere ajuste de sincronismo salvo e pausa/retomada do acompanhamento das letras.
- `revisar-qol-cassandra.mjs` foi autorizado e executado nesta rodada, em processo isolado, enviando apenas offline-audio.mjs e lyrics.mjs à River configurada. A observação de bloqueio acima é o histórico de 16/10. O resultado e a triagem foram sincronizados no cofre, em `Revisao auxiliar Cassandra - offline e letras - 2026-10-17.md`.

Comandos a partir de APP: `rtk proxy node sondas/validar-qol-browser.mjs` e `rtk proxy node sondas/validar-offline-browser.mjs`. A suíte completa terminou com 408 testes aprovados. Não gerar executável nesta etapa.

## Player, motion e offline — atualização de 17/10/2026

Baseline atual: **434/434 testes Node**, recursos v56. A contagem de 408 acima pertence à entrega QoL anterior.

`rtk proxy node sondas/validar-player-performance.mjs` executa 18 verificações em Chromium isolado: cliques rápidos de próxima, erros atrasados, seek agrupado/arraste, cancelamento, eventos inativos, embeds atrasados, recuperação de scripts, fonte correta, volume inválido, controles móveis em 320/390 px e reduced-motion. Usa WAV local e SDKs simulados, não contas reais.

A sonda também observa 100 trocas locais, latências e contadores CDP após GC. Esses números **não representam RAM total do Electron nem latência de provedores reais**, e não há benchmark anterior comparável. Gera `player-320.png` e `player-390.png`.

Continuar executando as sondas QoL e offline acima junto da suíte. Os testes de ciclo SoundCloud em `test/soundcloud-lifecycle.test.js` usam HTTP local real com upstream substituído; recusam segmentos ausentes em vez de armazenar áudio incompleto.

Plano de arquitetura/migração no cofre: `Estabilidade do player motion e arquitetura multiplataforma - 2026-10-17.md`. Não trocar a origem desktop nem apagar caches para testar. Electron ainda usa porta aleatória; a migração deve ser planejada antes do EXE definitivo.

## Identidade musical e cor personalizada — 17/10/2026

Estado mais recente: **444/444 testes Node, recursos v57**. Os 434/v56 acima são a rodada anterior. Relatório canônico no cofre: `Identidade musical e personalizacao - rodada Cassandra local - 2026-10-17.md`.

`validar-qol-browser.mjs` agora também valida a cor personalizada após reload, mudança de densidade sem perda da cor, rejeição de cor escura com preservação da preferência e reset sem apagar a biblioteca. Aguarda o fim da animação antes das capturas para não confundir o primeiro quadro translúcido com defeito de composição; confere opacidade final 1, fundo opaco e estado modal.

As três sondas de navegador foram repetidas com sucesso: QoL, player (18 verificações) e offline (WAV sintético, Blob e retomada). Essas provas não substituem reprodução de faixa real até o fim nem importação autenticada de playlist.

Na Cassandra local, `tools/review_music_identity.py` foi limitado a casos sintéticos, sem shell/skills/arquivos privados. A revisão desta rodada não terminou: a sonda mínima de chat retornou HTTP 429, embora GET /models tenha retornado 200. Não confundir com a revisão histórica de offline/letras. Operação e riscos: `Cassandra local - preservacao seguranca e operacao API Web - 2026-10-17.md`, no cofre. Não repetir chamadas em loop para contornar a recusa do provedor.

## Resolvedor e mapa do projeto — rodada posterior de 17/10/2026

Estado corrente: **448/448 testes**, recursos ainda v57. `test/resolver-lifecycle.test.js` acrescenta quatro regressões com HTTP local e upstream fictício: cancelamento de resolução ao desconectar, cache distinguindo versão/artista com ISRC igual, confiança textual honesta e gate aplicado ao caminho ISRC. Não envia credenciais nem consulta faixas reais.

As três sondas Chromium foram repetidas e aprovadas. Guia no cofre: `00 - Inicio/Como ligar o Roquetify.md`. Componentes, fontes e fluxo de dados: `02 - Engenharia/Mapa tecnico do projeto.md` e `00 - Inicio/Mapa do projeto Roquetify.canvas`. Relatório: `Resolvedor - cancelamento cache ISRC e proximos passos - 2026-10-17.md`.

## Inventário e backup portátil — rodada posterior de 17/10/2026

Estado mais recente: **467/467 testes Node, recursos v58**, quatro sondas Chromium aprovadas. As contagens anteriores são históricas.

`rtk proxy node sondas/validar-library-backup-browser.mjs` usa duas origens temporárias e bibliotecas fictícias. Exporta e restaura pela interface; confere prévia sem escrita, confirmação explícita, preservação das credenciais fictícias/cache do destino e da origem fonte, título hostil como texto e layout móvel sem overflow. Não transporta áudio, sessões ou credenciais; não restaura dados reais. Gera `library-backup-mobile.png`. Fecha apenas os processos e servidores próprios.

Os testes novos também cobrem falha de leitura, quota, rollback incompleto, prévia adulterada/imutável, URLs de mídia, dados corrompidos, preservação de ocorrências e falha dos callbacks após commit. A compensação de storage **não é transação multi-tab**: a UI pede fechar outras abas. Backup grande ainda precisa processamento progressivo/worker; não há teto artificial de faixas.

QoL, player (18 verificações) e offline foram repetidos e aprovados em v58. Resultados não provam RAM total do Electron, desempenho de provedores nem áudio real comercial até o fim.

Cassandra local: um probe e uma revisão de cinco casos sintéticos concluíram nesta rodada posterior; sem código privado/shell/skills. O 429 acima pertence à tentativa anterior. REA executou cenário próprio de navegação com captura de acessibilidade; Ghidra não configurado no ambiente do MCP, sem decompilação. Nenhum upstream indisponível da Cassandra foi mesclado.

Continuidade no cofre: `Inventario mestre de repositorios - contribuicoes e prioridades - 2026-10-17.md`, `Entrega - inventario e backup portatil da biblioteca - 2026-10-17.md` e `Revisao Cassandra - criterios de identidade musical - 2026-10-17.md`. Não gerar EXE nesta etapa.
