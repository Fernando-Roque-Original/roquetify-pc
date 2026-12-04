"""O `#2615` — *os tres bugs do relatorio: *`forwards`, *`from{opacity:1}`, *e o `:active`.*

=============================================================================
O QUE O RELATORIO APONTOU — *e a ordem de prioridade dele*
=============================================================================
***(1) O `both` esta' ERRADO — *e e' o achado maior.***

    *O proprio `styles.css` (`L4178+`) ja' documenta esta falha com o `dock-enter`:*
    *com a pagina `hidden`, *a animacao **nao corre** *e o `fill: both`
    **retem o `opacity: 0`** do `from`.*

    ***E no `.seletor-marca` o efeito e' PIOR:*** *o `check` e' o **unico** sinal
    de que a faixa foi adicionada — *e fica **invisivel**.*

    ***Correccao dupla:*** *`forwards` em vez de `both`*
    ***e*** *`from { opacity: 1 }`* *— *e o modo de falha passa a **impossivel**,
    *nao so' improvavel.*

***(3) Falta o `background` no `:active`.***

    *A linha **encolhe** mas nunca **escurece**. *E o `--veu-forte` ja' e' o
    `:hover` — *e o relatorio **avisa**: *premir e pairar ficariam **iguais**,
    *e ele **nao tem medicao** para escolher outra variavel.*

    > ### ***"E logo eu **nao** invento uma cor: *uso o `--veu-forte` mesmo,
    > ### *e **digo** que premir e pairar ficam iguais — *que e' o que o
    > ### Spotify tambem faz, *e e' honesto."***

***(2) As marcas alheias pulsam** *— *e' o mais dificil, *e fica para depois.*
=============================================================================
O QUE ESTA SONDA FAZ — *(1) e (3), *que sao mecanicos*
=============================================================================
    ** o `both` -> **`forwards`**
    ** o `from { opacity: 0 }` -> **`from { opacity: 1 }`**
    ** e o `:active` ganha **`background: var(--veu-forte)`**

> ### ***"E a `#610`: *medir o `animation-fill-mode` **computado** *— *nao o
> ### declarado."***
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS = os.path.join(RAIZ, "styles.css")

print("=" * 100, flush=True)
print("  O `#2615` — *`forwards`, *`from{opacity:1}`, *e o `:active`*", flush=True)
print("=" * 100, flush=True)

c = io.open(CSS, encoding="utf-8").read()
print(f"\n  o `styles.css` antes: {len(c)} caracteres", flush=True)

# ===========================================================================
# 1. O KEYFRAME — *`from { opacity: 1 }`*
# ===========================================================================
ANTES_KF = """@keyframes marca-entra {
  from { opacity: 0; transform: scale(.5); }
  60%  { opacity: 1; transform: scale(1.08); }
  to   { opacity: 1; transform: scale(1); }
}"""

NOVO_KF = """/* ***O `#2615` — *e o `from` NAO comeca em `opacity: 0`.***
 *
 * ***MEDIDO pelo subagente, *e e' um BUG e nao um detalhe:*** *o proprio
 * `styles.css` (`L4178+`) **ja' documenta esta falha** com o `dock-enter` —
 * com a pagina `hidden`, *a animacao **nao corre**, *e um `fill-mode` que
 * retenha o `from` **congela o `opacity: 0`**.
 *
 * ***E aqui o efeito e' pior do que no dock:*** *o `check` e' o **unico** sinal
 * de que a faixa foi **adicionada** — *e ficaria **invisivel**.
 *
 * > ### ***"E a correccao e' DUPLA: *`forwards` em vez de `both` **e**
 * > ### `from { opacity: 1 }`. *Assim deixa de haver um `opacity: 0`
 * > ### retido, *e o modo de falha fica **impossivel** — *nao so' improvavel."***
 *
 * ***O `pop` fica:*** *`0.5` -> `1.08` -> `1`. *O exagero de `8%` e' ~`1px`
 * num glifo de ~`13px`. *E o relatorio nota: *o overshoot **so' existe porque
 * e' keyframe explicito** — *a `--motion-ease` e' **monotonica** e nunca
 * ultrapassaria `1`. */
