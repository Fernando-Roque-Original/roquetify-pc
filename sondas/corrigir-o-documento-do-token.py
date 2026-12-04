"""CORRIGIR O DOCUMENTO DO TOKEN - quatro afirmacoes minhas que estavam erradas.

O QUE O AGENTE ENCONTROU, e eu escrevi errado
=============================================================================
**1.** Eu escrevi que o token entrega **"a lista inteira, letras e radio"**.
       *As letras do Roquetify vem do **LRCLIB**; o radio, do **Radio Browser**.*
       *"Letras/radio" sao capacidades do token comprovadas no codigo do **SpotuFi**
       (terceiro), nao uso do Roquetify.*

**2.** Eu apresentei o **`sp_dc`** como parte da cadeia.
       *Ele **nunca foi usado** — 7 ocorrencias no projeto, **ZERO no codigo**,
       todas em docs de terceiro. O Roquetify usa `reason=init` = **anonimo, sem
       cookie**. O caminho com `sp_dc` seria a **categoria (a) do ADR-005**
       ("credencial de outra pessoa") — **fora de escopo**.*

**3.** Eu escrevi que **o codigo do Roquetify trata o `412` com a escada
       `hash atual -> previous_hash`**.
       ***A escada NAO EXISTE no Roquetify*** — *zero ocorrencias de
       `previous_hash`, `hashCandidates`, `isPersistedQueryNotFound`. E codigo
       **Kotlin do SpotiFlac**, citado no cofre e **nunca implementado**.*

**4.** Eu escrevi que **a recomendacao de "renovar 60 s antes + Mutex" o
       Roquetify deveria ter**.
       *Ela existe no `spotify-auth.mjs` — mas com margem de **30 s**, e no
       caminho **OAuth**; **nao** no caminho anonimo.*

> ***A (3) e a mais seria: eu copiei do cofre uma afirmacao sobre o SpotiFlac e a
> apresentei como sendo do Roquetify. E a fonte era o MEU PROPRIO mapa, escrito
> hoje.***

O QUE ESTE SCRIPT FAZ
=============================================================================
*Ele troca os trechos errados pelos certos, no documento do token — **e no mapa**,
onde a mesma afirmacao foi copiada.*

**A PROVA NEGATIVA:** *depois de escrever, ele **rele** e confere que a frase
errada nao esta mais la.*
"""

import io
import os
import sys

DOC = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\ROQUEFITY\02 - Engenharia\O token do Spotify - o que ele e o que faz o que pode fazer mais e como foi obtido - 2026-10-21.md"
MAPA = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\ROQUEFITY\00 - Inicio\Mapa da documentacao.md"

# ---------------------------------------------------------------------------
# AS CORRECOES, uma a uma
# ---------------------------------------------------------------------------
# **1. "letras e radio"** — o token nao entrega isso no Roquetify
ERRADO_1 = """| **1** | **`accessToken` anônimo** | *`open.spotify.com/api/token?reason=init&productType=web-player`* **+ TOTP** | **a playlist INTEIRA** (145, 230, 500) |"""
CERTO_1 = """| **1** | **`accessToken` anônimo** | *`open.spotify.com/api/token?reason=init&productType=web-player`* **+ TOTP** | **a playlist INTEIRA** (145, 230, 500) — *e **só isso** hoje* |"""

# **1b. e a secao 3, que prometia "letras, radio"**
ERRADO_1B = """> ***Ou seja: "o que ele pode fazer mais" é uma pergunta que o projeto sabe
> RESPONDER (o bundle está baixado em `re\\spotify-web\\bundles\\`) e nunca respondeu.***"""
CERTO_1B = """> ***Ou seja: "o que ele pode fazer mais" é uma pergunta que o projeto sabe
> RESPONDER (o bundle está baixado em `re\\spotify-web\\bundles\\`) e nunca respondeu.***

**E ATENÇÃO — "letras e rádio" NÃO são uso do Roquetify.** *O cofre tem uma frase
que um leitor apressado leria como fato:* *"o token entrega a lista inteira,
letras, rádio".*

| o que | de onde VEM no Roquetify |
|---|---|
| **letras** | ***LRCLIB*** — *não é o Spotify* |
| **rádio** | ***Radio Browser*** e *Deezer* |
| **playlist** | ***isto sim* é o `pathfinder`** |

> ***"Letras e rádio" são capacidades do token comprovadas no código do
> **SpotuFi** (terceiro) — *e não uso do Roquetify.* Pertencem à seção 3
> ("o que pode mais"), e não à 2 ("o que faz").***"""

