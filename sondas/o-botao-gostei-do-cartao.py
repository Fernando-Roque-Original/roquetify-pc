"""O `#2546` — *o botao «Gostei» do cartao, *antes e depois.*

=============================================================================
O PEDIDO
=============================================================================
> ### ***«precisamos saber o que e' esse botao quando se passa o mouse dentro de
> ### algum card de musica ... esse botao faz o que nao tem nada sinalizando,
> ### coloque algo para sinalizar o que ele faz»***

=============================================================================
E ELE TEM RAZAO — *e a causa esta' numa linha*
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

> ### ***"E o `#2544`: *a funcao **cria o botao e nao lhe poe nada dentro** —
> ### *nem icone, *nem texto. *E o CSS da'-lhe fundo `rgb(245, 107, 168)` e
> ### `border-radius: 50%` — *e por isso aparece uma **bolha rosa vazia**."***
>
> ### ***"E o `aria-label=\"Gostei\"` **existe** — *e serve para **leitores de
> ### ecra** — *e **nao** se ve no ecra. *Logo quem usa o rato ve uma bolha
> ### sem significado."***
>
> ### ***"E o `#2545`: *e' **exactamente** o mesmo defeito que o `(5)` do
> ### operador *(`app.js` `L1873-1892`): *«nao e' um botao misterioso: *e' o
> ### botao CERTO **sem sinal nenhum**»."***

=============================================================================
O CORACAO JA' EXISTE — *e e' o mesmo do dock (`#176`)*
=============================================================================
***`index.html` `L538`*** *— *o `#player-favorite` — *com **duas** marcas:*

    `data-icon="** heart **"` ......... *o coracao **vazio** *(`outline`)*
    `data-icon="** heart-filled **"` .. *o coracao **cheio**, *com `hidden`*

***E o `viewBox` e' `0 0 512 512`*** *— *o `Font Awesome` *— *o mesmo par que ja'
serve o `#player-favorite` e o `liked-badge` da sidebar.

> ### ***"E a `#176` esta' a valer: *a forma **esta' no ficheiro** — *e o que
> ### falta e' **po-la dentro do botao do cartao**."***

=============================================================================
O QUE ESTA SONDA FAZ — *e ela NAO escreve no app*
=============================================================================
***Constroi um HTML com o cartao em dois estados:***

    ** ANTES ** .. *a bolha rosa vazia *(*como esta' hoje, *no hover*)*
    ** DEPOIS ** . *a bolha com o **coracao branco vazio** *(*em repouso*)
                    *e com o **coracao cheio** *(*quando marcado, *`aria-pressed="true"`)*

> ### ***"E a `#610`: *ver **no contexto do cartao** — *nao num cartao de
> ### laboratorio isolado."***
"""
import io
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "backups", "os-prints")
os.makedirs(SAIDA, exist_ok=True)

INDEX = os.path.join(RAIZ, "index.html")

