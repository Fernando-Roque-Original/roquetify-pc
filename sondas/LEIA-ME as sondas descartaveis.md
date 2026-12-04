# As sondas `_` — o que cada uma responde

**Não são produção.** *O `_` no nome quer dizer «descartável» — foram escritas para responder a UMA pergunta, durante um diagnóstico, e ficam porque **os testes as citam por nome**.*

> ### ***"Um `_` no nome significa «descartável para quem a escreveu hoje» — e não «descartável para quem a lê amanhã».***

**Regra:** *não apagar nenhuma delas sem antes correr `grep -rn "o-nome-dela" test/ sondas/ src/`. Várias são a **prova medida** citada no comentário de um teste que passa.*

---

## As quatro desta ronda (2026-10-26, a serra do anel e da capa)

| sonda | a pergunta que responde | a resposta que deu |
|---|---|---|
| `_o-c4-do-anel-mede-o-que.mjs` | as fatias vazias do `circular\|barras` caem **onde**? | caem no **vão** entre barras — *o critério estava errado, não o anel* |
| `_o-piso-que-nao-desloca.mjs` | o `pisoDoRaio` desloca o `r0` da barra do anel? | **não desloca** — *a barra nasce na linha do squiggle, e isso está certo* |
| `_a-tinta-lateral-do-normal.mjs` | o alfa das colunas da borda **sobe** ou **desce** para dentro? | **sobe** (`110 → 175 → 255`) — *a onda encosta, não é cortada* |
| `_as-fatias-vazias-do-anel.mjs` | quantas fatias de `2,5` graus ficam sem tinta, e em que padrão? | **51**, regulares, **um por barra** — *os vãos do `barSpace 0.30`, deliberados* |

*As três primeiras respondem «não» a uma suspeita minha.* ***É esse o resultado mais frequente de uma sonda bem feita.***

---

## As anteriores, ainda citadas

| sonda | citada em |
|---|---|
| `_a-ponta-redonda-mede-quanto.mjs` | *a medição do `lineCap: 'round'` — `length + lineWidth`* |
| `_a-sensibilidade-sem-musica.mjs` | `test/a-sensibilidade-mexe-no-desenho.test.js:12` |
| `_o-que-o-teste-ve.mjs` | *o que um teste consegue distinguir de um desenho* |

---

## Ligações

- [[A sonda que acusava o desenho - quatro defeitos meus e um teste que provou o contrario - 2026-10-26]]
- [[As cinco sondas que mediram a coisa errada - 2026-10-21]]
