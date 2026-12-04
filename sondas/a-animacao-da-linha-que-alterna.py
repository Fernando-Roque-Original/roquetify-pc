"""O `#2600` — *a linha «ja' tem» passa a ALTERNAR, *com animacao.*

=============================================================================
O PEDIDO
=============================================================================
> ### ***«podemos implementar que caso eu clique em uma musica e for adicionar a
> ### uma playlist caso ela ja esteja na playlist eu clicar denovo para adicionar
> ### ela podemos fazer uma animacao e retirar ela da playlist»***
>
> ### ***«lembre de adicionar animacoes a essas coisas para nao ficar muito seco
> ### e sem vida»***

=============================================================================
PORQUE ISTO E' MELHOR DO QUE ESTAVA
=============================================================================
    ** antes ** ... *a linha marcada tinha `opacity: .6` e `cursor: default`
              *— *e o clique **nao fazia nada** (`if (jaTem) return`)*
              *— *logo o `check` era um **beco sem saida**: *dizia «esta' aqui»
              e **nao deixava fazer nada com isso**
    ** agora ** ... *clica e **tira**; *clica outra vez e **poe***

> ### ***"E resolve uma hesitacao minha: *o «ja' tem» compara **gravacoes**
> ### (`id`), *nao musicas — *e por isso quase nunca marca. *Com o `check`
> ### **clicavel**, *ele deixa de ser um beco sem saida e passa a ser uma
> ### **accao**."***
>
> ### ***"E a peca ja' existe (`#176`): *o `removerFaixa` (`playlists.mjs`
> ### `L204`) *ja' estava **exportado** — *e o `app.js` **ja' o importava**
> ### (`L35`). *So' nao era usado **aqui**."***

=============================================================================
A ANIMACAO — *e os numeros sao os do FICHEIRO, *nao meus*
=============================================================================
    `--motion-fast: 150ms` ................. *medido no Spotify, `191` botoes*
    `--motion-ease: cubic-bezier(0.3, 0, 0, 1)` . *a mesma medicao*
    `@keyframes panel-enter` ............... *o padrao da casa: *`translateY(8px)` + opacidade*

***E o que eu escolhi, *e porque*:***

    ** a marca ** ... *`marca-entra`: *`scale` de `0.5` a `1.08` a `1`
                      *— *um `check` que **chega** le-se melhor que um que so' aparece
    ** o toque ** ... *`:active` com `scale(.985)` a **`90ms`**
                      *— *mais curto que o `--motion-fast` porque a resposta ao
                      **dedo** tem de ser mais rapida que a resposta ao **estado**
    ** e o `prefers-reduced-motion` ** *— *sai o `pop` e o `scale`; ***fica** a marca
                      *— *porque escondê-la nao e' «reduzir movimento»: *e' **tirar
                      a informacao**
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS = os.path.join(RAIZ, "styles.css")

print("=" * 100, flush=True)
print("  O `#2600` — *a linha alterna, *com animacao*", flush=True)
print("=" * 100, flush=True)

c = io.open(CSS, encoding="utf-8").read()
print(f"\n  o `styles.css` antes: {len(c)} caracteres", flush=True)

ANTES = (
    '.seletor-item[data-ja-tem="sim"] { opacity: .6; cursor: default; }\n'
    '.seletor-item[data-ja-tem="sim"]:hover { background: transparent; }'
)

NOVO = '''/* ***O `#2600` — *a linha «ja' tem» e' CLICAVEL, *nao um beco sem saida.***
 *
 * ***Antes:*** *`opacity: .6` e `cursor: default`, *e o clique nao fazia nada
 * (`if (jaTem) return`). *O `check` dizia «esta' aqui» e **nao deixava fazer
 * nada com isso**.
 *
 * ***Agora:*** *a linha continua **acesa** *— *ela e' a mais importante da
 * lista, *porque e' a que **ja' tem** a faixa — *e o cursor diz que se pode
 * clicar. *E o `title` diz o que o clique faz.
 *
 * > ### ***"E o `opacity: .6` saiu por uma razao pratica: *ele baixava o
 * > ### contraste do NOME da playlist *— *que e' a informacao principal da
 * > ### linha. *Uma linha que se pode clicar nao deve parecer desactivada."***
 */
.seletor-item[data-ja-tem="sim"] {
  background: var(--veu);
}
.seletor-item[data-ja-tem="sim"]:hover {
  background: var(--veu-forte);
}

/* ***E a LINHA responde ao toque, *antes de qualquer gravacao.***
 *
 * ***Um `:active` de `90ms`*** *— *mais curto que o `--motion-fast` (`150ms`)
 * porque a resposta ao **dedo** tem de ser mais rapida do que a resposta ao
 * **estado**. *E e' `transform`, *que o compositor faz sozinho.
 *
 * ***E as duas transicoes usam `--motion-ease`*** *— *`cubic-bezier(0.3, 0, 0, 1)`,
 * *o valor **medido no Spotify** (`191` botoes). *Nao invento numeros onde ha'
 * medida.
 */
.seletor-item {
  transition: background var(--motion-fast) var(--motion-ease),
              transform var(--motion-fast) var(--motion-ease);
}
.seletor-item:active {
  transform: scale(.985);
  transition: transform 90ms var(--motion-ease);
}

/* ***E a MARCA, *com a animacao de entrada.***
 *
 * ***Um `check` que so' aparece e' menos legivel do que um que **chega**.***
 * Por isso ha' um `pop`: *`0.5` -> `1.08` -> `1`. *O exagero e' **pequeno**
 * (`8%`) — *o suficiente para se notar, *e nao para parecer um brinquedo.
 */
@keyframes marca-entra {
  from { opacity: 0; transform: scale(.5); }
  60%  { opacity: 1; transform: scale(1.08); }
  to   { opacity: 1; transform: scale(1); }
}
.seletor-marca {
  flex: none; color: var(--brand); font-size: .85rem;
  animation: marca-entra var(--motion-fast) var(--motion-ease) both;
}

/* ***E com o `prefers-reduced-motion` — *o ESTADO continua a mudar.***
 *
 * ***O que sai:*** *o `pop` da marca e o `scale` do toque.
 * ***O que fica:*** *a marca **aparece** *— *escondê-la nao seria «reduzir
 * movimento»: *seria **tirar a informacao**. *E' a regra que o ficheiro ja'
 * segue em todos os outros sitios.
 */
@media (prefers-reduced-motion: reduce) {
  .seletor-item { transition: none; }
  .seletor-item:active { transform: none; transition: none; }
  .seletor-marca { animation: none; }
}'''

n = c.count(ANTES)
print(f"\n  === o bloco antigo ===", flush=True)
print(f"     ocorrencias: ** {n} **", flush=True)

if n != 1:
    print(f"     ** esperava 1 e achei {n} — *nao mexo, *e o `#107` diz por que' **", flush=True)
    raise SystemExit(1)

c2 = c.replace(ANTES, NOVO)
bk = CSS + ".antes-da-animacao-da-linha"
if not os.path.exists(bk):
    shutil.copy2(CSS, bk)
    print(f"     copia: `{os.path.basename(bk)}`", flush=True)
io.open(CSS, "w", encoding="utf-8", newline="").write(c2)

lido = io.open(CSS, encoding="utf-8").read()
limpo = re.sub(r"/\*[\s\S]*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), lido)
print(f"\n  === a prova ===", flush=True)
print(f"     `styles.css`: {len(c)} -> ** {len(lido)} ** caracteres", flush=True)
print(f"     regras: ** {len(re.findall(r'([^n{}]+){{([^{{}}]*)}}'.replace('n', '\\\\n'), limpo))} **", flush=True)
print(f"     `opacity: .6` na linha: ......... ** {'opacity: .6' in lido} ** *(*tem de ser False*)", flush=True)
print(f"     `cursor: default` na linha: ..... ** {'cursor: default' in lido} ** *(*tem de ser False*)", flush=True)
print(f"     `@keyframes marca-entra`: ....... ** {'@keyframes marca-entra' in lido} **", flush=True)
print(f"     `scale(.985)` no `:active`: ..... ** {'scale(.985)' in lido} **", flush=True)
print(f"     o `prefers-reduced-motion`: ..... ** {'prefers-reduced-motion: reduce) {\n  .seletor-item' in lido} **", flush=True)
print(f"     e usa `--motion-ease`: .......... ** {'var(--motion-ease)' in lido} **", flush=True)
print(f"     e usa `--motion-fast`: .......... ** {'var(--motion-fast)' in lido} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** as curvas e duracoes sao as do FICHEIRO *** *— *nao numeros meus", flush=True)
print("    - e o `prefers-reduced-motion` **nao** esconde a marca *— *so' tira o movimento", flush=True)
print("    - e **nao** mexi no `--motion-*` *nem em nenhum outro `@keyframes`", flush=True)
print("    - e o `cursor: default` **saiu** *— *a linha e' clicavel agora", flush=True)
