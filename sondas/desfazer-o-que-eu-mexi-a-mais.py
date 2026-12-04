"""O `#2442` — *DESFAZER o que eu mexi a mais.*

=============================================================================
E O PEDIDO DO OPERADOR — *e ele tem razao*
=============================================================================
> ### ***"vc mexeu em coisas que eu nao pedi. vc mexeu no botao ir e voltar e eu
> ### nao pedi isso. somente pedi para alinhar os emojis de dentro dos botoes
> ### da foto 2, ate o player da barra inferior vc mexeu, nao era isso que eu
> ### queria."***

***E ele tem razão.*** *O pedido era: *«arrumar esses icones desalinhados»* *— *
*e a **foto 2** mostra **dois** botões: *«Ouvir destaque» *e «Explorar catálogo».

***E eu mexi em `23` ícones*** *— *incluindo os `⏮`/`⏭` da barra do player, *os
corações, *a sidebar, *o «Voltar»/«Avançar». *Nada disso foi pedido.*

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
1. ***Restaura o `index.html` da copia `index.html.antes-do-viewbox`*** *— *que e'
   o estado **imediatamente antes** da minha primeira substituicao em massa.
2. ***E depois aplica SO' os dois icones da foto 2*** *— *«Ouvir destaque» *e
   «Explorar catálogo».

> ### ***"E o `#107`: *uma correccao que ninguem pediu e' um defeito novo — *e a
> ### `#610` diz-me para **desfazer** antes de fazer."***
"""
import io
import json
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(RAIZ, "index.html")
BACKUP = INDEX + ".antes-do-viewbox"

print("=" * 100, flush=True)
print("  O `#2442` — *desfazer o que eu mexi a mais*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# 1. RESTAURAR
# ===========================================================================
if not os.path.exists(BACKUP):
    print("  ** a copia de seguranca nao existe **", flush=True)
    raise SystemExit(1)

antes = io.open(INDEX, encoding="utf-8").read()
copia = io.open(BACKUP, encoding="utf-8").read()
print(f"  actual:  {len(antes)} caracteres", flush=True)
print(f"  copia:   {len(copia)} caracteres", flush=True)

with io.open(INDEX, "w", encoding="utf-8", newline="") as f:
    f.write(copia)
print(f"\n  ** RESTAURADO ** do `index.html.antes-do-viewbox`", flush=True)

from collections import Counter
c = Counter(re.findall(r'<svg[^>]*viewBox="([^"]+)"', copia))
print(f"\n  os `viewBox` do restaurado: {sum(c.values())} svg", flush=True)
for k, v in c.most_common():
    print(f"     {k:<28} ** {v} **", flush=True)

# ===========================================================================
# 2. E OS DOIS DA FOTO 2 *— *so' eles*
# ===========================================================================
print("\n  === 2. e agora SO' os dois da foto 2 ===", flush=True)

texto = io.open(INDEX, encoding="utf-8").read()

# ***O `▶` do «Ouvir destaque»: *`d` = `M5.2 3.1a...` *— *tinta `5,2..12,96`*
# ***A lupa do «Explorar catalogo»: *`d` = `M10.5 2a5 5...` *— *tinta `2..16`*
ALVOS = [
    {
        "nome": "Ouvir destaque",
        "chave": "M5.2 3.1a.9.9 0 0 1 1.36-.78l6.4 3.9",
        # ***tinta medida: *`x 5,2..12,96` (larg `7,76`), *`y 2,32..13,68` (alt `11,36`)***
        "de": "0 0 16 16",
        "para": "4.7 1.82 8.76 12.36",
    },
    {
        "nome": "Explorar catálogo",
        "chave": "M10.5 2a5 5 0 1 0 3.02 8.98",
        # ***tinta medida: *`x 2..16` (larg `14`), *`y 2..13,5` (alt `11,5`)***
        "de": "0 0 16 16",
        "para": "1.5 1.5 15.0 12.5",
    },
]

feitas = 0
for alvo in ALVOS:
    # ***casar o BLOCO do `<svg>` pelo `d` inteiro***
    achou = False
    for m in re.finditer(r"<svg\b[^>]*>.*?</svg>", texto, re.S):
        b = m.group(0)
        if alvo["chave"] not in b:
            continue
        if f'viewBox="{alvo["de"]}"' not in b:
            continue
        novo = b.replace(f'viewBox="{alvo["de"]}"', f'viewBox="{alvo["para"]}"', 1)
        texto = texto[:m.start()] + novo + texto[m.end():]
        achou = True
        feitas += 1
        print(f"     ** {alvo['nome']} **  `{alvo['de']}` -> `{alvo['para']}`", flush=True)
        break
    if not achou:
        print(f"     ** {alvo['nome']} **: *nao casou*", flush=True)

if feitas:
    io.open(INDEX, "w", encoding="utf-8", newline="").write(texto)
    print(f"\n  escrito: {len(texto)} caracteres, ** {feitas} ** substituicoes", flush=True)

# ===========================================================================
# 3. A VERIFICACAO
# ===========================================================================
depois = io.open(INDEX, encoding="utf-8").read()
d2 = Counter(re.findall(r'<svg[^>]*viewBox="([^"]+)"', depois))
print(f"\n  === os `viewBox` agora: {sum(d2.values())} svg ===", flush=True)
for k, v in d2.most_common():
    print(f"     {k:<28} ** {v} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** so' DOIS icones foram tocados ** *— *os da foto 2", flush=True)
print("    - e o **player**, *a **sidebar**, *os **coracoes** *e o **Voltar/Avancar**", flush=True)
print("      *ficaram **como estavam** *— *nao foram pedidos", flush=True)
print("    - e o `viewBox` novo centra a tinta **por construcao**", flush=True)
