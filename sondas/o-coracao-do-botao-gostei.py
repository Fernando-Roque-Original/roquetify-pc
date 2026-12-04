"""O `#2547` — *o botao «Gostei» do cartao ganha o coracao.*

=============================================================================
O PEDIDO
=============================================================================
> ### ***«esse botao faz o que nao tem nada sinalizando, coloque algo para
> ### sinalizar o que ele faz»***

=============================================================================
A CAUSA — *uma linha*
=============================================================================
***`src/app.js` `L1864-1871`:***

    function createFavoriteButton(item, className = "favorite-button") {
      const button = document.createElement("button");
      button.className = className;
      button.type = "button";
      button.dataset.favoriteId = item.id;
      button.addEventListener("click", () => toggleFavorite(item));
      return button;          // ***<- NAO DESENHA NADA DENTRO***
    }

=============================================================================
E O MECANISMO JA' EXISTE *—* *so' faltava o desenho*
=============================================================================
***`app.js` `L1817-1827`*** *— *ja' corre **sobre todos** os `[data-favorite-id]`:*

    button.setAttribute("aria-pressed", String(pressed));
    ** mostrarIcone(button, pressed ? "heart-filled" : "heart"); **   <- L1820
    button.setAttribute("aria-label", pressed ? "Remover dos que gostei" : "Gostei");

***E o CSS do estado ja' existe*** *(`styles.css` `L1303`):*

    `.favorite-button[aria-pressed="true"] { color: var(--brand); background: black; }`

> ### ***"E o `#2545`: *e' **exactamente** o defeito que o `(5)` do operador ja'
> ### tinha descrito (`app.js` `L1873-1892`): *«nao e' um botao misterioso: *e' o
> ### botao CERTO **sem sinal nenhum**»."***
>
> ### ***"E o `#176`: *o coracao esta' no `index.html` `L538` *(`#player-favorite`),
> ### *com as duas marcas — *`heart` (`712` ch) *e `heart-filled` (`272` ch),
> ### *`viewBox 0 0 512 512` *— *e o `mostrarIcone` **ja' sabe** troca-las."***

=============================================================================
O QUE ESTA SONDA FAZ — *uma coisa, *no sitio certo*
=============================================================================
    ** dentro do `createFavoriteButton`** *— *antes do `return button`:*
        + `button.title = "Gostei"` *— *para o **rato** ter a dica*
        + `button.innerHTML = <svg …><path data-icon="heart" …/><path data-icon="heart-filled" hidden …/></svg>`

> ### ***"E os dois `d` vem **do ficheiro** *— *dos `coracao-vazio.txt` e
> ### `coracao-cheio.txt` *que eu guardei *— *e **nao** reescritos a mao."***
>
> ### ***"E **nao** mexo no CSS, *nem no `mostrarIcone`, *nem no `L1817-1827`
> ### *— *o mecanismo ja' la' esta'."***
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_JS = os.path.join(RAIZ, "src", "app.js")
S = os.path.join(RAIZ, "backups", "os-prints")

D_VAZIO = io.open(os.path.join(S, "coracao-vazio.txt"), encoding="utf-8").read().strip()
D_CHEIO = io.open(os.path.join(S, "coracao-cheio.txt"), encoding="utf-8").read().strip()

print("=" * 100, flush=True)
print("  O `#2547` — *o coracao do botao «Gostei»*", flush=True)
print("=" * 100, flush=True)
print(f"\n  `heart` ......... ** {len(D_VAZIO)} ** ch", flush=True)
print(f"  `heart-filled` .. ** {len(D_CHEIO)} ** ch", flush=True)

texto = io.open(APP_JS, encoding="utf-8").read()
print(f"\n  o `app.js`: {len(texto)} caracteres", flush=True)

# ===========================================================================
# A SUBSTITUICAO — *no `createFavoriteButton`, *antes do `return`*
# ===========================================================================
ANTES = """function createFavoriteButton(item, className = "favorite-button") {
  const button = document.createElement("button");
  button.className = className;
  button.type = "button";
  button.dataset.favoriteId = item.id;
  button.addEventListener("click", () => toggleFavorite(item));
  return button;
}"""

NOVO = f'''function createFavoriteButton(item, className = "favorite-button") {{
  const button = document.createElement("button");
  button.className = className;
  button.type = "button";
  button.dataset.favoriteId = item.id;
  button.addEventListener("click", () => toggleFavorite(item));
  // =========================================================================
  // O `#2547` — *e o botao diz o que faz*
  // =========================================================================
  // ***MEDIDO na ronda 3:*** *o botao era criado **vazio** — *`innerHTML: ""` —
  // *e o CSS da'-lhe fundo `rgb(245, 107, 168)` e `border-radius: 50%` *— *e o
  // resultado era uma **bolha rosa sem sinal nenhum**.
  //
  // > ### ***"E o operador: *«esse botao faz o que nao tem nada sinalizando,
  // > ### coloque algo para sinalizar o que ele faz»."***
  //
  // ***E o mecanismo ja' existia*** *— *o `mostrarIcone` **ja'** era chamado
  // sobre **todos** os `[data-favorite-id]` (`L1820`), *e o CSS do estado
  // `[aria-pressed="true"]` **ja'** estava (`styles.css` `L1303`).
  // ***Faltava o desenho.***
  //
  // ***E o coracao vem do `#player-favorite`*** *(`index.html` `L538`) —
  // *as **mesmas** duas marcas (`#176`: *a peca ja' esta' no ficheiro), *e o
  // `mostrarIcone` troca-as pelo `data-icon`.
  // =========================================================================
  button.title = "Gostei";
  button.innerHTML =
    '<svg viewBox="0 0 512 512" aria-hidden="true" focusable="false" fill="currentColor">'
    + '<path data-icon="heart" d="{D_VAZIO}"/>'
    + '<path data-icon="heart-filled" hidden d="{D_CHEIO}"/>'
    + "</svg>";
  return button;
}}'''

n = texto.count(ANTES)
print(f"\n  ocorrencias do `createFavoriteButton` exacto: ** {n} **", flush=True)

if n != 1:
    print(f"\n  ** esperava ** 1 ** e achei {n} — *paro, *para nao mexer no sitio errado* **", flush=True)
    raise SystemExit(1)

saida = texto.replace(ANTES, NOVO)
bk = APP_JS + ".antes-do-coracao-do-cartao"
if not os.path.exists(bk):
    shutil.copy2(APP_JS, bk)
    print(f"  copia de seguranca: `{os.path.basename(bk)}`", flush=True)
io.open(APP_JS, "w", encoding="utf-8", newline="").write(saida)
print(f"  ** ESCRITO ** — {len(texto)} -> {len(saida)} caracteres", flush=True)

# ===========================================================================
# A PROVA — *no ficheiro*
# ===========================================================================
depois = io.open(APP_JS, encoding="utf-8").read()
print("\n  === a prova ===", flush=True)
print(f"     `button.title = \"Gostei\"`: ** {'button.title = \"Gostei\"' in depois} **", flush=True)
print(f"     `data-icon=\"heart\"`: ** {depois.count(chr(39) + 'path data-icon=\"heart\"')} **", flush=True)
print(f"     `data-icon=\"heart-filled\"`: ** {depois.count('path data-icon=\"heart-filled\"')} **", flush=True)
print(f"     os dois `d` presentes: ** {D_VAZIO in depois} ** e ** {D_CHEIO in depois} **", flush=True)
print(f"     `viewBox=\"0 0 512 512\"`: ** {'viewBox=\"0 0 512 512\"' in depois} **", flush=True)
print()
# ***e a contagem das marcas, *antes e depois* ***
ca = len(re.findall(r'data-icon="(heart|heart-filled)"', texto))
cb = len(re.findall(r'data-icon="(heart|heart-filled)"', depois))
print(f"     marcas `heart*` no `app.js`: {ca} -> ** {cb} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** so' o `createFavoriteButton` foi tocado ** *— *mais nada no `app.js`", flush=True)
print("    - e os dois `d` sao **lidos dos ficheiros** *— *nao reescritos a mao", flush=True)
print("    - e **nao** mexi no `mostrarIcone` *nem* no `L1817-1827` *— *o mecanismo ja' estava", flush=True)
print("    - e **nao** mexi no CSS *— *o `[aria-pressed=\"true\"]` ja' existia", flush=True)
