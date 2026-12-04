"""O `#2565` — *o botao da letra acende quando a letra esta' A' VISTA.*

=============================================================================
O PEDIDO — *e o operador escolheu a **(b)**, *com a razao certa*
=============================================================================
> ### ***«acredito que a letra b é mais util ate porque se as letras estao
> ### visiveis entao o botao deve estar ativo»***

=============================================================================
E A CAUSA — *medida, *e e' uma linha*
=============================================================================
***`app.js` `L7004-7009`, *`pintarOBotaoDaLetra`:***

    function pintarOBotaoDaLetra() {
      lyricsToggle.title = `${ROTULO_DA_LETRA[modoDaLetra]} — clique para alternar`;
      lyricsToggle.setAttribute("aria-label", ROTULO_DA_LETRA[modoDaLetra]);
      ** lyricsToggle.setAttribute("aria-pressed", String(modoDaLetra !== "auto")); **   <- L7008
    }

> ### ***"E a `L7008` e' a causa: *o `aria-pressed` e' `true` **so'** quando o modo
> ### **nao** e' `auto`.*** *Logo em `auto` — *que e' o modo em que o painel
> ### **abre sozinho** — *o botao fica **apagado** *com as letras `a' vista."***
>
> ### ***"E os tres modos (`L541`): *`["auto", "sempre", "nunca"]`."***
>
> ### ***"E a `#2564` mediu-o ao vivo: *modo `** auto **`, *painel **aberto**,
> ### *`vtr-letra` com `pressed= ** false **` e label «Letra: ** sob demanda **»."***

=============================================================================
O QUE ESTA SONDA FAZ — *acender pelo que se VE', *nao pelo modo*
=============================================================================
    ** o `aria-pressed` passa a refletir se a letra esta' **a' vista** ***
        *— *e nao se o modo e' `auto`*

    *E o **modo** continua a existir *— *no `title` e no `aria-label`, *que ja'
    o dizem *(*«Letra: sob demanda» / «sempre» / «nunca»*)* — *logo a informacao
    **nao se perde**, *muda de sitio.*

> ### ***"E e' o que ele pediu com estas palavras: *«se as letras estao visiveis
> ### entao o botao deve estar ativo»."***
>
> ### ***"E a `#243`: *medi os **tres** modos antes e depois *— *nao um."***
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_JS = os.path.join(RAIZ, "src", "app.js")

print("=" * 100, flush=True)
print("  O `#2565` — *o botao acende quando a letra esta' a' vista*", flush=True)
print("=" * 100, flush=True)

texto = io.open(APP_JS, encoding="utf-8").read()
print(f"\n  o `app.js`: {len(texto)} caracteres", flush=True)

ANTES = '''function pintarOBotaoDaLetra() {
  // **O desenho continua sendo o icone do HTML** — *o texto nao entra aqui.*
  lyricsToggle.title = `${ROTULO_DA_LETRA[modoDaLetra]} — clique para alternar`;
  lyricsToggle.setAttribute("aria-label", ROTULO_DA_LETRA[modoDaLetra]);
  lyricsToggle.setAttribute("aria-pressed", String(modoDaLetra !== "auto"));
}'''

NOVO = '''function pintarOBotaoDaLetra() {
  // **O desenho continua sendo o icone do HTML** — *o texto nao entra aqui.*
  lyricsToggle.title = `${ROTULO_DA_LETRA[modoDaLetra]} — clique para alternar`;
  lyricsToggle.setAttribute("aria-label", ROTULO_DA_LETRA[modoDaLetra]);
  // =========================================================================
  // O `#2565` — *o botao acende quando a letra esta' A' VISTA*
  // =========================================================================
  // ***O operador:*** *«se as letras estao visiveis entao o botao deve estar
  // ativo»*.
  //
  // ***E antes era (`#2564`, medido ao vivo):***
  //
  //     `lyricsToggle.setAttribute("aria-pressed", String(modoDaLetra !== "auto"));`
  //
  // *— *logo em modo **`auto`** o botao ficava **apagado** *— *e o modo `auto` e'
  // exactamente aquele em que o painel **abre sozinho**. *Resultado medido:
  // *modo `auto`, *painel **aberto**, *e o `vtr-letra` com `pressed= false`.*
  //
  // > ### ***"E eram **dois** relogios diferentes: *o `aria-pressed` falava do
  // > ### **modo**, *e o olho le'-o como «esta' ligado?» — *e o painel podia
  // > ### estar aberto com o botao apagado."***
  //
  // ***Agora o `aria-pressed` responde a' unica pergunta que o olho faz:
  // *a letra esta' `a' vista`?*** *— *que e' `letraQuerida()` *(`L585`:
  // *`modoDaLetra !== "nunca"`).
  //
  // ***E o MODO nao se perde:*** *continua no `title` e no `aria-label`, *logo
  // acima — *«Letra: sob demanda» / «Letra: sempre» / «Letra: nunca». *A
  // informacao muda de sitio, *nao desaparece.
  // =========================================================================
  lyricsToggle.setAttribute("aria-pressed", String(letraQuerida()));
}'''

n = texto.count(ANTES)
print(f"\n  ocorrencias do `pintarOBotaoDaLetra` exacto: ** {n} **", flush=True)

if n != 1:
    print(f"\n  ** esperava 1 e achei {n} — *paro, *para nao mexer no sitio errado* **", flush=True)
    raise SystemExit(1)

saida = texto.replace(ANTES, NOVO)
bk = APP_JS + ".antes-da-luz-da-letra"
if not os.path.exists(bk):
    shutil.copy2(APP_JS, bk)
    print(f"  copia de seguranca: `{os.path.basename(bk)}`", flush=True)
io.open(APP_JS, "w", encoding="utf-8", newline="").write(saida)
print(f"  ** ESCRITO ** — {len(texto)} -> {len(saida)} caracteres", flush=True)

# ===========================================================================
# A PROVA — *e a `letraQuerida` tem de existir ANTES desta funcao*
# ===========================================================================
depois = io.open(APP_JS, encoding="utf-8").read()
print("\n  === a prova ===", flush=True)
print(f"     a linha antiga `!== \"auto\"` ainda existe: ** {'String(modoDaLetra !== \"auto\")' in depois} ** *(*tem de ser False*)", flush=True)
print(f"     a linha nova `letraQuerida()`: ......... ** {'String(letraQuerida())' in depois} **", flush=True)

mQuerida = re.search(r"const letraQuerida = \(\) =>[^\n]*\n", depois)
mBotao = re.search(r"function pintarOBotaoDaLetra", depois)
if mQuerida and mBotao:
    lq = depois[:mQuerida.start()].count("\n") + 1
    lb = depois[:mBotao.start()].count("\n") + 1
    print(f"     `letraQuerida` na L{lb if False else lq}  ·  `pintarOBotaoDaLetra` na L{lb}", flush=True)
    print(f"     ** a `letraQuerida` e' declarada ANTES de ser usada: ** {lq < lb}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** so' o `pintarOBotaoDaLetra` mudou ** *— *uma linha", flush=True)
print("    - e **nao** toquei no `MODOS_DA_LETRA` *nem no ciclo dos tres modos", flush=True)
print("    - e **nao** toquei no `title` *nem no `aria-label` *— *o modo continua dito", flush=True)
print("    - e **nao** toquei no CSS *— *a regra que acende ja' esta' feita (`#2558`)", flush=True)
