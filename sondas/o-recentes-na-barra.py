"""O `#2490` — *o «Recentes»: *o antes e o depois, *na barra esquerda, *a serio.*

=============================================================================
O PEDIDO
=============================================================================
> ### ***«arrume o icone da aba recentes ele atualmente esta meio quebrado»***
>
> ### ***«se tiver no spotify use, se nao tiver procure nos sites que ja disse»***

***E o operador mandou o componente:*** *`uiverse.io/vikramsinghnegi/shaggy-pig-17`*
*— *e depois o HTML dele **verbatim** *(*`class="icon"`, *`stroke-linecap="round"`*).*

=============================================================================
O QUE ESTA SONDA FAZ — *e ela NAO escreve no app*
=============================================================================
***Desenha as duas lupas/relogios **no contexto real da barra esquerda*** *— *com o
**mesmo tamanho** (`20px`), *o **mesmo** `fill: currentColor` do app, *e a **mesma**
cor de texto *— *para se ver o que o operador vai ver.

    ** ANTES ** ... *o nosso: *`2` `paths`, *`viewBox 0 0 16 16`, *`fill` (maciço)
    ** DEPOIS **  *— *o do uiverse: *`stroke-width 2`, *`fill="none"` (vazado), *`0 0 24 24`

> ### ***"E a `#610`: *ver **no contexto**, *nao num cartao de laboratorio — *porque
> ### o que se julga e' o que se ve no app."***
"""
import io
import os

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "backups", "os-prints")
os.makedirs(SAIDA, exist_ok=True)

# ***o nosso, *quebrado***
NOSSO_1 = ("M8 1.8a6.2 6.2 0 1 0 6.2 6.2A.75.75 0 0 0 12.7 8 4.7 4.7 0 1 1 8 3.3c1.3 0 2.5.5 3.4 1.4"
           "l-1.6.5a.5.5 0 0 0 .1 1l2.8-.1a.5.5 0 0 0 .5-.5V2.9a.5.5 0 0 0-1-.1l-.1 1.1A6.2 6.2 0 0 0 8 1.8z")
NOSSO_2 = "M10.9 8.6 8.4 10V6.5a.7.7 0 0 1 1.4 0v1.9l1.5-.8a.7.7 0 0 1 .7 1.2z"

# ***o do uiverse, *verbatim***
UIV_1 = "M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2z"
UIV_2 = "M12 6v6l3 3"

print("=" * 100, flush=True)
print("  O `#2490` — *o «Recentes», antes e depois, na barra*", flush=True)
print("=" * 100, flush=True)

print("\n  === a diferenca, *em numeros* ===\n", flush=True)
print("  " + "".ljust(12) + "desenho".ljust(16) + "traco".ljust(12) + "viewBox".ljust(16) + "paths", flush=True)
print("  " + "** ANTES ** ".ljust(12) + "fill (maciço)".ljust(16) + "—".ljust(12) + "0 0 16 16".ljust(16) + "2", flush=True)
print("  " + "** DEPOIS ** ".ljust(12) + "stroke r=10".ljust(16) + "stroke 2".ljust(12) + "0 0 24 24".ljust(16) + "2", flush=True)
print()
print("     ** o de agora tem o anel **partido** (uma falha angular) e a 2.a peca nao e' ponteiro**", flush=True)
print("     ** o do uiverse tem o anel **inteiro** e os ponteiros **num so' `path`**", flush=True)

