"""O `#2651` — *os artistas COM capa, *e o «Mix de \<artista\>».*

=============================================================================
O QUE A `#2650` MOSTROU — *e o erro que explica o `null`*
=============================================================================
    `artistasMaisOuvidos(historico)` devolve:
        ** `{ nome, chave, contagem, ultimaVez }` **
    *— *e **nao** tem `exemplo`, *nem `creator`, *nem **capa**.*

***E o meu codigo fazia `.map((a) => a.exemplo)`** *— *o `exemplo` **nao existe**
*— *logo o `.filter((x) => x && x.name)` **rejeitou tudo** *— *e a seccao deu `null`.*

> ### ***"E o `null` **esteve certo** *— *nao desenhar seccao vazia e' o que eu quis.
> ### *Mas o **motivo** nao era «nao ha' artistas» *— *era eu **nao ter lido** o que
> ### a funcao devolve. *A `#107` outra vez, *e a **quarta** nesta sessao."***

=============================================================================
A CORRECCAO — *a capa esta' no HISTORICO, *que e' a fonte*
=============================================================================
***Nao invento imagem.*** *O historico tem as **faixas** *— *e cada faixa tem
`artworkUrl` e `creator`. *Logo:*

    ** para cada artista, *procuro no historico a faixa **mais recente** dele**
    ** e uso essa faixa como o **exemplo** *— *com capa, *`artworkUrl`, *`creator`
    ** e o `name` do cartao passa a ser o **artista***
    ** e o `creator` passa a ser a **contagem honesta**: *«`7` faixas»*

=============================================================================
E O «MIX DE <ARTISTA>» — *a familia (4) do modelo*
=============================================================================
*O Spotify chama «Mix de X» e serve **uma playlist** (`#2633`: `112` links
`/playlist/`).*

***E o `#2649` mediu: *o `/api/music-search` aceita `q`** *— *logo posso pedir
**mais faixas daquele artista**.*

    ** o artista ** ... *o **no `1`** do historico*
    ** a secção ** ... *«Mix de `<nome>`»* *— *e o titulo diz **exactamente**
                        o que ela e': *faixas **daquele** artista
    ** a fonte ** ..... *`/api/music-search?q=<nome>&limit=12`*

> ### ***"E o `#2649`: *e eu **nao** faco «Radio de X»*** *— *o `radio-browser`
> ### so' tem `/json/stations/topclick/`, *que da' as radios **mais clicadas do
> ### mundo**, *sem filtro por artista. *Chamar-lhe «Radio de BK» a uma radio que
> ### nao tem nada a ver com o BK seria **mentir no titulo**."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
    ** 1. ** *reescreve o `(2)` — os artistas — *com a capa vinda do historico*
    ** 2. ** *acrescenta uma funcao `mixDoArtista(nome)`* *— *assincrona, *que
              busca e monta a seccao
    ** 3. ** *e chama-a **no fim** das seccoes sincronas* *— *sem bloquear a home
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(RAIZ, "src", "app.js")

print("=" * 100, flush=True)
print("  O `#2651` — *os artistas com capa, *e o «Mix de <artista>»*", flush=True)
print("=" * 100, flush=True)

js = io.open(APP, encoding="utf-8").read()
print(f"\n  o `app.js`: {len(js)} caracteres", flush=True)

# ===========================================================================
# 1. O `(2)` — *os artistas, *com a capa do historico*
# ===========================================================================
ANTES_2 = """  // ***2. Seus artistas mais ouvidos*** *— *e aqui o cartao e' o **artista**,
  // *entao so' entra se tiver nome E uma capa *(*a capa vem da faixa que o
  // representa*).
  const artistas = artistasMaisOuvidos(historico, { limite: 8 })
    .map((a) => a.exemplo)
    .filter((x) => x && x.name)
    .map((x) => ({ ...x, name: x.creator ?? x.name, type: "artists" }));
  secoes.push(montarSecaoDaHome("Seus artistas mais ouvidos", "Do seu histórico", artistas));"""

NOVO_2 = """  // ***2. Seus artistas mais ouvidos*** *— *o `#2651`: *e o `#2650` corrigiu-me.*
  //
  // ***O que o `artistasMaisOuvidos` devolve:*** *`{ nome, chave, contagem,
  // ultimaVez }`* *— *e **nao** tem `exemplo`, *nem **capa**. *O meu codigo
  // fazia `.map((a) => a.exemplo)` *e o filtro rejeitava **tudo** *— *e a seccao
  // dava `null`. *O `null` esteve **certo** *(*seccao vazia nao se desenha*)*
  // *mas por um motivo que eu **nao tinha lido**.
  //
  // ***E a capa esta' no HISTORICO*** *— *que e' a **mesma** fonte. *Nao invento
  // imagem: *procuro, *para cada artista, *a faixa mais recente dele *— *e uso-a
  // como o **exemplo**, *com `artworkUrl`, *`creator` e o **nome do artista**.
  const artistas = artistasMaisOuvidos(historico, { limite: 8 }).map((a) => {
    // ***a faixa que representa este artista*** *— *a **primeira** do historico,
    // *que ja' vem ordenado do mais recente para o mais antigo.
    const alvo = a.chave;
    const faixa = historico.find((f) => {
      const nomes = Array.isArray(f?.artistNames) && f.artistNames.length
        ? f.artistNames : [f?.creator];
      return nomes.some((n) => String(n ?? "").trim().toLowerCase() === alvo);
    });
    if (!faixa) return null;
    return {
      ...faixa,
      id: `artista:${a.chave}`,
      type: "artists",
      name: a.nome,
      creator: `${a.contagem} ${a.contagem === 1 ? "faixa" : "faixas"}`,
    };
  }).filter(Boolean);
  secoes.push(montarSecaoDaHome("Seus artistas mais ouvidos", "Do seu histórico", artistas));

  // ***5. Mix de <artista>*** *— *a familia **(4)** do modelo do Spotify
  // (`#2631`/`#2633`): *«**Mix de** Damian Marley», *«**Rádio de** Filipe Ret».
  //
  // ***E o `#2649` mediu a fonte:*** *o `/api/music-search` aceita `q` *— *logo
  // peco **mais faixas daquele artista**. *E o titulo diz **exactamente** o que
  // a seccao e': *faixas **daquele** artista.
  //
  // > ### ***"E **nao** faco «Radio de X»: *o `radio-browser` so' tem
  // > ### `/json/stations/topclick/`, *que da' as radios **mais clicadas do
  // > ### mundo**, *sem filtro por artista — *chamar-lhe «Radio de BK» a uma
  // > ### radio que nao e' do BK seria **mentir no titulo**."***
  const primeiroArtista = artistasMaisOuvidos(historico, { limite: 1 })[0];
  if (primeiroArtista?.nome) void montarOMixDoArtista(alvo, primeiroArtista.nome);"""

n2 = js.count(ANTES_2)
print(f"\n  === 1. a seccao dos artistas ===", flush=True)
print(f"     ocorrencias: ** {n2} **", flush=True)
if n2 == 1:
    js = js.replace(ANTES_2, NOVO_2)
    print("     - a capa passa a vir do **historico**, *e o nome e' o **artista**", flush=True)
    print("     - e a chamada ao **«Mix de X»** entrou", flush=True)

# ===========================================================================
# 2. A FUNCAO DO MIX
# ===========================================================================
ANCORA_MIX = "function renderHomeSections() {"
FUNCAO_MIX = '''/**
 * O `#2651` — *«Mix de <artista>»: *a familia **(4)** do modelo do Spotify.*
 *
 * ***E' ASSINCRONA E NAO BLOQUEIA A HOME:*** *a pagina desenha primeiro o que
 * ja' tem *(*a rotacao, *as seccoes do historico*)* *e esta seccao **entra
 * depois**, *quando a busca responder. *Se a busca falhar, *nada acontece *— *a
 * home nao fica esperando por uma seccao a mais.
 *
 * ***E o titulo diz o que ela E':*** *faixas **daquele** artista. *Nao promete
 * recomendacao nenhuma *— *porque eu **nao** observei o algoritmo do Spotify
 * (`#2634`) *e nao vou inventar um.
 */
async function montarOMixDoArtista(alvo, nomeDoArtista) {
  if (!alvo || !nomeDoArtista) return;
  try {
    const resposta = await fetch(
      `/api/music-search?q=${encodeURIComponent(nomeDoArtista)}&limit=12`,
      { headers: { accept: "application/json" } },
    );
    if (!resposta.ok) return;
    const dados = await resposta.json();
    const itens = (dados.items ?? []).filter((x) => x && x.name);
    if (!itens.length) return;
    const secao = montarSecaoDaHome(`Mix de ${nomeDoArtista}`, "Mais deste artista", itens);
    if (secao) alvo.append(secao);
  } catch {
    // ***Silencio de proposito:*** *uma seccao a mais que nao carrega nao pode
    // estragar a home inteira. *E o operador nao precisa de saber que uma busca
    // opcional falhou.
  }
}

'''
n3 = js.count(ANCORA_MIX)
print(f"\n  === 2. a funcao do mix ===", flush=True)
print(f"     a ancora: ** {n3} **", flush=True)
if n3 == 1:
    js = js.replace(ANCORA_MIX, FUNCAO_MIX + ANCORA_MIX, 1)
    print("     - `montarOMixDoArtista` **entrou** antes do `renderHomeSections`", flush=True)

bk = APP + ".antes-do-mix-do-artista"
if not os.path.exists(bk):
    shutil.copy2(APP, bk)
io.open(APP, "w", encoding="utf-8", newline="").write(js)

# ===========================================================================
# A PROVA
# ===========================================================================
depois = io.open(APP, encoding="utf-8").read()
print("\n  === 3. a prova ===", flush=True)
print(f"     `function montarOMixDoArtista`: ......... ** {'function montarOMixDoArtista' in depois} **", flush=True)
print(f"     `Mix de ${nomeDoArtista}`: ............... ** {'Mix de ${nomeDoArtista}' in depois} **", flush=True)
print(f"     a chamada `void montarOMixDoArtista`: ... ** {depois.count('void montarOMixDoArtista')} **", flush=True)
print(f"     o `.map((a) => a.exemplo)` nos artistas:  ** {depois.count('.map((a) => a.exemplo)')} ** *(*tem de ser 0*)", flush=True)
print(f"     e o `/api/music-search?q=`: ............. ** {'/api/music-search?q=' in depois} **", flush=True)
print(f"     e a contagem honesta `faixas`: ......... ** {depois.count('faixas\`')} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a capa vem do HISTORICO *** *— *nao de uma imagem inventada", flush=True)
print("    - e o **titulo do mix diz o que a fonte da'** *— *faixas do artista, *nao «recomendado»", flush=True)
print("    - e **nao** faco «Radio de X» *— *a fonte nao filtra por artista (`#2649`)", flush=True)
print("    - e a busca do mix **nao bloqueia** a home *— *entra depois, *e falha em silencio", flush=True)
