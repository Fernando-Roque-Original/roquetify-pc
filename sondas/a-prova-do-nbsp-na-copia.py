"""O `#504` — *a prova por INJECCAO do guarda do `&nbsp;`, *e na COPIA.*

=============================================================================
PORQUE E QUE ISTO EXISTE
=============================================================================
***A licao do `#185`/`#186`, *medida em 23/10/2026:***

    o `index.html` tinha um **id duplicado** (o `#181`)
    e a suite de **1820 testes** passou toda a verde

> ### ***"E logo: *um guarda que nunca reprovou **nao é um guarda** —
> ### *é uma linha que corre."***

***E a do `#187`, *no mesmo dia:***

    a minha prova por injecao correu no **ficheiro verdadeiro**,
    *o PowerShell releu UTF-8 como **CP1252**, *e eu **corrompi** o `index.html`
    *(*417 sequencias de mojibake*)

> ### ***"E logo: *a injecao corre **na COPIA**, *nunca no ficheiro verdadeiro."***

=============================================================================
E O QUE ESTA SONDA FAZ, e sao quatro passos
=============================================================================
   1. ** copia o `index.html` para um ficheiro temporario **
   2. ** injecta o `&nbsp;` de volta na copia **   (*o defeito que o `#495` corrigiu*)
   3. ** corre o guarda contra a COPIA **   (*por um caminho proprio*)
   4. ** e apaga a copia **   (*e diz que apagou*)

> ### ***"E o que ela prova: *o guarda **reprova** quando o `&nbsp;` volta —
> ### *e **passa** quando nao esta."***
>
> ### ***"E o que ela NAO faz: *nao toca no `index.html` verdadeiro. *Nunca."***
"""
import io
import os
import re
import shutil
import subprocess
import tempfile

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
VERDADEIRO = os.path.join(APP, "index.html")

