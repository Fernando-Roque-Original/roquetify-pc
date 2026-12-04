"""O `#2620` — *so' a marca que MUDOU anima.*

=============================================================================
O BUG, *AGORA MEDIDO (`#2618`)*
=============================================================================
***A observacao — *o que faltava, *porque o relatorio so' tinha a leitura:***

    ** passo 4 ** *(*sem clicar em nada*)* ... `jaVisto: ** true **` *— *o no' **sobreviveu** ✅
    ** passo 6 ** *(*depois de clicar na `Nova playlist`*)*
        *— *a marca da `Piratas Ninjas…` *— *que **nao tem nada a ver** com o clique —
        *da' *** `jaVisto: ** false **` *** *— *logo **foi destruida e recriada**

***E o instrumento e' o que prova:*** *um `dataset` que eu ponho na marca.
*Se o no' **sobrevivesse**, *o `jaVisto` continuava `true`. *Deu `false` *— *logo
o no' e' **novo** *— *e o `marca-entra` **volta a correr**.*

> ### ***"E o relatorio **tinha razao**, *e ele qualificou-o bem: *«e' leitura de
> ### codigo, *nao observacao». *Agora **e'** observacao — *e a leitura dele
> ### estava **certa**."***

=============================================================================
A CORRECCAO — *a via (a), *a mais segura*
=============================================================================
    ** a lista continua a ser reconstruida *** *— *o que ja' esta' provado que funciona*
    ** e o que muda e' QUEM leva a animacao ***
        *— *o `desenhar…` recebe o **id da playlist que mudou**
        *— *e so' a marca **dessa** linha leva a classe `.seletor-marca--nova`
        *— *as outras nao a levam, *e **nao animam**

***E a animacao sai da regra base da `.seletor-marca`** *— *senao TODAS a levam.
*Passa para `.seletor-marca--nova`.

> ### ***"E a `#176`: *a estrutura ja' funciona; *o que estava errado era o
> ### **alcance** de uma regra. *Corrige-se o alcance, *nao a estrutura."***
>
> ### ***"E a via (b) *(*nao reconstruir a lista*)* fica de fora: *mexe na forma
> ### de desenhar, *e isso ja' me custou **duas** regressoes nesta sessao."***
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(RAIZ, "src", "app.js")
CSS = os.path.join(RAIZ, "styles.css")

print("=" * 100, flush=True)
print("  O `#2620` — *so' a marca que mudou anima*", flush=True)
print("=" * 100, flush=True)

js = io.open(APP, encoding="utf-8").read()
print(f"\n  o `app.js`: {len(js)} caracteres", flush=True)

# ===========================================================================
# 1. A ASSINATURA — *ganha o `idQueMudou`*
# ===========================================================================
ANTES_SIG = "function desenharOSeletorDePlaylists(filtro = \"\") {"
NOVO_SIG = """// ***O `#2620` — *e o `idQueMudou` limita a animacao a UMA linha.***
//
// ***MEDIDO (`#2618`):** *clicar numa linha reconstroi a lista inteira, *e a
// marca de **outra** linha *— *que nada tem a ver com o clique — *e' destruida
// e recriada, *e o `marca-entra` **volta a correr**. *O instrumento: *um
// `dataset` na marca; *se o no' sobrevivesse, *o `jaVisto` continuaria `true`.
// *Deu `false`.*
//
// > ### ***"E a cura e' o **alcance** de uma regra, *nao a estrutura:*** *a
// > ### lista continua a ser reconstruida *(*ja' provado que funciona*)* *e so'
// > ### a marca da linha que mudou leva a classe que anima."***
function desenharOSeletorDePlaylists(filtro = "", idQueMudou = null) {"""
n1 = js.count(ANTES_SIG)
print(f"\n  === 1. a assinatura ===", flush=True)
print(f"     ocorrencias: ** {n1} **", flush=True)
if n1 == 1:
    js = js.replace(ANTES_SIG, NOVO_SIG)
    print("     - ganhou `idQueMudou = null`", flush=True)

# ===========================================================================
# 2. A CLASSE — *so' na linha que mudou*
# ===========================================================================
ANTES_MARCA = """    if (jaTem) {
      const marca = document.createElement("span");
      marca.className = "seletor-marca";"""
NOVO_MARCA = """    if (jaTem) {
      const marca = document.createElement("span");
      // ***O `#2620`: *a classe que **anima** so' vai na linha que MUDOU.***
      // *As outras ficam com `.seletor-marca` *— *sem `animation` — *e por isso
      // nao pulsam quando o utilizador clica **noutra** linha.
      marca.className = lista.id === idQueMudou
        ? "seletor-marca seletor-marca--nova"
        : "seletor-marca";"""
n2 = js.count(ANTES_MARCA)
print(f"\n  === 2. a marca ===", flush=True)
print(f"     ocorrencias: ** {n2} **", flush=True)
if n2 == 1:
    js = js.replace(ANTES_MARCA, NOVO_MARCA)
    print("     - a classe `--nova` so' na linha que mudou", flush=True)

# ===========================================================================
# 3. A CHAMADA — *passa o id*
# ===========================================================================
ANTES_CALL = """      const posicao = Array.prototype.indexOf.call(seletorLista.children, botao);
      desenharOSeletorDePlaylists(seletorBusca ? seletorBusca.value : "");"""
NOVO_CALL = """      const posicao = Array.prototype.indexOf.call(seletorLista.children, botao);
      // ***O `#2620`: *o id vai junto* *— *e' o que limita a animacao a esta linha.
      desenharOSeletorDePlaylists(seletorBusca ? seletorBusca.value : "", lista.id);"""
n3 = js.count(ANTES_CALL)
print(f"\n  === 3. a chamada do clique ===", flush=True)
print(f"     ocorrencias: ** {n3} **", flush=True)
if n3 == 1:
    js = js.replace(ANTES_CALL, NOVO_CALL)
    print("     - passa `lista.id`", flush=True)

bk = APP + ".antes-da-marca-que-pulsa"
if not os.path.exists(bk):
    shutil.copy2(APP, bk)
    print(f"\n  copia: `{os.path.basename(bk)}`", flush=True)
io.open(APP, "w", encoding="utf-8", newline="").write(js)

# ===========================================================================
# 4. E A ANIMACAO SAI DA REGRA BASE
# ===========================================================================
c = io.open(CSS, encoding="utf-8").read()
ANTES_CSS = """.seletor-marca {
  flex: none; color: var(--brand); font-size: .85rem;
  animation: marca-entra var(--motion-fast) var(--motion-ease) forwards;
}"""
NOVO_CSS = """/* ***O `#2620`: *e a animacao SAI da regra base.***
 *
 * ***Antes, TODA a `.seletor-marca` animava*** *— *e como a lista e'
 * reconstruida a cada clique, *as marcas **alheias** pulsavam tambem.
 * *MEDIDO (`#2618`): *clicar na `Nova playlist` recriava a marca da
 * `Piratas Ninjas…` *— *e o `marca-entra` voltava a correr nela.
 *
 * ***Agora so' a classe `--nova` anima*** *— *e ela so' vai na **linha que
 * mudou** (`desenharOSeletorDePlaylists(filtro, idQueMudou)`).
 */
.seletor-marca {
  flex: none; color: var(--brand); font-size: .85rem;
}
.seletor-marca--nova {
  animation: marca-entra var(--motion-fast) var(--motion-ease) forwards;
}"""
n4 = c.count(ANTES_CSS)
print(f"\n  === 4. a regra da marca ===", flush=True)
print(f"     ocorrencias: ** {n4} **", flush=True)
if n4 == 1:
    c = c.replace(ANTES_CSS, NOVO_CSS)
    # ***e o `reduce` tem de cobrir as DUAS***
    c = c.replace(
        "  .seletor-marca { animation: none; }",
        "  .seletor-marca, .seletor-marca--nova { animation: none; }",
    )
    io.open(CSS, "w", encoding="utf-8", newline="").write(c)
    print("     - a `animation` so' em **`--nova`**", flush=True)
    print("     - e o `reduce` cobre as duas", flush=True)

# ===========================================================================
# 5. A PROVA
# ===========================================================================
depois = io.open(APP, encoding="utf-8").read()
lido = io.open(CSS, encoding="utf-8").read()
limpo = re.sub(r"/\*[\s\S]*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), lido)

print("\n  === 5. a prova ===", flush=True)
print(f"     `idQueMudou = null` na assinatura: ** {'function desenharOSeletorDePlaylists(filtro = \"\", idQueMudou = null)' in depois} **", flush=True)
print(f"     a classe condicional: ............. ** {'lista.id === idQueMudou' in depois} **", flush=True)
print(f"     a chamada passa `lista.id`: ....... ** {depois.count(chr(44) + ' lista.id)')} **", flush=True)
print(f"     a base SEM `animation`: ........... ** {'.seletor-marca {\\n  flex: none; color: var(--brand); font-size: .85rem;\\n}' in lido} **", flush=True)
print(f"     e a `--nova` COM animacao: ........ ** {'.seletor-marca--nova' in lido} **", flush=True)
print(f"     o `reduce` cobre as duas: ......... ** {'.seletor-marca, .seletor-marca--nova' in lido} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a lista continua a ser reconstruida *** *— *nao mexi na forma de desenhar", flush=True)
print("    - e o `animation` **saiu** da regra base *— *era ela que fazia pulsar todas", flush=True)
print("    - e a classe `--nova` so' vai na linha cujo `id` bate", flush=True)
print("    - e o `reduce` continua a cobrir **as duas** classes", flush=True)
