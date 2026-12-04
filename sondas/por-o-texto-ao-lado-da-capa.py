"""O TEXTO DO MINI PLAYER - de `absolute` para o FLUXO, na ULTIMA declaracao.

O DEFEITO, medido
=============================================================================
    o titulo comeca em x=44, e a CAPA vai ate x=104     <- o texto INVADE a arte
    e o "Fran's Cafe" fica sobre uma imagem clara       <- e ilegivel

*O `.now-playing` (a celula, com a capa) e o `.player-copy` (o texto) sao
**irmaos no grid** — e o segundo estava `position: absolute`.*

> ***Um `absolute` SAI DO FLUXO: os dois ocupam o mesmo lugar, e o texto cobre a
> capa.***

POR QUE ESTE SCRIPT, E NAO UM `edit`
=============================================================================
**Ha TRES declaracoes de `body.is-mini-player .player-copy`:**

    L1187  a camada 1 .... `position: absolute; left/right/bottom; padding; degrade`
    L1281  a camada 1 .... `min-width: 0` (so isso)
    L2629  a camada 3 .... `position: absolute; ...` igual a L1187

*As duas primeiras sao a camada antiga; a **ultima vence**.*

**A correcao vai na ULTIMA** — *e as antigas ficam, como todas as outras: elas
declaram o mesmo, e a ordem decide.*

**A PROVA NEGATIVA:** *depois de escrever, ele confere pelo `grep` que a ULTIMA
declaracao e a `static` — e nao a `absolute`.*
"""

import io
import os
import re
import shutil

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
CSS = os.path.join(APP, "styles.css")

ANTIGO = """body.is-mini-player .player-copy {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 8px;
  min-width: 0;
  display: grid;
  gap: 2px;
  padding: 26px 10px 8px;
  /* *o degrade garante a leitura sobre qualquer capa* */
  background: linear-gradient(180deg, transparent, rgb(0 0 0 / .78) 46%);
  border-radius: 0 0 8px 8px;
}"""

NOVO = """/* ===========================================================================
   O TITULO E O ARTISTA — ao LADO da capa, e nao por cima dela
   ===========================================================================
   **O QUE ESTAVA ERRADO, e o print mostrou (21/10/2026):**

       o titulo comeca em x=44, e a CAPA vai ate x=104     <- o texto INVADE a arte
       e o "Fran's Cafe" fica sobre uma imagem clara        <- e ilegivel

   *O `.now-playing` (a celula, com a capa) e o `.player-copy` (o texto) sao
   **irmaos no grid** — e o segundo estava `position: absolute`.*

   > ***Um `absolute` SAI DO FLUXO: os dois passam a ocupar o mesmo lugar, e o
   > texto cobre a capa.*** *O `bottom: 8px` era contra o **dock**, e nao contra
   > a celula da arte.*

   ---------------------------------------------------------------------------
   A CORRECAO: o texto entra no FLUXO, ao lado da capa
   ---------------------------------------------------------------------------
   *O `.now-playing` ja e um grid de duas colunas (`auto minmax(0, 1fr)`) — a
   capa na primeira, e **o texto na segunda**.* **E o `position: static` e o
   ponto: em fluxo, o texto respeita a capa em vez de cobri-la.**

   **E o degrade SAI** — *ele existia para tornar o texto legivel **sobre** a
   arte, e o texto **nao esta mais sobre ela**.*

   > ***Corrigir isto e menor do que pareceu: era `absolute` num lugar onde o
   > grid ja tinha a celula pronta.***
   */
body.is-mini-player .player-copy {
  /* **static, e nao absolute** — em fluxo, ao lado da capa */
  position: static;
  left: auto;
  right: auto;
  bottom: auto;
  min-width: 0;
  display: grid;
  gap: 2px;
  padding: 0;
  /* *sem degrade: o texto esta sobre o fundo do app, e nao sobre a arte* */
  background: none;
  border-radius: 0;
  align-content: center;
}"""


def main():
    bruto = io.open(CSS, encoding="utf-8", errors="surrogateescape").read()
    n = bruto.count(ANTIGO)
    print(f"  ocorrencias do bloco antigo: {n}")
    if n != 2:
        print("  ** esperava DUAS (as camadas 1 e 3). Nao mexo.")
        return 1

    # **troca SO a ULTIMA** — a que vence
    i = bruto.rfind(ANTIGO)
    novo = bruto[:i] + NOVO + bruto[i + len(ANTIGO):]

    shutil.copyfile(CSS, os.path.join(APP, "styles.css.antes-do-player-copy"))
    io.open(CSS, "w", encoding="utf-8", errors="surrogateescape").write(novo)
    print("  ok: a ULTIMA declaracao virou `static`")

    # --- a conferencia: qual e a ULTIMA declaracao, pelo grep? ---
    limpo = io.open(CSS, encoding="utf-8", errors="surrogateescape").read()
    blocos = [m.start() for m in re.finditer(r"body\.is-mini-player \.player-copy \{", limpo)]
    print(f"  declaracoes encontradas: {len(blocos)}")
    ultimo = blocos[-1]
    trecho = limpo[ultimo:ultimo + 400]
    pos = re.search(r"position:\s*(\w+)", trecho)
    print(f"  a ULTIMA declara `position: {pos.group(1) if pos else '?'}`")
    if pos and pos.group(1) == "static":
        print("  ** e ela que vence — a correcao esta valendo **")
    else:
        print("  ** ATENCAO: a ultima declaracao nao e `static`")
        return 1

    # e as chaves
    prof = 0
    ok = True
    for m in re.finditer(r"[{}]", limpo):
        prof += 1 if m.group(0) == "{" else -1
        if prof < 0:
            ok = False
            break
    print(f"  chaves balanceadas? {ok and prof == 0}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