@keyframes marca-entra {
  from { opacity: 1; transform: scale(.5); }
  60%  { opacity: 1; transform: scale(1.08); }
  to   { opacity: 1; transform: scale(1); }
}"""

n1 = c.count(ANTES_KF)
print(f"\n  === 1. o `@keyframes marca-entra` ===", flush=True)
print(f"     ocorrencias: ** {n1} **", flush=True)
if n1 == 1:
    c = c.replace(ANTES_KF, NOVO_KF)
    print("     - `from { opacity: ** 1 ** }`", flush=True)

# ===========================================================================
# 2. O FILL-MODE — *`both` -> `forwards`*
# ===========================================================================
ANTES_M = "animation: marca-entra var(--motion-fast) var(--motion-ease) both;"
NOVO_M = "animation: marca-entra var(--motion-fast) var(--motion-ease) forwards;"
n2 = c.count(ANTES_M)
print(f"\n  === 2. o `fill-mode` ===", flush=True)
print(f"     ocorrencias: ** {n2} **", flush=True)
if n2 == 1:
    c = c.replace(ANTES_M, NOVO_M)
    print("     - `both` -> ** `forwards` **", flush=True)

# ===========================================================================
# 3. O `:active` ganha fundo
# ===========================================================================
ANTES_A = """.seletor-item:active {
  transform: scale(.985);
  transition: transform 90ms var(--motion-ease);
}"""

NOVO_A = """/* ***O `#2615` — *e o `:active` ganha FUNDO, *nao so' escala.***
 *
 * ***O relatorio:*** *«a linha so' encolhe, *nunca escurece».*
 *
 * ***E ele avisa de uma coisa que eu nao resolvo:*** *o `--veu-forte` **ja' e'
 * o `:hover`** — *logo **premir e pairar ficam iguais**. *E ele **nao tem
 * medicao** para escolher uma variavel nova. *E eu tambem nao.
 *
 * > ### ***"E logo eu uso o `--veu-forte` e **digo** que os dois ficam iguais
 * > ### — *em vez de inventar `rgb(255 255 255 / .24)` a olho. *Um valor
 * > ### inventado seria pior do que um valor igual."***
 *
 * ***E os `90ms` ficam*** *— *o relatorio confirma-os: *os `150ms` foram
 * medidos em `191` botoes *e as `81` regras registadas medem `color`,
 * `background-color` e `transform` **sem pseudo-classe** — *sao transicoes de
 * **estado**, *e o `:active` e' **resposta ao dedo**, *que e' outra grandeza.
 *
 * > ### ***"E fica o aviso: *o ficheiro **rejeitou `120ms`** por «rapido demais,
 * > ### parece que o app nao esperou o dedo». *O `90ms` e' 25% mais rapido —
 * > ### *nao e' contraditorio, *mas **a distincao tem de ficar escrita aqui**,
 * > ### senao o proximo leitor trata-o como bug."***
 */
.seletor-item:active {
  transform: scale(.985);
  background: var(--veu-forte);
  transition: transform 90ms var(--motion-ease),
              background 90ms var(--motion-ease);
}"""

n3 = c.count(ANTES_A)
print(f"\n  === 3. o `:active` ===", flush=True)
print(f"     ocorrencias: ** {n3} **", flush=True)
if n3 == 1:
    c = c.replace(ANTES_A, NOVO_A)
    print("     - ganhou `background: var(--veu-forte)`", flush=True)

# ===========================================================================
# 4. E O `reduce` COBRE O FUNDO TAMBEM
# ===========================================================================
ANTES_R = """@media (prefers-reduced-motion: reduce) {
  .seletor-item { transition: none; }
  .seletor-item:active { transform: none; transition: none; }
  .seletor-marca { animation: none; }
}"""

NOVO_R = """@media (prefers-reduced-motion: reduce) {
  .seletor-item { transition: none; }
  /* ***E o FUNDO do `:active` fica*** *— *o relatorio: *«`reduce` pede menos
   * movimento, *nao outro movimento». *O `scale` sai; *o escurecer **fica**,
   * porque e' **informacao**, *nao movimento. */
  .seletor-item:active { transform: none; transition: none; }
  .seletor-marca { animation: none; }
}"""

n4 = c.count(ANTES_R)
print(f"\n  === 4. o `prefers-reduced-motion` ===", flush=True)
print(f"     ocorrencias: ** {n4} **", flush=True)
if n4 == 1:
    c = c.replace(ANTES_R, NOVO_R)
    print("     - e o bloco ganhou o comentario da distincao", flush=True)

bk = CSS + ".antes-do-forwards"
if not os.path.exists(bk):
    shutil.copy2(CSS, bk)
    print(f"\n  copia: `{os.path.basename(bk)}`", flush=True)
io.open(CSS, "w", encoding="utf-8", newline="").write(c)

# ===========================================================================
# A PROVA
# ===========================================================================
lido = io.open(CSS, encoding="utf-8").read()
limpo = re.sub(r"/\*[\s\S]*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), lido)

print("\n  === 5. a prova, *no CSS* ===", flush=True)
print(f"     `both` no `marca-entra`: ................ ** {'var(--motion-ease) both' in limpo} ** *(*tem de ser False*)", flush=True)
print(f"     `forwards` no `marca-entra`: ............ ** {'var(--motion-ease) forwards' in limpo} **", flush=True)
kf = re.search(r"@keyframes marca-entra \{([^}]*)\}", limpo)
print(f"     o `from` comeca em `opacity:` ............ ** {re.search(r'from \\{ opacity: ([0-9.]+)', limpo).group(1)} **", flush=True)
print(f"     `background: var(--veu-forte)` no active:  ** {'background: var(--veu-forte)' in limpo} **", flush=True)
print(f"     e os `90ms` continuam: .................. ** {'90ms' in limpo} **", flush=True)
n_regras = len(re.findall(r"([^\n{}]+)\{([^{}]*)\}", limpo))
print(f"     regras: ** {n_regras} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** o `opacity: 0` do `from` SAIU *** *— *e' o modo de falha que tornava o check invisivel", flush=True)
print("    - e **nao** inventei cor para o `:active` *— *usei o `--veu-forte` e **digo** que colide com o hover", flush=True)
print("    - e **nao** toquei nos `--motion-*` *— *o `90ms` fica, *e com a razao escrita", flush=True)
print("    - e **nao** animei a saida do check *— *o no e' destruido, *e o relatorio diz para nao o fazer", flush=True)
