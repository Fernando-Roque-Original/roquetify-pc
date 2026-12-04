"""APAGAR O BLOCO ANTIGO DO MINI PLAYER - com a fronteira CONFERIDA antes de cortar.

POR QUE ESTE SCRIPT EXISTE
=============================================================================
**Hoje eu ja quebrei este arquivo uma vez** cortando por offset calculado sobre
um texto SEM comentarios, e aplicando o corte no texto COM comentarios - *e ele
spliceou duas linhas no meio.*

> *A licao foi escrita no cofre: a deteccao exige um caminhador que conheca
> comentarios, e nao contagem crua de chaves.*

O QUE ELE VAI APAGAR
=============================================================================
O bloco `body.is-mini-player` ANTIGO, de `L1055` ate o fim do ultimo seletor
`is-mini-player` que o pertence (`L1449`).

**E por que ele PODE sair:** *o bloco novo (`L2414+`) e a versao consolidada
dele* - mesma estrutura, mesmos seletores, e ainda com as tres variantes de
`data-mini`. **O antigo nao tem nada que o novo nao tenha** - *exceto tres
valores, e sao eles que fazem o defeito:*

    L1055  min-width: 420px          <- trava a pagina na largura da janela
    L1145  align-content: center     <- centraliza a arte
    L1146  justify-items: center     <- e a estica

COMO ELE CONFERE A FRONTEIRA - e nao confia
=============================================================================
1. **acha o comeco** pela linha exata `body.is-mini-player {`;
2. **conta as chaves** a partir dali, IGNORANDO comentarios e strings;
3. **corta quando a profundidade volta a zero** - o fim daquele bloco;
4. e entao **avanca pelos seletores irmaos** (`body.is-mini-player ...`) que
   estao logo depois, ate encontrar uma linha que NAO seja deles;
5. **imprime o que vai apagar**, e as primeiras e ultimas linhas;
6. e so entao escreve - com o backup do arquivo inteiro.
"""

import io
import os
import re
import shutil

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
CSS = os.path.join(APP, "styles.css")


def sem_comentarios_e_strings(s):
    """Troca o CONTEUDO de comentarios e strings por espaco, preservando o resto.

    **Nao remove: substitui caractere por caractere.** *Assim os offsets e as
    linhas continuam iguais aos do texto original - que foi o erro de hoje.*
    """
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
                saida[k] = " "
            i = j
        elif s[i] in "\"'":
            aspas = s[i]
            j = i + 1
            while j < n and s[j] != aspas:
                if s[j] == "\\":
                    j += 1
                if s[j] != "\n":
                    saida[j] = " "
                j += 1
            i = j + 1
        else:
            i += 1
    return "".join(saida)


def fim_do_bloco(limpo, inicio):
    """O indice do fecha-chaves que zera a profundidade, a partir de `inicio`."""
    prof = 0
    achou_abre = False
    for m in re.finditer(r"[{}]", limpo[inicio:]):
        if m.group(0) == "{":
            prof += 1
            achou_abre = True
        else:
            prof -= 1
            if achou_abre and prof == 0:
                return inicio + m.end()
    return None


