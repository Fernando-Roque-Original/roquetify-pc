# Revisão auxiliar Cassandra — 2026-10-16

Análise gerada por modelo; validar cada sugestão com código e testes. Processo isolado, sem shell e sem conversa Web compartilhada.

Revisão estática, sem execução. Não há artefato/runtime para REA nem pergunta nativa específica para Ghidra; não se aplicam. Também não sugiro copiar algoritmos do Liner.

## Defeitos demonstráveis

1. **Chave de cache instável para faixas não-YouTube.**  
   `offlineAudioKey` usa `playbackSource || source || 'audio'` + `id`. Se a origem mudar entre sessões (ex.: `spotify` → `audio`), a mesma faixa gera outra chave e duplica download. Além disso, `videoId` é aceito sem validar 11 caracteres; `explicitVideo` considera qualquer `videoId` truthy, mas a regex só valida `ytmusic:`.  
   **Aceite:** chave determinística por identidade canônica; validar `videoId` com `/^[\w-]{11}$/`; nunca derivar de rótulo de UI.

2. **Bytes completos não são garantidos.**  
   Se a resposta vier `200` sem `content-length` nem `content-range`, `declared` vira `NaN`; a checagem `declared > 0` não roda e um blob truncado pode ser aceito. Também não há tratamento para `200` com `content-range` parcial.  
   **Aceite:** exigir `content-length` ou `content-range` completo; senão rejeitar. Para `206`, validar `bytes 0-(N-1)/N`. Opcional: conferir duração/bytes esperados.

3. **Quota e persistência.**  
   O `catch` de `QuotaExceededError` no `put` é correto, mas não há `navigator.storage.persist()` nem `estimate()`. CacheStorage pode ser removido silenciosamente pelo browser sob pressão. O comentário “o shell nunca deve remover” não é garantia.  
   **Aceite:** solicitar persistência; expor `usage/quota`; nenhum código além de `remove()` apaga `OFFLINE_AUDIO_CACHE`; se houver eviction, `list()`/`usage()` devem refletir a ausência, não mascará-la.

4. **Exclusão/omissão silenciosa em `list` e `usage`.**  
   `list` filtra `metadata` nulo com `filter(Boolean)`; entradas corrompidas ou órfãs somem sem aviso. `usage` então subconta.  
   **Aceite:** reportar entradas órfãs/corrompidas ou pelo menos não somá-las como válidas.

5. **`find`/`remove` com duplicatas.**  
   O fallback por `id` retorna a primeira entrada; `remove` apaga só uma. Se houver duplicatas por chave instável, sobra lixo.  
   **Aceite:** remover todas as correspondências de identidade ou documentar que só a primeira é removida.

6. **`offlineStreamUrl` sem validação de Bandcamp.**  
   `source.slice(9).split(':')` pode gerar `trackId=undefined`.  
   **Aceite:** validar `bandId` e `trackId` antes de montar a URL.

7. **`saved.streamUrl` para URL absoluta vira `offline:${key}`.**  
   Se o player chamar `offlineStreamUrl` nesse metadado, lança erro.  
   **Aceite:** reprodução offline deve usar `read()`/blob, não `offlineStreamUrl`; ou o metadado deve apontar para um resolvedor offline.

## Parser LRC

**Defeitos demonstráveis:**  
- Não aceita `[mm:ss:xx]` (centésimos com dois-pontos) nem vírgula decimal `[mm:ss,xx]`, comuns em LRC.  
- `[offset: 123]` com espaço não é reconhecido.  
- Tags enhanced `<mm:ss.xx>` permanecem no texto.  
- `segundos >= 60` descarta a linha inteira; para `60.5` isso é correto, mas convém testar limites.

**Sugestões:** aceitar variações de offset; normalizar texto removendo tags enhanced; manter clamp em `0` documentado.  
**Aceite:** para uma amostra de LRC com `[offset]`, múltiplos timestamps, `[mm:ss.xx]`, `[mm:ss:xx]`, vírgula decimal e linhas vazias, o parser retorna tempos ordenados, texto limpo e offset aplicado a todas as linhas.

## Próximos passos QoL

- **Importação paginada Spotify/YouTube/Deezer:** cursor/nextPage, deduplicação por ID canônico, backoff em 429/5xx, limite por lote, cancelamento e retomada.  
  **Aceite:** importar N páginas sem duplicar; falha parcial não perde progresso; usuário vê contagem e erros.
- **Temas persistentes:** storage versionado, migração, fallback `prefers-color-scheme`, aplicação antes do primeiro paint.  
  **Aceite:** recarregar mantém tema; tema inválido cai no padrão; sem flash.
- **Spicetify parcial:** manter fallback quando API nativa não existir.  
  **Aceite:** funcionalidades principais operam sem Spicetify; integração não quebra o app.
- **LRCLIB/miniplayer/sleep timer:** cache de letras por faixa, sincronização no miniplayer, fade opcional no timer.  
  **Aceite:** letras não refazem request desnecessário; timer pausa no fim; miniplayer reflete estado.

Resumo: os pontos 1–4 são os mais críticos para “cache explícito sem exclusão silenciosa”. O parser LRC precisa de cobertura de formatos comuns. Importação paginada e temas persistentes devem entrar com critérios de aceite acima.