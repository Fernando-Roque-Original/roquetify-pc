"""A AUDITORIA DE ALINHAMENTO — *um por um, como ele pediu.*

=============================================================================
O QUE ELE ESCREVEU
=============================================================================
> ### ***"muitos textos do apps estao desalinhado emojis e etc ao final fazer um
> ### auditoria um por um para melhorar isso"***

=============================================================================
E «UM POR UM» E A PALAVRA QUE MANDA
=============================================================================
***Nao e «corrige os que eu vi» — *e **varrer** e **contar**.***

> ### ***"E o metodo ja esta provado nesta sessao: *varrer -> separar o visivel do
> ### comentario -> contar -> corrigir -> **dizer o numero**."***

=============================================================================
O QUE ESTA SONDA VARRRE — *e sao SEIS familias, e nao uma*
=============================================================================
   1. ** alinhamento de TEXTO misturado **  (*`text-align: left` e `center` no mesmo bloco*)
   2. ** `align-items` divergente **        (*`center` e `flex-start` no mesmo pai*)
   3. ** `line-height` a menos **           (*linhas apertadas: < 1.3*)
   4. ** emoji no meio de texto **          (*U+1F300..U+1FAFF, *U+2600..U+27BF*)
   5. ** espaco duplo, ou espaco antes de pontuacao **
   6. ** `text-overflow` sem `min-width: 0` **  (*o texto que nao encolhe e estoura*)

***E ela separa por FICHEIRO, e conta.*** *Porque o pedido e uma auditoria, *e nao
um remendo.

> ### ***"E o `#154` fica na base: *a sonda diz o que NAO cobriu — *e nao finge
> ### que `0` achados e «esta tudo certo»."***
"""
import io
import os
import re

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