def main():
    bruto = io.open(CSS, encoding="utf-8", errors="surrogateescape").read()
    linhas = bruto.split("\n")
    limpo = sem_comentarios_e_strings(bruto)

    # --- 1. o comeco: a linha exata do bloco antigo -------------------------
    # **a PRIMEIRA ocorrencia e a antiga** (L1055); a nova esta bem depois.
    alvo = re.compile(r"^body\.is-mini-player \{\s*$", re.M)
    ocorrencias = [m.start() for m in alvo.finditer(limpo)]
    print("=" * 78)
    print("  APAGANDO O BLOCO ANTIGO DO MINI PLAYER")
    print("=" * 78)
    print()
    print(f"  blocos `body.is-mini-player {{` encontrados: {len(ocorrencias)}")
    for i, o in enumerate(ocorrencias, 1):
        print(f"    #{i} na linha {limpo[:o].count(chr(10)) + 1}")
    if len(ocorrencias) < 2:
        print("  ** esperava DOIS blocos. Nao mexo.")
        return 1

    inicio = ocorrencias[0]
    linha_ini = limpo[:inicio].count("\n") + 1

    # --- 2. o fim do bloco --------------------------------------------------
    fim_bloco = fim_do_bloco(limpo, inicio)
    if fim_bloco is None:
        print("  ** a profundidade nao voltou a zero. Nao mexo.")
        return 1
    linha_fim_bloco = limpo[:fim_bloco].count("\n") + 1

    # --- 3. e os seletores IRMAOS logo depois ------------------------------
    # *eles comecam com `body.is-mini-player` e nao sao o bloco novo*
    resto = limpo[fim_bloco:]
    fim = fim_bloco
    for linha in re.finditer(r"[^\n]*\n", resto):
        texto = linha.group(0).strip()
        if not texto:
            fim = fim_bloco + linha.end()
            continue
        if texto.startswith("body.is-mini-player") or texto.startswith("/*"):
            fim = fim_bloco + linha.end()
            # **um seletor pode continuar na linha seguinte** - entao varre ate
            # a chave que fecha AQUELE bloco
            pedaco = limpo[fim_bloco:fim]
            if "{" in pedaco and "}" not in pedaco:
                f2 = fim_do_bloco(limpo, fim_bloco)
                if f2:
                    fim = f2
            continue
        break

    linha_fim = limpo[:fim].count("\n") + 1
    trecho = bruto[inicio:fim]

    print()
    print(f"  --- o que vai ser apagado: linhas {linha_ini} a {linha_fim} ---")
    print(f"  ({len(trecho)} caracteres, {linha_fim - linha_ini + 1} linhas)")
    print()
    print("  as 4 primeiras linhas:")
    for l in trecho.split("\n")[:4]:
        print(f"    | {l[:88]}")
    print("  ...")
    print("  as 4 ultimas linhas:")
    for l in trecho.split("\n")[-4:]:
        print(f"    | {l[:88]}")
    print()

    # **a prova negativa do corte:** o trecho tem de conter os tres culpados
    for marca in ("min-width: 420px", "align-content: center", "justify-items: center"):
        tem = marca in trecho
        print(f"    contem `{marca}`? {tem}")
    print()

    # --- 4. escreve ---------------------------------------------------------
    novo = bruto[:inicio] + bruto[fim:]
    # limpa as linhas em branco que sobram
    novo = re.sub(r"\n{4,}", "\n\n\n", novo)

    # **backup antes** - e um nome que diz o que e
    destino_backup = os.path.join(APP, "styles.css.antes-de-apagar-o-bloco-antigo")
    shutil.copyfile(CSS, destino_backup)
    print(f"  backup: {os.path.basename(destino_backup)} ({os.path.getsize(destino_backup)} bytes)")

    apagado = os.path.join(APP, "sondas", "mini-player-bloco-antigo-apagado.txt")
    io.open(apagado, "w", encoding="utf-8", errors="surrogateescape").write(trecho)
    print(f"  o trecho apagado: {os.path.basename(apagado)} ({len(trecho)} bytes)")

    # **nao escreve ainda: confere a contagem de chaves do resultado**
    prof = 0
    ok = True
    for m in re.finditer(r"[{}]", sem_comentarios_e_strings(novo)):
        prof += 1 if m.group(0) == "{" else -1
        if prof < 0:
            ok = False
            break
    print(f"  o arquivo resultante fecha as chaves? {ok and prof == 0} (profundidade final {prof})")
    if not (ok and prof == 0):
        print("  ** NAO ESCREVO: o resultado tem chave desbalanceada.")
        return 1

    io.open(CSS, "w", encoding="utf-8", errors="surrogateescape").write(novo)
    print(f"  OK: styles.css agora tem {len(novo.split(chr(10)))} linhas "
          f"(antes {len(linhas)})")
    print("=" * 78)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
