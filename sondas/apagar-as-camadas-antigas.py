"""APAGAR AS CAMADAS ANTIGAS DO MINI PLAYER - com a fronteira conferida.

POR QUE (medido, 2026-10-21)
=============================================================================
A capa do mini player e declarada **QUATRO vezes**, e as declaracoes discordam:

    L1163  width/height: calc(100% - 16px);  object-fit: cover    <- camada 1
    L1273  width: 84px; height: 84px;                             <- camada 1 (2a vez)
    L1443  width: 68px; height: 68px;                             <- camada 2 (o remendo)
    L2454  position: absolute; inset: 8px; object-fit: contain    <- a CONSOLIDADA
    L2635  [data-mini="largo"] ... calc(100% - 24px)              <- ja corrigida por mim

*E o `.player-dock` e o `.now-playing` sao declarados 2 e 4 vezes.*

> ***Qual vence depende da ORDEM NO ARQUIVO, e nao de qual e "a versao boa".***
> *Foi assim que a capa esticou, e e assim que ela volta a esticar na proxima
> edicao.*

O QUE ELE APAGA
=============================================================================
**Duas faixas, e cada uma com a fronteira PROVADA antes do corte:**

    FAIXA A:  o bloco `body.is-mini-player { ... }` de UMA LINHA (L1055)
              + o `display: none` do shell (L1056)
              + TODOS os seletores `body.is-mini-player ...` que vem depois,
                ate encontrar uma linha que NAO seja deles

    FAIXA B:  o remendo de 8 linhas (L1442-1449)

**O que NAO e apagado:** *os COMENTARIOS que documentam o diagnostico* - *eles
explicam POR QUE o mini player tem a forma que tem, e sao o registro de duas
medicoes (a de `420x130` e a do Spotify `328x342`).* **Comentario nao vence
seletor: ele pode ficar.**

COMO ELE CONFERE - e nao confia
=============================================================================
1. **acha o inicio** da faixa pela linha (e aceita `{` em qualquer posicao);
2. **conta as chaves** ignorando comentarios e strings, e para quando zera;
3. **avanca pelos seletores irmaos**, um por um, conferindo cada um com o texto;
4. **imprime o que vai apagar** e a contagem de chaves do RESULTADO;
5. **so escreve se a profundidade final for zero** - *e guarda o trecho apagado.*
"""

import io
import os
import re
import shutil

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
CSS = os.path.join(APP, "styles.css")


def sem_comentarios_e_strings(s):
    """Espaco no lugar do conteudo de comentarios e strings, preservando offsets."""
    saida = list(s)
    i, n = 0, len(s)
    while i < n:
        if s.startswith("/*", i):
            j = s.find("*/", i + 2)
            j = n if j < 0 else j + 2
            for k in range(i, j):
                if saida[k] != "\n":
                    saida[k] = " "
            i = j
        elif s.startswith("//", i):
            j = s.find("\n", i)
            j = n if j < 0 else j
            for k in range(i, j):
                if saida[k] != "\n":
                    saida[k] = " "
            i = j
        elif s[i] in "\"'":
            aspas, j = s[i], i + 1
            while j < n and s[j] != aspas:
                if s[j] == "\\":
                    j += 1
                if j < n and s[j] != "\n":
                    saida[j] = " "
                j += 1
            i = j + 1
        else:
            i += 1
    return "".join(saida)


def fim_do_bloco(limpo, inicio):
    """O indice depois do `}` que zera a profundidade, a partir de um `{`."""
    ini = limpo.find("{", inicio)
    if ini < 0:
        return None
    prof = 0
    for m in re.finditer(r"[{}]", limpo[ini:]):
        prof += 1 if m.group(0) == "{" else -1
        if prof == 0:
            return ini + m.end()
    return None


def faixa(limpo, bruto, comeco_linha):
    """Do inicio de uma regra ate o fim do ULTIMO seletor irmao consecutivo."""
    linhas = limpo.split("\n")
    if comeco_linha > len(linhas):
        return None
    # **o offset do inicio daquela linha**
    ini = sum(len(l) + 1 for l in linhas[:comeco_linha - 1])
    fim = fim_do_bloco(limpo, ini)
    if fim is None:
        return None
    # **e agora os irmaos:** linhas nao vazias que comecam com `body.is-mini-player`
    while True:
        resto = limpo[fim:]
        m = re.match(r"\s*\n?((?:\s*)(body\.is-mini-player[^\n{]*\{[^\n]*\}|body\.is-mini-player[^\n{]*\{)\s*)", resto)
        if not m:
            break
        f2 = fim_do_bloco(limpo, fim + m.start(1))
        if f2 is None:
            break
        fim = f2
    return ini, fim