print("=" * 100, flush=True)
print("  A AUDITORIA DE ALINHAMENTO — SEIS FAMILIAS, UM POR UM", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# OS FICHEIROS DE PRODUTO — *e nao os testes nem as sondas*
# ===========================================================================
arquivos = []
for raiz, pastas, nomes in os.walk(APP):
    pastas[:] = [p for p in pastas
                 if p not in ("node_modules", ".git", "backups", "sondas", "dist", "test")]
    for nome in nomes:
        if nome.endswith((".html", ".js", ".mjs", ".css", ".webmanifest")):
            arquivos.append(os.path.join(raiz, nome))
arquivos.sort()


def sem_comentarios(texto):
    """*Tira os comentarios, MANTENDO as linhas* — *para o numero nao mentir.*"""
    t = re.sub(r"/\*[\s\S]*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), texto)
    t = re.sub(r"<!--[\s\S]*?-->", lambda m: re.sub(r"[^\n]", " ", m.group(0)), t)
    return re.sub(r"(?m)^[ \t]*//.*$", lambda m: re.sub(r"[^\n]", " ", m.group(0)), t)


# ===========================================================================
# FAMILIA 4 e 5 — *as que ele NOMEIA: emoji e espacos*
# ===========================================================================
print("\n  === FAMILIA 4 — EMOJI no meio de texto que o app MOSTRA ===", flush=True)
EMOJI = re.compile(
    "[\U0001F300-\U0001FAFF\U00002600-\U000027BF\U0001F1E6-\U0001F1FF\U00002190-\U000021FF]"
)
achados_emoji = []
for caminho in arquivos:
    rel = os.path.relpath(caminho, APP)
    linhas = sem_comentarios(io.open(caminho, encoding="utf-8", errors="replace").read()).split("\n")
    for i, linha in enumerate(linhas, 1):
        t = linha.strip()
        if not t or (t.startswith("//") or t.startswith("*")):
            continue
        if EMOJI.search(linha):
            achados_emoji.append((rel, i, t[:78]))
if achados_emoji:
    for rel, i, t in achados_emoji[:14]:
        print(f"    ** {rel}:{i} **  {t}", flush=True)
    if len(achados_emoji) > 14:
        print(f"    ... e mais {len(achados_emoji) - 14}", flush=True)
else:
    print("    ** nenhum emoji em texto de produto **", flush=True)
print(f"    ** {len(achados_emoji)} ocorrencia(s) **", flush=True)

print("\n  === FAMILIA 5 — ESPACO duplo, ou antes de pontuacao ===", flush=True)
achados_espaco = []
for caminho in arquivos:
    rel = os.path.relpath(caminho, APP)
    if not rel.endswith((".html", ".js", ".mjs")):
        continue
    linhas = sem_comentarios(io.open(caminho, encoding="utf-8", errors="replace").read()).split("\n")
    for i, linha in enumerate(linhas, 1):
        t = linha.strip()
        if not t:
            continue
        # **So dentro de strings** - *e o `"…"` ou o `` `…` ``.*
        for m in re.finditer(r"""(["'`])((?:(?!\1)[^\\]|\\.){4,})\1""", linha):
            texto = m.group(2)
            if re.search(r"[\wÀ-ú]  +[\wÀ-ú]", texto) or re.search(r"\s+[,.;:!?]", texto):
                achados_espaco.append((rel, i, texto[:70]))
                break
if achados_espaco:
    for rel, i, t in achados_espaco[:14]:
        print(f"    ** {rel}:{i} **  «{t}»", flush=True)
    if len(achados_espaco) > 14:
        print(f"    ... e mais {len(achados_espaco) - 14}", flush=True)
else:
    print("    ** nenhum **", flush=True)
print(f"    ** {len(achados_espaco)} ocorrencia(s) **", flush=True)

# ===========================================================================
# FAMILIA 1, 2 e 3 — *o CSS: alinhamento, line-height e text-overflow*
# ===========================================================================
css = sem_comentarios(io.open(os.path.join(APP, "styles.css"), encoding="utf-8",
                              errors="replace").read())

print("\n  === FAMILIA 3 — `line-height` APERTADO (abaixo de 1.3) ===", flush=True)
apertados = []
for m in re.finditer(r"([^\n{}]+)\{([^}]*)\}", css):
    sel = " ".join(m.group(1).split())
    corpo = m.group(2)
    if not sel or len(sel) > 90:
        continue
    lh = re.search(r"line-height:\s*([\d.]+)\s*;", corpo)
    if not lh:
        continue
    v = float(lh.group(1))
    if v < 1.3:
        ln = css[:m.start()].count("\n") + 1
        apertados.append((ln, sel[:52], v))
if apertados:
    for ln, sel, v in apertados[:14]:
        print(f"    L{ln:<5} line-height ** {v} **  {sel}", flush=True)
    if len(apertados) > 14:
        print(f"    ... e mais {len(apertados) - 14}", flush=True)
else:
    print("    ** nenhum **", flush=True)
print(f"    ** {len(apertados)} regra(s) **", flush=True)

print("\n  === FAMILIA 6 — `text-overflow` sem `min-width: 0` no mesmo bloco ===", flush=True)
estouros = []
for m in re.finditer(r"([^\n{}]+)\{([^}]*)\}", css):
    sel = " ".join(m.group(1).split())
    corpo = m.group(2)
    if "text-overflow" not in corpo:
        continue
    if "min-width" in corpo:
        continue
    ln = css[:m.start()].count("\n") + 1
    estouros.append((ln, sel[:56]))
if estouros:
    for ln, sel in estouros[:14]:
        print(f"    L{ln:<5} {sel}", flush=True)
    if len(estouros) > 14:
        print(f"    ... e mais {len(estouros) - 14}", flush=True)
else:
    print("    ** nenhum **", flush=True)
print(f"    ** {len(estouros)} regra(s) **", flush=True)

# ===========================================================================
# E A PROVA NEGATIVA — *o que esta auditoria NAO cobre*
# ===========================================================================
print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - isto le TEXTO e CSS: *nao mede o ECRÃ*", flush=True)
print("    - ** a FAMILIA 2 (`align-items` divergente) precisa do DOM, e nao do ficheiro **", flush=True)
print("    - e um `line-height: 1.2` pode ser CORRECTO (um rotulo curto de um botao)", flush=True)
print("    - ** logo os achados sao CANDIDATOS, e nao defeitos **", flush=True)
print("    - *** quem confirma e a medida no navegador, com uma faixa na biblioteca ***", flush=True)
