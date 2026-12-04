"""O `#2524` — *o `<svg>` INTEIRO do home para a vitrine.*

=============================================================================
O PEDIDO — *e o operador disse-o da forma mais simples*
=============================================================================
> ### ***«qual a dificuldade de somente trocar o svg de la pelo do home e tudo
> ### se acerta»***

***E ele tem toda a razao.*** *Nao ha' dificuldade nenhuma — *e o erro foi meu:*

    ** o home ** ... ** `2` paths ** *— *`358` *(*o **X**) *+ `199` *(*as **duas setas**)*
    ** a vitrine ** *— *** `1` path ** *— *e eu deixei as **setas para tras**

> ### ***"E o `#2523`: *o erro e' o `querySelector('path')` — *devolve o **primeiro**
> ### *e eu nunca olhei para o segundo. *E' a `#101`: *duas ocorrencias, *e eu vi
> ### uma."***
>
> ### ***"E o `#2524`: *e o icone ficou **sem uma perna** — *porque as setas sao o
> ### `199`."***

=============================================================================
O QUE ESTA SONDA FAZ — *o `<svg>` **inteiro**, *nao um pedaco*
=============================================================================
    ** le o `<svg>` completo do `#player-shuffle` ** *— *os **dois** `path`, *o
       `viewBox`, *e **todos** os atributos, *verbatim

    ** e **substitui** o `<svg>` completo do `#vtr-shuffle`** *— *pela posicao

> ### ***"E a `#610`: *copiar o **bloco inteiro** *— *em vez de escolher dentro
> ### dele o que me pareceu importante."***

***E meia a meia:*** *os dois tem de ficar com o **mesmo** numero de `path` *e o
**mesmo** `viewBox` *— *e o `<button>` da vitrine **nao** muda.
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(RAIZ, "index.html")

print("=" * 100, flush=True)
print("  O `#2524` — *o `<svg>` inteiro do home para a vitrine*", flush=True)
print("=" * 100, flush=True)

texto = io.open(INDEX, encoding="utf-8").read()
print(f"\n  o `index.html` antes: {len(texto)} caracteres", flush=True)

# ===========================================================================
# 1. LER O `<svg>` COMPLETO DO HOME *—* *com TODOS os `path`*
# ===========================================================================
mHome = re.search(r'(<button id="player-shuffle"[^>]*>)(<svg\b[^>]*>.*?</svg>)', texto, re.S)
mVit = re.search(r'(<button id="vtr-shuffle"[^>]*>)(<svg\b[^>]*>.*?</svg>)', texto, re.S)

if not mHome or not mVit:
    print("\n  ** nao achei os dois botoes **", flush=True)
    print(f"     home: {'sim' if mHome else 'NAO'}   vitrine: {'sim' if mVit else 'NAO'}", flush=True)
    raise SystemExit(1)

svgHome = mHome.group(2)
svgVit = mVit.group(2)

def resumo(svg, nome):
    vb = re.search(r'viewBox="([^"]+)"', svg)
    ps = re.findall(r'<path\b[^>]*\bd="([^"]*)"', svg)
    print(f"  ** {nome} **", flush=True)
    print(f"     `viewBox` ....... `{vb.group(1) if vb else '?'}`", flush=True)
    print(f"     `path`s .......... ** {len(ps)} **", flush=True)
    for i, d in enumerate(ps):
        print(f"        {i+1}. ** {len(d)} ** ch   `{d[:48]}…`", flush=True)
    print(f"     tamanho do `<svg>`: {len(svg)} caracteres", flush=True)
    return vb.group(1) if vb else None, ps

print("\n  === 1. o `<svg>` do HOME ===", flush=True)
vbHome, psHome = resumo(svgHome, "home")
print("\n  === 2. o `<svg>` da VITRINE *(*antes*) ===", flush=True)
vbVit, psVit = resumo(svgVit, "vitrine")

# ===========================================================================
# 2. SUBSTITUIR O BLOCO INTEIRO
# ===========================================================================
print("\n  === 3. a substituicao ===", flush=True)
print(f"     o `<svg>` da vitrine passa a ser o do home, *verbatim*", flush=True)
print(f"     *— *{len(psVit)} `path` -> ** {len(psHome)} ** `path`", flush=True)

saida = texto[:mVit.start(2)] + svgHome + texto[mVit.end(2):]

bk = INDEX + ".antes-do-svg-do-home"
if not os.path.exists(bk):
    shutil.copy2(INDEX, bk)
    print(f"     copia de seguranca: `{os.path.basename(bk)}`", flush=True)
io.open(INDEX, "w", encoding="utf-8", newline="").write(saida)
print(f"     ** ESCRITO ** — {len(texto)} -> {len(saida)} caracteres", flush=True)

# ===========================================================================
# 3. A PROVA — *no ficheiro*
# ===========================================================================
depois = io.open(INDEX, encoding="utf-8").read()
print("\n  === 4. a prova, no ficheiro ===", flush=True)

mH2 = re.search(r'<button id="player-shuffle"[^>]*>(<svg\b[^>]*>.*?</svg>)', depois, re.S)
mV2 = re.search(r'<button id="vtr-shuffle"[^>]*>(<svg\b[^>]*>.*?</svg>)', depois, re.S)

if mH2 and mV2:
    a, b = mH2.group(1), mV2.group(1)
    print(f"     os dois `<svg>` sao ** identicos **: ** {a == b} **", flush=True)
    print(f"     tamanho: ** {len(a)} ** vs ** {len(b)} **", flush=True)
    pa = len(re.findall(r'<path\b', a)); pb = len(re.findall(r'<path\b', b))
    print(f"     `path`s: ** {pa} ** vs ** {pb} **   ** {'IGUAL' if pa == pb else 'DIFERENTE'} **", flush=True)
    temTorto = 'm7.5 10.723' in b
    print(f"     a vitrine tem o pedaco das setas: ** {temTorto} **", flush=True)

from collections import Counter
ca = Counter(re.findall(r'<svg[^>]*viewBox="([^"]+)"', texto))
cb = Counter(re.findall(r'<svg[^>]*viewBox="([^"]+)"', depois))
print(f"\n     total de `<svg>`: {sum(ca.values())} -> {sum(cb.values())}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** o `<svg>` copiado e' o **bloco inteiro** *— *nao um `path` escolhido a mao", flush=True)
print("    - e o `<button id=\"vtr-shuffle\">` **nao** foi tocado *— *nem os atributos, *nem o `aria-*`", flush=True)
print("    - e o `#player-shuffle` **nao** foi tocado", flush=True)
print("    - e as duas verificacoes sao: *`a == b` no ficheiro, *e os `path` contados", flush=True)