def main():
    bruto = io.open(CSS, encoding="utf-8", errors="surrogateescape").read()
    limpo = sem_comentarios_e_strings(bruto)
    linhas = bruto.split("\n")

    print("=" * 78)
    print("  APAGANDO AS CAMADAS ANTIGAS DO MINI PLAYER")
    print("=" * 78)
    print()

    # --- 1. as faixas a apagar, pela LINHA onde comecam ---------------------
    alvos = []
    for num, rotulo in ((1055, "FAIXA A - o bloco raiz antigo + os seletores irmaos"),
                        (1442, "FAIXA B - o remendo de 8 linhas")):
        t = faixa(limpo, bruto, num)
        if not t:
            print(f"  ** {rotulo}: nao consegui delimitar. Nao mexo.")
            return 1
        ini, fim = t
        li = limpo[:ini].count("\n") + 1
        lf = limpo[:fim].count("\n") + 1
        alvos.append((ini, fim, li, lf, rotulo))
        print(f"  {rotulo}")
        print(f"    linhas {li} a {lf}  ({fim - ini} caracteres)")
        # **a conferencia por conteudo** - o que TEM de estar la
        trecho = bruto[ini:fim]
        for marca in ("min-width: 420px", "display: none !important"):
            print(f"      contem `{marca}`? {marca in trecho}")
        print(f"      e o `body.is-mini-player .now-playing img`? "
              f"{'body.is-mini-player .now-player img' in trecho or 'now-playing img' in trecho}")
        print()

    # --- 2. apaga do FIM para o comeco, para os offsets nao mudarem ---------
    novo = bruto
    apagado_total = []
    for ini, fim, li, lf, rotulo in sorted(alvos, key=lambda a: -a[0]):
        apagado_total.append((rotulo, novo[ini:fim]))
        novo = novo[:ini] + novo[fim:]

    novo = re.sub(r"\n{4,}", "\n\n\n", novo)

    # --- 3. a prova negativa: o resultado fecha as chaves? ------------------
    prof = 0
    ok = True
    for m in re.finditer(r"[{}]", sem_comentarios_e_strings(novo)):
        prof += 1 if m.group(0) == "{" else -1
        if prof < 0:
            ok = False
            break
    print(f"  --- o resultado ---")
    print(f"    linhas: {len(bruto.split(chr(10)))} -> {len(novo.split(chr(10)))}")
    print(f"    chaves balanceadas? {ok and prof == 0}  (profundidade final {prof})")
    if not (ok and prof == 0):
        print("    ** NAO ESCREVO: o resultado tem chave desbalanceada.")
        return 1

    # --- 4. e as regras que sobraram ---------------------------------------
    limpo2 = sem_comentarios_e_strings(novo)
    print()
    print("  --- as regras `is-mini-player` que sobraram, por seletor ---")
    from collections import Counter
    c = Counter(re.findall(r"body\.is-mini-player[^\n{]*", limpo2))
    for sel, n in sorted(c.items(), key=lambda x: -x[1])[:10]:
        print(f"    {n}x  {sel.strip()[:66]}")
    print()

    # --- 5. escreve ---------------------------------------------------------
    shutil.copyfile(CSS, os.path.join(APP, "styles.css.antes-de-apagar-as-camadas"))
    for rotulo, trecho in apagado_total:
        nome = "mini-player-" + ("faixa-a" if "FAIXA A" in rotulo else "faixa-b") + "-apagado.txt"
        io.open(os.path.join(APP, "sondas", nome), "w",
                encoding="utf-8", errors="surrogateescape").write(trecho)
        print(f"  guardado: sondas\\{nome}  ({len(trecho)} b)")
    io.open(CSS, "w", encoding="utf-8", errors="surrogateescape").write(novo)
    print(f"  OK: styles.css escrito, {len(novo.split(chr(10)))} linhas")
    print("=" * 78)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