print("=" * 100, flush=True)
print("  O `#2546` — *o botao «Gostei» do cartao*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# LER OS DOIS `d` DO FICHEIRO *—* *verbatim*
# ===========================================================================
texto = io.open(INDEX, encoding="utf-8").read()
mCor = re.search(r'<button id="player-favorite".*?</button>', texto, re.S)
if not mCor:
    print("  ** nao achei o `#player-favorite` **", flush=True)
    raise SystemExit(1)

bloco = mCor.group(0)
dCheio = re.search(r'data-icon="heart-filled"[^>]*d="([^"]+)"', bloco)
dVazio = re.search(r'data-icon="heart"[^>]*d="([^"]+)"', bloco)
# ***o `d` pode vir ANTES do `data-icon`***
if not dCheio:
    dCheio = re.search(r'd="([^"]+)"[^>]*data-icon="heart-filled"', bloco)
if not dVazio:
    dVazio = re.search(r'd="([^"]+)"[^>]*data-icon="heart"', bloco)
vb = re.search(r'viewBox="([^"]+)"', bloco)

print(f"\n  === os dois `d`, *lidos do ficheiro* ===", flush=True)
print(f"     `viewBox`: ** `{vb.group(1) if vb else '?'}` **", flush=True)
print(f"     ** vazio ** .. `{dCheio.group(1)[:60] if False else (dVazio.group(1)[:60] if dVazio else '?')}…`", flush=True)
print(f"     ** cheio ** .. `{(dCheio.group(1)[:60] if dCheio else '?')}…`", flush=True)
print(f"     tamanhos: vazio ** {len(dVazio.group(1)) if dVazio else 0} ** ch · cheio ** {len(dCheio.group(1)) if dCheio else 0} ** ch", flush=True)

if not dVazio or not dCheio:
    print("\n  ** nao consegui ler os dois `d` — *paro* **", flush=True)
    raise SystemExit(1)

D_VAZIO = dVazio.group(1)
D_CHEIO = dCheio.group(1)
VB = vb.group(1) if vb else "0 0 512 512"

# ***e guardo-os, *para a aplicacao ser verbatim***
with io.open(os.path.join(SAIDA, "coracao-vazio.txt"), "w", encoding="utf-8", newline="") as f:
    f.write(D_VAZIO)
with io.open(os.path.join(SAIDA, "coracao-cheio.txt"), "w", encoding="utf-8", newline="") as f:
    f.write(D_CHEIO)
print(f"\n  os dois `d` guardados em `backups/os-prints/coracao-*.txt`", flush=True)

# ===========================================================================
# O HTML DO COMPARATIVO
# ===========================================================================
HTML = """<!doctype html>
<meta charset="utf-8">
<style>
  body { margin:0; background:#0e0c18; font:600 12.5px "Segoe UI",sans-serif; color:#cfc9e8;
         display:flex; gap:34px; padding:24px 28px; align-items:flex-start; }
  .c { text-align:center; }
  .c h2 { margin:0 0 12px; font-size:12px; font-weight:700; letter-spacing:.3px; }
  .c.antes h2 { color:#ff9e9e; }
  .c.depois h2 { color:#9ef0b4; }
  .cartao { width:180px; background:#181330; border:1px solid #2a2440; border-radius:10px;
            padding:8px 8px 12px; text-align:left; }
  .capa { position:relative; width:164px; height:164px; border-radius:6px; overflow:hidden;
          background:linear-gradient(145deg,#3a2a5a,#241a3d); }
  .capa img { width:100%; height:100%; object-fit:cover; display:block; }
  .favorite-button { position:absolute; top:12px; right:12px; z-index:2;
            width:44px; height:44px; border:0; border-radius:50%; cursor:pointer;
            background:rgb(245,107,168); color:#fff;
            display:grid; place-items:center; padding:0; }
  .favorite-button[aria-pressed="true"] { color:var(--brand,#f5bd4f); background:#000; }
  .favorite-button svg { width:20px; height:20px; }
  .titulo { margin-top:9px; font-size:13px; font-weight:700; color:#fff; }
  .sub { font-size:11px; color:#9a93bd; }
  .nota { margin-top:11px; font-weight:500; font-size:11px; color:#9a93bd; line-height:1.5; max-width:184px; }
  code { color:#ffd479; font-size:10.5px; }
</style>

<div class="c antes">
  <h2>ANTES &mdash; bolha vazia</h2>
  <div class="cartao">
    <div class="capa">
      <div style="width:100%;height:100%;display:grid;place-items:center;color:#6b5fa0;font-size:11px">capa</div>
      <button class="favorite-button" aria-label="Gostei" aria-pressed="false"></button>
    </div>
    <div class="titulo">Postinho de Gasolina</div>
    <div class="sub">João Gustavo &amp; Murilo</div>
  </div>
  <div class="nota">
    <b>nada dentro</b> &mdash; só o fundo rosa<br>
    <code>innerHTML: ""</code><br>
    <code>rgb(245,107,168)</code>
  </div>
</div>

<div class="c depois">
  <h2>DEPOIS &mdash; com o coração</h2>
  <div class="cartao">
    <div class="capa">
      <div style="width:100%;height:100%;display:grid;place-items:center;color:#6b5fa0;font-size:11px">capa</div>
      <button class="favorite-button" aria-label="Gostei" aria-pressed="false" title="Gostei">
        <svg viewBox="__VB__" aria-hidden="true" focusable="false" fill="currentColor"><path d="__VAZIO__"/></svg>
      </button>
    </div>
    <div class="titulo">Postinho de Gasolina</div>
    <div class="sub">João Gustavo &amp; Murilo</div>
  </div>
  <div class="nota">
    coração <b>vazio</b> + <code>title="Gostei"</code><br>
    <code>aria-pressed="false"</code>
  </div>
  <div class="cartao" style="margin-top:14px">
    <div class="capa">
      <div style="width:100%;height:100%;display:grid;place-items:center;color:#6b5fa0;font-size:11px">capa</div>
      <button class="favorite-button" aria-label="Gostei" aria-pressed="true" title="Gostei">
        <svg viewBox="__VB__" aria-hidden="true" focusable="false" fill="currentColor"><path d="__CHEIO__"/></svg>
      </button>
    </div>
    <div class="titulo">Postinho de Gasolina</div>
    <div class="sub">João Gustavo &amp; Murilo</div>
  </div>
  <div class="nota">
    e <b>marcado</b>: coração cheio, âmbar<br>
    <code>aria-pressed="true"</code>
  </div>
</div>
"""

html = (HTML.replace("__VB__", VB)
            .replace("__VAZIO__", D_VAZIO)
            .replace("__CHEIO__", D_CHEIO))
caminho = os.path.join(SAIDA, "comparar-favorite-button.html")
with io.open(caminho, "w", encoding="utf-8") as f:
    f.write(html)
print(f"\n  o comparativo: `{os.path.basename(caminho)}`", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO toca no app ***", flush=True)
print("    - e os dois `d` sao **lidos do ficheiro** *— *nao reescritos a mao", flush=True)
print("    - e o `viewBox` e o `fill` sao os do `#player-favorite`", flush=True)
print("    - e o `aria-pressed` do CSS ja' existe *(`L1303`)* *— *nao invento estado novo", flush=True)
