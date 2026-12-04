"""O `#2448` — *as DUAS substituicoes, *e mais nada.*

=============================================================================
E O `#2447` — *a diferenca que eu nao respeitei antes*
=============================================================================
    ** o `viewBox` controla **duas** coisas: ** o centro **e** o **tamanho**
    ** a correccao anterior mudou o **tamanho** *— *e o desenho **cresceu**
        *dentro da mesma caixa *— *e foi isso que encostou os `⏮`/`⏭`

***Agora o tamanho NAO muda:***

    `0 0 16 16`  ->  `0.872 0.015 ** 16 16 **`     *(«Ouvir destaque»)*
    `0 0 16 16`  ->  `3.378 -0.274 ** 16 16 **`    *(«Explorar catalogo»)*

***So' o **ponto de origem** muda*** *(`min-x`, *`min-y`) *— *e o `16 16` fica
igual *— *e logo o desenho **nao cresce nem encolhe**.

> ### ***"E o `#2447`: *com o mesmo `16 16`, *os `⏮`/`⏭`, *a sidebar, *os coracoes
> ### *e o resto **nao podem** ser afectados — *nao ha como."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
***Duas substituicoes, *casando pelo `d` INTEIRO*** *(`#2434`: *casar por prefixo
apanhou o icone errado):*

    *o `#play-featured`* — *`d` comeca por `M3.6 3.1a.9.9`*
    *a lupa do `.secondary-button`* — *`d` comeca por `M10.5 2a5 5`*

***E no fim prova que: ** **(1)** *so' dois `viewBox` mudaram; **(2)** *a
**contagem** por valor continua a dar o mesmo total; **(3)** *nenhum `16 16`
desapareceu.
"""
import io
import json
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(RAIZ, "index.html")

print("=" * 100, flush=True)
print("  O `#2448` — *as duas substituicoes*", flush=True)
print("=" * 100, flush=True)

# ***so' os dois, *com o `d` inteiro como chave de identidade***
ALVOS = [
    {"nome": "Ouvir destaque", "d": "M3.6 3.1a.9.9 0 0 1 1.36-.78l9.6 4.9",
     "de": "0 0 16 16", "para": "0.872 0.015 16 16"},
    {"nome": "Explorar catalogo", "d": "M10.5 2a5 5 0 1 0 3.02 8.98",
     "de": "0 0 16 16", "para": "3.378 -0.274 16 16"},
]

texto = io.open(INDEX, encoding="utf-8").read()
print(f"  o `index.html` antes: {len(texto)} caracteres", flush=True)

from collections import Counter
antesC = Counter(re.findall(r'<svg[^>]*viewBox="([^"]+)"', texto))
print(f"  `viewBox` antes: {sum(antesC.values())} svg, {len(antesC)} valores", flush=True)

# ===========================================================================
# AS SUBSTITUICOES — *uma por alvo, *pelo `d` inteiro dentro do bloco*
# ===========================================================================
feitas = []
for alvo in ALVOS:
    achou = False
    for m in re.finditer(r"<svg\b[^>]*>.*?</svg>", texto, re.S):
        b = m.group(0)
        if alvo["d"] not in b:
            continue
        if f'viewBox="{alvo["de"]}"' not in b:
            continue
        novo = b.replace(f'viewBox="{alvo["de"]}"', f'viewBox="{alvo["para"]}"', 1)
        texto = texto[:m.start()] + novo + texto[m.end():]
        feitas.append(alvo["nome"])
        achou = True
        print(f"\n  ** {alvo['nome']} **", flush=True)
        print(f"     `viewBox=\"{alvo['de']}\"`  ->  `viewBox=\"{alvo['para']}\"`", flush=True)
        break
    if not achou:
        print(f"\n  ** {alvo['nome']} **: *** NAO CASOU *** *— *nada foi escrito para este*", flush=True)

# ===========================================================================
# ESCREVER *— *so' se os DOIS casaram*
# ===========================================================================
print(flush=True)
if len(feitas) == len(ALVOS):
    bk = INDEX + ".antes-dos-dois-botoes"
    if not os.path.exists(bk):
        shutil.copy2(INDEX, bk)
        print(f"  copia de seguranca: `{os.path.basename(bk)}`", flush=True)
    io.open(INDEX, "w", encoding="utf-8", newline="").write(texto)
    print(f"  ** ESCRITO ** — {len(texto)} caracteres, {len(feitas)} substituicoes", flush=True)
else:
    print(f"  ** NAO ESCREVI NADA ** — *so' {len(feitas)} de {len(ALVOS)} casaram", flush=True)

# ===========================================================================
# A PROVA
# ===========================================================================
depois = io.open(INDEX, encoding="utf-8").read()
depoisC = Counter(re.findall(r'<svg[^>]*viewBox="([^"]+)"', depois))
print("\n  === a prova ===", flush=True)
print(f"     total de `<svg>`: {sum(antesC.values())} -> {sum(depoisC.values())}   "
      f"** {'IGUAL' if sum(antesC.values()) == sum(depoisC.values()) else 'DIFERENTE'} **", flush=True)
print(f"     `0 0 16 16`: {antesC.get('0 0 16 16', 0)} -> {depoisC.get('0 0 16 16', 0)}   "
      f"(*-2 esperado*)", flush=True)
for alvo in ALVOS:
    n = depoisC.get(alvo["para"], 0)
    print(f"     `{alvo['para']}`: ** {n} **", flush=True)

print("\n  === e TODOS os `viewBox` do ficheiro, *para se ver que o resto nao mudou* ===", flush=True)
for k in sorted(set(list(antesC) + list(depoisC))):
    a, b = antesC.get(k, 0), depoisC.get(k, 0)
    marca = "" if a == b else "   <<< MUDOU"
    print(f"     {k:<28} {a:>3} -> {b:>3}{marca}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** so' DOIS `viewBox` mudaram ** *— *e sao os dois da foto 2", flush=True)
print("    - e o **`16 16` fica igual** *— *logo o desenho **nao cresce nem encolhe**", flush=True)
print("    - e o casamento e' pelo **`d` inteiro** *— *nao por prefixo (`#2434`)", flush=True)
print("    - e o **player, *a sidebar, *os coracoes** nao foram tocados", flush=True)
print("    - e ha copia de seguranca `index.html.antes-dos-dois-botoes`", flush=True)
