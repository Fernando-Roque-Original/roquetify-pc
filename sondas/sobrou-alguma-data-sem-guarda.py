"""Sobrou algum `new Date(x)` sem guarda no `app.js`?

=============================================================================
O `#115` — *a mesma correccao aplicada a UM sitio, e o outro ficou*
=============================================================================
***MEDIDO em 23/10/2026:***

    ** 2 EXCECAO(OES) ao carregar: RangeError: Invalid time value **

***E a causa era a `montarStatsDoHistorico`:***

    resumo.desde && resumo.ate               <<< testa se EXISTE
    fmt.format(new Date(resumo.desde))       <<< e o `Intl.format` LANCA

> ### ***"E o `app.js` ja tinha a guarda — *a `entradaComDataValida`, com o
> ### comentario a dizer «`Intl.format(x)` LANÇAM com data invalida»."***

=============================================================================
E ESTA SONDA E A PROVA NEGATIVA
=============================================================================
> ### ***"Nao basta corrigir um: *e preciso varrer o ficheiro e ver se **sobrou** outro."***

***Ela lista TODA a construcao de `Date` com argumento, *e diz se a linha usa a
guarda ou nao.***

***E ignora os comentarios** — *porque um comentario que **explica** o defeito
nao e o defeito.*
"""
import io
import os
import re

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAMINHO = os.path.join(APP, "src", "app.js")

print("=" * 100, flush=True)
print("  SOBROU ALGUM `new Date(x)` SEM GUARDA?", flush=True)
print("=" * 100, flush=True)

fonte = io.open(CAMINHO, encoding="utf-8", errors="replace").read()

# **Tiro os comentarios, MANTENDO as linhas** - *para o numero da linha nao mentir.*
sem_bloco = re.sub(r"/\*[\s\S]*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), fonte)
linhas = sem_bloco.split("\n")

# ===========================================================================
# E QUEM MONTA DATAS COM ARGUMENTO
# ===========================================================================
# ***`new Date()` sem argumento e o AGORA — *e nunca lanca.*** *Logo so interessa
# o que leva argumento, *porque e esse que pode receber lixo.*
achados = []
for i, linha in enumerate(linhas, 1):
    if re.match(r"^\s*//", linha):
        continue
    for m in re.finditer(r"new Date\s*\(([^)]*)\)", linha):
        arg = m.group(1).strip()
        if not arg:
            continue    # ** o AGORA, que nunca lanca. **
        # **E a linha usa a guarda?** - *ou a construcao esta dentro dela.*
        #
        # =====================================================================
        # O FALSO POSITIVO — *e a minha propria prova negativa que o avisou*
        # =====================================================================
        # ***A 1a versao olhava so para TRAS (12 linhas acima), e deu:***
        #
        #     L927   protegido       new Date(valor)
        #     L935 ** SEM GUARDA **  new Date(texto)
        #
        # > ### ***"E a `L935` esta DENTRO da `entradaComDataValida` — *e a
        # > ### guarda dela e a linha SEGUINTE: `Number.isFinite(d.getTime())`."***
        # > ### ***"O `Number.isFinite` so pode vir DEPOIS de construir a data."***
        #
        # ***Logo o varrer tem de olhar para os DOIS lados.***
        #
        # > ### ***"E e a licao do `#84`: *a sonda tem de comparar com o que o
        # > ### codigo PROMETE, *e nao com o que eu lembro."***
        # =====================================================================
        antes = "\n".join(linhas[max(0, i - 12):i])
        depois = "\n".join(linhas[i:i + 4])
        protegido = (
            "Number.isFinite" in linha or "isNaN" in linha
            or "Number.isFinite" in depois or "isNaN" in depois
            or "entradaComDataValida" in antes
            or "try" in antes
        )
        achados.append((i, linha.strip()[:80], arg[:40], protegido))

print(f"\n  --- as construcoes com ARGUMENTO ---", flush=True)
for ln, texto, arg, protegido in achados:
    marca = "  protegido" if protegido else "** SEM GUARDA **"
    print(f"    L{ln:<5} {marca:18} new Date({arg})", flush=True)
    print(f"           {texto}", flush=True)

desprotegidos = [a for a in achados if not a[3]]
print(f"\n  ** {len(achados)} construcoes com argumento · "
      f"{len(desprotegidos)} SEM guarda **", flush=True)

# ===========================================================================
# E O QUE FORMATA DATAS — *que e onde o `RangeError` nasce*
# ===========================================================================
print(f"\n  --- e os sitios que FORMATAM (e onde o `RangeError` nasce) ---", flush=True)
formatadores = 0
for i, linha in enumerate(linhas, 1):
    if re.match(r"^\s*//", linha):
        continue
    if re.search(r"\.format\s*\(|toISOString\s*\(|toLocaleDate", linha):
        volta = "\n".join(linhas[max(0, i - 14):i])
        usa_guarda = ("entradaComDataValida" in linha or "entradaComDataValida" in volta
                      or "dataValida" in linha or "Number.isFinite" in linha)
        formatadores += 1
        marca = "  protegido" if usa_guarda else "** SEM GUARDA **"
        print(f"    L{i:<5} {marca:18} {linha.strip()[:74]}", flush=True)
print(f"  ** {formatadores} sitio(s) **", flush=True)

print(flush=True)
if not desprotegidos:
    print("  ** NENHUMA data sem guarda — e a varredura cobre os dois lados. **", flush=True)
else:
    print(f"  ** ATENCAO: {len(desprotegidos)} sem guarda **", flush=True)
print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - isto le TEXTO: *nao prova o comportamento em execucao*", flush=True)
print("    - e uma guarda a 12 linhas de distancia conta — *o que pode dar falso", flush=True)
print("      «protegido» se as 12 linhas forem de OUTRA funcao*", flush=True)
print("    - ** quem prova o comportamento e a `a-pagina-carrega-sem-excecao.py` **", flush=True)