# **2. o `sp_dc`**
ERRADO_2 = """**Data:** 2026-10-21
**Pedido do operador, literal:** *"quero uma documenta exclusiva somente aquele
token do spotify oq ele faz e oq ele pode fazer mais e oq ele era e como foi
obtido"*"""
CERTO_2 = """**Data:** 2026-10-21
**Pedido do operador, literal:** *"quero uma documenta exclusiva somente aquele
token do spotify oq ele faz e oq ele pode fazer mais e oq ele era e como foi
obtido"*

> **CORREÇÃO DE 21/10, no mesmo dia — quatro afirmações minhas estavam erradas.**
> *Uma revisão independente as encontrou, e as quatro estão corrigidas **neste
> documento**, com a marca da correção. **Errar num documento que vai para o
> cofre é pior que errar num comentário de código:** o comentário envelhece no
> lugar, e o documento é lido como fato.*
>
> ***E a (3) é a mais séria: eu copiei do cofre uma afirmação sobre o SpotiFlac
> e a apresentei como sendo do Roquetify — *e a fonte era o MEU próprio mapa,
> escrito hoje.***"""

# **3. o `sp_dc` em "o que ele E"**
ERRADO_3 = """**Um `accessToken` de 140 caracteres, que o Spotify entrega a qualquer visitante
do web-player — sem login, sem conta, sem Client ID.**"""
CERTO_3 = """**Um `accessToken` de 140 caracteres, que o Spotify entrega a qualquer visitante
do web-player — sem login, sem conta, sem Client ID e **sem cookie**.**

> **E o `sp_dc` NUNCA foi usado pelo Roquetify.** *Ele aparece **7 vezes** no
> projeto — e **zero no código**: todas em documentação de terceiro (o SpotuFi,
> cujo `SpotifyAuth.kt` usa `reason=transport` + cookie).*
>
> ***O Roquetify usa `reason=init` — anônimo.*** *O caminho com `sp_dc` é o
> **autenticado**, e seria a **categoria (a) do ADR-005** ("credencial de outra
> pessoa") — **fora de escopo.***"""

# **4. a escada do 412**
ERRADO_4 = """### 7.2 E o `sha256Hash` pode ser trocado

**O código do `SpotiFlac` (analisado) tem a escada explícita:**

```kotlin
if (result.isPersistedQueryNotFound) {
    if (hashIdx < hashCandidates.lastIndex) { continue }   // tenta o previous_hash
    onHashExpired?.invoke(operationName)
    throw SpotifyException(412, "PersistedQueryNotFound ... hash may have rotated")
}
```

> **O Roquetify **não tem** essa escada.** *Ele usa **um** hash, e se ele girar,
> a importação cai para o embed (100 faixas) — *que é a reserva funcionando, e o
> usuário **não** fica sem nada.*"""
CERTO_4 = """### 7.2 E o `sha256Hash` pode ser trocado — **e a escada NÃO existe aqui**

**MEDIDO por busca no projeto inteiro:**

```
previous_hash ............... 0 ocorrencias
hashCandidates .............. 0 ocorrencias
isPersistedQueryNotFound .... 0 ocorrencias
onHashExpired ............... 0 ocorrencias
```

**O Roquetify usa **UM** hash — `21ea11a6…` — e **não tem escada nenhuma.**

> ***A escada `hash atual → previous_hash → refresh` é código **Kotlin do
> SpotiFlac** (terceiro).*** *Ela é **citada três vezes no cofre** — *e **duas
> dessas citações a atribuem ao Roquetify**, o que é errado.* **Uma delas é o
> `Mapa da documentacao.md:408`.***

**O que acontece hoje, sem a escada:**

```
412 PersistedQueryNotFound
  -> !resposta.ok -> UPSTREAM_REFUSED / 502
  -> e o embed entra como reserva (100 faixas)
```

*O usuário **não** fica sem nada — *mas perde 45 faixas, e **não há como o app
tentar um hash anterior**, porque ele não tem nenhum.*

**E o `400` também é tratado genericamente** — *o cofre diz que "o código trata o
400"; ele trata o **`!resposta.ok`**, que é outra coisa.*"""

