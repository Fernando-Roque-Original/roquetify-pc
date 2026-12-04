"""O `#2514` — *o «ordem aleatoria» da vitrine passa a ser o do home.*

=============================================================================
O PEDIDO
=============================================================================
> ### ***«dentro da vitrine agora altera o icon de ordem aleatoria pelo mesmo
> ### que ta no home»***

***E eu localizei os dois*** *— *os dois em `index.html`:*

    ** `L542` ** *— *o do **HOME** *(*`#player-shuffle`)* *— *`viewBox ** `0 0 16 16` **
    ** `L968` ** *— *o da **VITRINE** *(*`#vtr-shuffle`)* *— *`viewBox ** `0 0 16 19` **

=============================================================================
E SÃO DIFERENTES — *e eu medi*
=============================================================================
    ** o do HOME ** ... *`d` de ** `358` ** caracteres* *— *e tem **dois** cruzamentos*
    ** o da VITRINE ** *— *o **mesmo** desenho *mais um **terceiro** bocado:*
        ` m7.5 10.723.98-1.167.957 1.14a2.25 2.25 0 0 0 1.724.804h1.947…`

***E e' por isso que o `viewBox` e' `16 19`*** *— *mais **alto** *— *para caber o
bocado extra.*

> ### ***"E e' por isso que se veem diferentes: *o da vitrine tem **tres** setas
> ### *(*duas pontas de cada lado*) *e o do home tem **duas**."***
>
> ### ***"E o `#176` esta' a valer: *a forma **certa** ja' esta' no ficheiro —
> ### *no `L542` — *e e' so' **copia-la** para o `L968`."***

=============================================================================
O QUE ESTA SONDA FAZ — *e ela NAO escreve no app*
=============================================================================
***Mostra os dois `d` lado a lado*** *— *para o operador ver o que muda *— *e
**guarda** o `d` do home em ficheiro, *para a troca ser **verbatim** *e nao
reescrita a mao.
"""
import io
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(RAIZ, "index.html")
SAIDA = os.path.join(RAIZ, "backups", "os-prints")
os.makedirs(SAIDA, exist_ok=True)

print("=" * 100, flush=True)
print("  O `#2514` — *o «ordem aleatoria» da vitrine*", flush=True)
print("=" * 100, flush=True)

linhas = io.open(INDEX, encoding="utf-8").read().splitlines()

alvos = {}
for n in (542, 968):
    l = linhas[n - 1]
    m = re.search(r"<svg\b[^>]*>.*?</svg>", l, re.S)
    if not m:
        print(f"  ** a L{n} nao tem `<svg>` **", flush=True)
        continue
    s = m.group(0)
    vb = re.search(r'viewBox="([^"]+)"', s)
    d = re.search(r'd="([^"]+)"', s)
    ident = re.search(r'id="([^"]+)"', l)
    rot = re.search(r'aria-label="([^"]+)"', l)
    alvos[n] = {
        "linha": n,
        "id": ident.group(1) if ident else None,
        "rotulo": rot.group(1) if rot else None,
        "viewBox": vb.group(1) if vb else None,
        "d": d.group(1) if d else None,
        "svg": s,
    }

print("\n  === os dois, *medidos* ===\n", flush=True)
for n, a in sorted(alvos.items()):
    print(f"  ** L{n} **  `id={a['id']}`  «{a['rotulo']}»", flush=True)
    print(f"     `viewBox`: ** `{a['viewBox']}` **", flush=True)
    print(f"     o `d` tem ** {len(a['d']) if a['d'] else 0} ** caracteres", flush=True)
    if a["d"]:
        print(f"     `{a['d'][:76]}…`", flush=True)
    print(flush=True)

# ***que `d` e' o do home e qual e' o da vitrine***
home = alvos.get(542, {}).get("d")
vitrine = alvos.get(968, {}).get("d")

if home and vitrine:
    print("  === a diferenca ===", flush=True)
    print(f"     o do **home** tem ** {len(home)} ** caracteres", flush=True)
    print(f"     o da **vitrine** tem ** {len(vitrine)} ** caracteres", flush=True)
    print(f"     *— *o da vitrine e' **mais longo** por ** {len(vitrine) - len(home)} ** caracteres", flush=True)
    # ***o que a vitrine tem a mais***
    extra = vitrine.replace(home.replace("z", "z"), "") if home in vitrine else None
    if home.rstrip("z") in vitrine:
        print("     *— *e confirma-se: *o da vitrine **contem** o do home *mais um bocado", flush=True)
    else:
        # ***procura o prefixo comum***
        k = 0
        while k < min(len(home), len(vitrine)) and home[k] == vitrine[k]:
            k += 1
        print(f"     *— *prefixo comum: ** {k} ** caracteres", flush=True)
        print(f"        e depois o home segue com: `{home[k:k+50]}`", flush=True)
        print(f"        e a vitrine segue com:   `{vitrine[k:k+50]}`", flush=True)

    # ***guardar o `d` do home, *para a troca ser verbatim***
    with io.open(os.path.join(SAIDA, "shuffle-do-home.txt"), "w", encoding="utf-8", newline="") as f:
        f.write(home)
    print(f"\n  o `d` do home guardado em `backups/os-prints/shuffle-do-home.txt`", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO altera o app ***", flush=True)
print("    - e o `d` e' **lido do ficheiro**, *nao reescrito a mao", flush=True)
print("    - e sao **dois** sitios: *`L542` (home) *e `L968` (vitrine)", flush=True)