# ===========================================================================
# O HTML DO COMPARATIVO — *no contexto da barra*
# ===========================================================================
HTML = """<!doctype html>
<meta charset="utf-8">
<style>
  body { margin:0; background:#0e0c18; font:600 13px "Segoe UI",sans-serif; color:#e8e4ff;
         display:flex; gap:40px; padding:26px 30px; }
  .col { display:flex; flex-direction:column; gap:0; }
  .col h2 { margin:0 0 14px; font-size:12px; font-weight:700; letter-spacing:.4px; }
  .col.antes h2 { color:#ff9e9e; }
  .col.depois h2 { color:#9ef0b4; }
  /* ***uma barra lateral como a do app: *fundo escuro, *itens alinhados a' esquerda*** */
  .sidebar { width:186px; background:#12101c; border:1px solid #2a2440; border-radius:12px;
             padding:10px 8px; display:flex; flex-direction:column; gap:2px; }
  .item { display:flex; align-items:center; gap:12px; height:38px; padding:0 10px;
          border-radius:8px; color:#cfc9e8; font-weight:600; font-size:13.5px; }
  .item.activo { background:#221d38; color:#ffffff; }
  .item svg { width:20px; height:20px; flex:none; }
  .nota { margin-top:14px; font-weight:500; font-size:11.5px; color:#9a93bd; line-height:1.55; max-width:190px; }
  code { color:#ffd479; font-size:11px; }
</style>

<div class="col antes">
  <h2>ANTES &mdash; o nosso</h2>
  <div class="sidebar">
    <div class="item">
      <svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 1.6 1 7.4V14a.6.6 0 0 0 .6.6h4.2V10h4.4v4.6h4.2A.6.6 0 0 0 15 14V7."/></svg>
      <span>Início</span>
    </div>
    <div class="item">
      <svg viewBox="-0.25 -0.25 17.03 16.77" fill="currentColor"><path d="M7 1.75a5.25 5.25 0 1 0 0 10.5 5.25 5.25 0 0 0 0-10.5M.25 7a6.75 6.75 0 1 1 12.096 4.12l3.184 3.185a.75.75 0 1 1-1.06 1.06L11.304 12.2A6.75 6.75 0 0 1 .25 7"/></svg>
      <span>Buscar</span>
    </div>
    <div class="item activo">
      <svg viewBox="0 0 16 16" fill="currentColor"><path d="__NOSSO1__"/><path d="__NOSSO2__"/></svg>
      <span>Recentes</span>
    </div>
  </div>
  <div class="nota">
    2 desenhos &middot; <b>anel partido</b><br>
    a 2.<sup>a</sup> peça não é ponteiro &mdash; é uma cunha<br>
    <code>viewBox 0 0 16 16</code> &middot; <b>fill</b>
  </div>
</div>

<div class="col depois">
  <h2>DEPOIS &mdash; o do uiverse</h2>
  <div class="sidebar">
    <div class="item">
      <svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 1.6 1 7.4V14a.6.6 0 0 0 .6.6h4.2V10h4.4v4.6h4.2A.6.6 0 0 0 15 14V7."/></svg>
      <span>Início</span>
    </div>
    <div class="item">
      <svg viewBox="-0.25 -0.25 17.03 16.77" fill="currentColor"><path d="M7 1.75a5.25 5.25 0 1 0 0 10.5 5.25 5.25 0 0 0 0-10.5M.25 7a6.75 6.75 0 1 1 12.096 4.12l3.184 3.185a.75.75 0 1 1-1.06 1.06L11.304 12.2A6.75 6.75 0 0 1 .25 7"/></svg>
      <span>Buscar</span>
    </div>
    <div class="item activo">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
           stroke-linecap="round" stroke-linejoin="round">
        <path d="__UIV1__"/><path d="__UIV2__"/>
      </svg>
      <span>Recentes</span>
    </div>
  </div>
  <div class="nota">
    anel r=10 &middot; traço 2<br>
    ponteiros <b>num só <code>path</code></b> &mdash; às 4h30<br>
    <code>viewBox 0 0 24 24</code> &middot; <b>stroke</b>
  </div>
</div>
"""

html = (HTML.replace("__NOSSO1__", NOSSO_1).replace("__NOSSO2__", NOSSO_2)
            .replace("__UIV1__", UIV_1).replace("__UIV2__", UIV_2))

caminho = os.path.join(SAIDA, "comparar-recentes-na-barra.html")
with io.open(caminho, "w", encoding="utf-8") as f:
    f.write(html)
print(f"\n  o comparativo: `{os.path.basename(caminho)}`", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO toca no app ***", flush=True)
print("    - e o `d` do uiverse e' **verbatim** *— *copiado ao vivo, *nao reescrito", flush=True)
print("    - e as outras DUAS linhas (Início, Buscar) sao **iguais** nas duas colunas", flush=True)
print("      *— *para a comparacao ser justa: *so' o «Recentes» muda", flush=True)
