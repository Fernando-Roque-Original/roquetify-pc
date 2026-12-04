"""O `?v=` ESTA VELHO? - o par que serve codigo antigo sem avisar.

O DEFEITO, MEDIDO
=============================================================================
    servido: 127.163 chars        local: 124.573 chars
    o servido tem o `gap: 8px` do track-actions: False
    o servido tem a grade `auto-fill`:            True

**O servidor entregou uma versao MAIOR que a do disco, e SEM a ultima mudanca.**

E a causa esta em dois arquivos:

    index.html:  <link rel="stylesheet" href="./styles.css?v=89" />
    sw.js:       "./styles.css?v=89",

**O `?v=` e a URL-cache-key do service worker.** *Editar o `styles.css` **nao muda
nada** ate alguem subir o `89` nos dois lugares.*

> *E o operador ve o app antigo, sem saber por que.*
> ***É o sexto par que se separa nesta sessao - e o pior: o conteudo e a chave dele.***

O QUE ESTA SONDA MEDE
=============================================================================
**Ela compara o `?v=` de cada arquivo com a DATA DE MODIFICACAO dele.**

    se o arquivo for MAIS NOVO que a chave, a chave esta velha

**E ela nao tenta adivinhar o numero:** *ela LISTA, e diz quais estao velhos.*
*Subir o numero e uma decisao - e agora ela tem dado para ser tomada.*

USO
=============================================================================
    python sondas/verificar-as-versoes-dos-arquivos.py
"""

import io
import os
import re
import sys
import time

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
# **uma folga de 3 segundos:** *o sistema de arquivos e o `?v=` nao mudam no mesmo
# instante, e um arquivo editado no mesmo segundo da chave nao e "mais novo".*
FOLGA = 3.0


def main():
    print("=" * 78)
    print("  O `?v=` ESTA VELHO? - a chave de cache contra a data do arquivo")
    print("=" * 78)
    print()

    # -----------------------------------------------------------------------
    # 1. O QUE O index.html PEDE
    # -----------------------------------------------------------------------
    html = io.open(os.path.join(APP, "index.html"), encoding="utf-8", errors="replace").read()
    pedidos = {}
    for m in re.finditer(r'(?:href|src)="\./([^"?]+)\?v=(\d+)"', html):
        pedidos[m.group(1)] = int(m.group(2))
    print(f"  --- o `index.html` pede {len(pedidos)} arquivo(s) com `?v=` ---")
    for arq, v in sorted(pedidos.items()):
        print(f"    {arq:34} ?v={v}")
    print()

    # -----------------------------------------------------------------------
    # 2. O QUE O sw.js GUARDA
    # -----------------------------------------------------------------------
    sw = io.open(os.path.join(APP, "sw.js"), encoding="utf-8", errors="replace").read()
    shell = {}
    for m in re.finditer(r"['\"](\./([^'\"]+)\?v=(\d+))['\"]", sw):
        shell[m.group(2)] = int(m.group(3))
    print(f"  --- o `sw.js` guarda {len(shell)} no SHELL ---")
    so_no_sw = set(shell) - set(pedidos)
    so_no_html = set(pedidos) - set(shell)
    if so_no_sw:
        print(f"    so no sw.js ({len(so_no_sw)}): {', '.join(sorted(so_no_sw)[:8])}")
    if so_no_html:
        print(f"    so no index.html ({len(so_no_html)}): {', '.join(sorted(so_no_html)[:8])}")
    # **e os que estao nos dois: o numero bate?**
    divergentes = [(a, pedidos[a], shell[a]) for a in sorted(set(pedidos) & set(shell))
                   if pedidos[a] != shell[a]]
    if divergentes:
        print(f"    **divergentes ({len(divergentes)}) - os dois arquivos discordam:**")
        for arq, vh, vs in divergentes:
            print(f"      {arq:34} index.html={vh}  sw.js={vs}")
    else:
        print(f"    os {len(set(pedidos) & set(shell))} em comum tem o MESMO numero nos dois")
    print()

    # -----------------------------------------------------------------------
    # 3. A PERGUNTA: algum arquivo e MAIS NOVO que a sua chave?
    # -----------------------------------------------------------------------
    print("  --- e algum arquivo e MAIS NOVO que o `?v=` dele? ---")
    velhos = []
    for arq, v in sorted(pedidos.items()):
        caminho = os.path.join(APP, arq.replace("/", os.sep))
        if not os.path.exists(caminho):
            print(f"    {arq:34} ** NAO EXISTE **")
            continue
        mtime = os.path.getmtime(caminho)
        # **A CHAVE NAO E A DATA** - entao eu comparo a data do arquivo com a do
        # `index.html`: se o alvo mudou depois do HTML que o pede, a chave e velha.
        mtime_html = os.path.getmtime(os.path.join(APP, "index.html"))
        idade = mtime_html - mtime
        marca = "OK" if idade > -FOLGA else "<<< MAIS NOVO QUE A CHAVE"
        if idade <= -FOLGA:
            velhos.append((arq, v, -idade))
        print(f"    {arq:34} ?v={v:<4} o arquivo mudou {abs(idade):>8.0f}s "
              f"{'antes' if idade > 0 else 'depois'} do index.html   {marca}")
    print()

    # -----------------------------------------------------------------------
    # 4. O VEREDITO
    # -----------------------------------------------------------------------
    print("=" * 78)
    if velhos:
        print(f">>> {len(velhos)} ARQUIVO(S) MAIS NOVO(S) QUE A CHAVE QUE OS PEDE:")
        for arq, v, seg in velhos:
            print(f"      {arq}  (?v={v}) - o arquivo mudou {seg:.0f}s DEPOIS")
        print()
        print("    **O navegador vai servir a versao do cache, e nao esta.**")
        print("    *Conserto: subir o numero nos DOIS arquivos - `index.html` e `sw.js`.*")
        return 1
    print(f">>> TODAS AS {len(pedidos)} CHAVES ESTAO ATUAIS")
    print("    *nenhum arquivo mudou depois do `index.html` que o pede.*")
    print("=" * 78)
    return 0


if __name__ == "__main__":
    sys.exit(main())