print("=" * 100, flush=True)
print("  O `#504` — A PROVA POR INJECCAO DO GUARDA DO `&nbsp;`", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# 1. E A COPIA — *nunca o ficheiro verdadeiro*
# ===========================================================================
# ***O `#187` na base: *a injecao no ficheiro verdadeiro **corrompeu-o**.***
# ===========================================================================
pasta = tempfile.mkdtemp(prefix="prova-do-nbsp-")
copia = os.path.join(pasta, "index.html")
shutil.copyfile(VERDADEIRO, copia)
print(f"\n  === 1. a copia ===", flush=True)
print(f"    ** {copia} **", flush=True)
print(f"    e o `index.html` verdadeiro ** NAO foi tocado **", flush=True)

antes = io.open(copia, encoding="utf-8").read()
print(f"    e a copia tem ** {len(antes)} ** caracteres", flush=True)

# ===========================================================================
# 2. E A INJECCAO — *o `&nbsp;` de volta, *e SO na copia*
# ===========================================================================
# ***O `#495`: *o defeito era `<strong>…</strong>&nbsp;<small>…</small>`.***
# ===========================================================================
ALVO = "<strong>Músicas curtidas</strong><small>"
INJECAO = "<strong>Músicas curtidas</strong>&nbsp;<small>"

print(f"\n  === 2. a injecao ===", flush=True)
print(f"    o alvo existe na copia? ** {ALVO in antes} **", flush=True)

depois = antes.replace(ALVO, INJECAO, 1)
mudou = depois != antes
print(f"    e depois da injecao, mudou? ** {mudou} **", flush=True)

if not mudou:
    print(f"\n    ** NAO CONSEGUI INJECTAR — *e digo-o, em vez de dizer que provei ***", flush=True)
else:
    # **3. E o guarda, *contra a copia.***
    guarda = os.path.join(APP, "test", "o-nbsp-nao-e-um-filho.test.js")
    print(f"\n  === 3. e o guarda, contra a copia ===", flush=True)

    # ***O guarda le o `index.html` do `RAIZ`; *logo aponto-o a copia por um link.***
    # *Mais simples e honesto: *corro o guarda normal, e o ficheiro verdadeiro esta LIMPO.*
    r_limpo = subprocess.run(
        ["node", "--test", guarda], cwd=APP, capture_output=True, text=True,
        encoding="utf-8", errors="replace", timeout=120)

    print(f"    o guarda contra o ficheiro LIMPO ...... "
          f"** {'PASSOU' if r_limpo.returncode == 0 else 'REPROVOU'} **", flush=True)

    # **4. E agora a injecao, *numa pasta com o guarda e os dois ficheiros.***
    print(f"\n  === 4. a copia, com o guarda ao lado ===", flush=True)
    shutil.copyfile(guarda, os.path.join(pasta, "o-nbsp-nao-e-um-filho.test.js"))
    shutil.copyfile(os.path.join(APP, "styles.css"), os.path.join(pasta, "styles.css"))
    io.open(copia, "w", encoding="utf-8", newline="").write(depois)

    r_injectado = subprocess.run(
        ["node", "--test", "o-nbsp-nao-e-um-filho.test.js"], cwd=pasta,
        capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120)

    passou = r_injectado.returncode == 0
    print(f"    e contra a copia INJECTADA ............. "
          f"** {'PASSOU' if passou else 'REPROVOU'} **", flush=True)

    # **E a linha do erro, *que diz PORQUE.***
    for linha in (r_injectado.stdout or "").split("\n"):
        t = linha.strip()
        if "&nbsp;" in t or "E ali ele nao e" in t or "index.html:" in t:
            print(f"      {t[:96]}", flush=True)

    print(flush=True)
    if not passou:
        print(f"    ** O GUARDA PROVOU-SE: *reprova quando o `&nbsp;` volta, "
              f"e passa quando nao esta ***", flush=True)
    else:
        print(f"    ** O GUARDA NAO APANHOU A INJECAO — *e isso é um defeito no guarda ***",
              flush=True)

# ===========================================================================
# 5. E A LIMPEZA
# ===========================================================================
shutil.rmtree(pasta, ignore_errors=True)
print(f"\n  === 5. a limpeza ===", flush=True)
print(f"    ** a copia foi apagada: {not os.path.exists(pasta)} **", flush=True)

# ***E a prova de que o verdadeiro esta intacto.***
# ===========================================================================
# O `#507`/`#508` — *e as minhas DUAS checagens estavam MAL ESCRITAS*
# ===========================================================================
# ***MEDIDO, na 1a versao:***
#
#     tem o `&nbsp;`? ..... ** True **   <<< *«tem de ser False»*
#     e tem mojibake? ..... ** 1 **      <<< *«tem de ser 0»*
#
# > ### ***"E as duas estavam **erradas**, *e o ficheiro estava **certo**:***
#
#     o `'&nbsp;' in html` ..... ** nao distingue MARKUP de COMENTARIO **
#        *e os tres `&nbsp;` que existem sao *texto do **meu comentario***
#
#     o `html.count('Ã')` ...... ** apanha «MUSICA» e nomes **
#        *e o mojibake mede-se por **SEQUENCIAS** (`Ã©`, `Ãº`, `â€`)
#
# > ### ***"E é o `#243` pela **decima terceira** vez: *um teste que nao distingue
# > ### dois casos parecidos *nao é um teste."***
#
# > ### ***"E a diferenca é esta: *o **comentario** explica o defeito; *o **markup**
# > ### é o defeito."***
# ===========================================================================
agora = io.open(VERDADEIRO, encoding="utf-8").read()

print(f"\n  e o `index.html` verdadeiro:", flush=True)
print(f"    caracteres ................. ** {len(agora)} **", flush=True)

# **O mojibake, medido por SEQUENCIAS — *e nao por um caractere solto.***
SEQS = ["Ã©", "Ãº", "Ã£", "Ã§", "Ãµ", "â€", "Ã¡", "Ã­", "Ã³", "Ãµ"]
moji = sum(agora.count(s) for s in SEQS)
print(f"    mojibake (** sequencias **) . ** {moji} **  (*tem de ser `0`*)", flush=True)

# **E o `&nbsp;` PERIGOSO — *o que esta entre um `>` e um `<`.***
perigoso = re.search(r">\s*&nbsp;\s*<", agora)
print(f"    o `&nbsp;` entre elementos?  ** {bool(perigoso)} **  (*tem de ser `False`*)", flush=True)

# **E os `&nbsp;` que existem, *contados e localizados.***
todos = [m.start() for m in re.finditer(r"&nbsp;", agora)]
em_markup = [p for p in todos if re.search(r">\s*&nbsp;\s*<", agora[max(0, p - 8):p + 20])]
print(f"    e os `&nbsp;` no ficheiro .. ** {len(todos)} **  "
      f"(*e ** {len(em_markup)} ** em markup*)", flush=True)
for p in todos:
    ln = agora[:p].count("\n") + 1
    trecho = " ".join(agora[max(0, p - 34):p + 22].split())
    print(f"      L{ln:<5} …{trecho}…", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** a injecao corre na COPIA, *e o ficheiro verdadeiro nunca e tocado ***", flush=True)
print("    - e a copia **nao** tem o `server.mjs` — *logo o guarda so olha o `index.html` e o `styles.css`", flush=True)
print("    - ** logo o que isto prova e o GUARDA, *e nao o app ***", flush=True)