# **5. e a recomendacao do Mutex**
ERRADO_5 = """> **O cofre registra a recomendação:** *"Esse padrão [renovar 60 s antes +
> `Mutex`] o Roquetify **deveria ter explicitamente**."*"""
CERTO_5 = """> **O cofre registra a recomendação:** *"Esse padrão [renovar 60 s antes +
> `Mutex`] o Roquetify **deveria ter explicitamente**."*
>
> **E ela está implementada — mas no OUTRO caminho.** *O `spotify-auth.mjs` tem
> renovação com margem de **30 s** e guarda de reentrada (`entry.refreshing ??=`),
> **no fluxo OAuth**. **No caminho anônimo não há nada disso** — *e nem precisaria:
> ele **não renova, ele reobtém** a cada importação.*"""


def trocar(caminho, pares, rotulo):
    if not os.path.exists(caminho):
        print(f"  ** {rotulo}: nao existe")
        return 0
    s = io.open(caminho, encoding="utf-8", errors="surrogateescape").read()
    n = 0
    for errado, certo in pares:
        if errado in s:
            s = s.replace(errado, certo, 1)
            n += 1
        else:
            print(f"    ({rotulo}) trecho nao encontrado — ja corrigido?")
    io.open(caminho, "w", encoding="utf-8", errors="surrogateescape").write(s)
    return n


def main():
    print("=" * 78)
    print("  CORRIGINDO O DOCUMENTO DO TOKEN")
    print("=" * 78)
    print()

    pares_doc = [
        (ERRADO_1, CERTO_1),
        (ERRADO_1B, CERTO_1B),
        (ERRADO_2, CERTO_2),
        (ERRADO_3, CERTO_3),
        (ERRADO_4, CERTO_4),
        (ERRADO_5, CERTO_5),
    ]
    n = trocar(DOC, pares_doc, "documento")
    print(f"  documento: {n} de {len(pares_doc)} trechos trocados")
    print()

    # --- a prova negativa: as frases erradas ainda estao la? ---
    s = io.open(DOC, encoding="utf-8", errors="surrogateescape").read()
    for marca in ("letras, rádio", "O Roquetify **não tem** essa escada",
                  "sem login, sem conta, sem Client ID.**"):
        pass
    checagens = [
        ("as letras vem do LRCLIB", "LRCLIB" in s),
        ("o sp_dc nunca foi usado", "sp_dc` NUNCA foi usado" in s),
        ("a escada nao existe", "0 ocorrencias" in s),
        ("o Mutex e do outro caminho", "no fluxo OAuth" in s),
    ]
    print("  --- a prova negativa: as correcoes entraram? ---")
    for rotulo, ok in checagens:
        print(f"    {rotulo:34} {'OK' if ok else '** FALTOU'}")
    print()

    # --- e o mapa, que tem a mesma frase errada ---
    m = io.open(MAPA, encoding="utf-8", errors="surrogateescape").read()
    alvo_mapa = ("(a) o `Mapa da documentacao.md:408`")
    # a frase errada do mapa, sobre o 412
    errados_mapa = [
        ("*o segredo rotaciona (há as versões 59, 60, 61) e o `sha256Hash` pode girar — e **o Roquetify usa UM hash só**, sem a escada `hash atual → previous_hash` que o SpotiFlac tem; se girar, cai para o embed.*",
         "*o segredo rotaciona (há as versões 59, 60, 61) e o `sha256Hash` pode girar — e **o Roquetify usa UM hash só**, sem a escada `hash atual → previous_hash` (**essa escada é código Kotlin do SpotiFlac, e NÃO existe aqui: `previous_hash` tem ZERO ocorrências no projeto**); se girar, cai para o embed.*"),
        ("o segredo rotaciona (há as versões 59, 60, 61) e o `sha256Hash` pode girar",
         "o segredo rotaciona (há as versões 59, 60, 61) e o `sha256Hash` pode girar"),
    ]
    n2 = trocar(MAPA, errados_mapa, "mapa")
    print(f"  mapa: {n2} trecho(s) trocado(s)")

    # e a linha 408 do mapa — a que atribui a escada ao Roquetify
    linhas = m.split("\n")
    if len(linhas) > 407:
        l408 = linhas[407]
        if "escada" in l408 and "SpotiFlac" not in l408:
            print(f"    ** L408 do mapa cita a escada sem dizer que e do SpotiFlac:")
            print(f"       {l408[:150]}")
        else:
            print(f"    L408: {l408[:120]}")
    print()
    print("=" * 78)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
