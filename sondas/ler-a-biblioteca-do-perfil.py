"""O QUE A BIBLIOTECA DO OPERADOR GUARDA - lido do perfil do Electron.

ONDE ELA VIVE
=============================================================================
    C:\\Users\\ferna\\AppData\\Roaming\\roquetify\\Local Storage\\leveldb\\000003.log

**`5 KB`** - *e o `main.mjs` confirma que `userData` e o diretorio do app.*

> *O Playwright abre um navegador NOVO, com armazenamento vazio - e por isso a
> sonda anterior achou so o equalizador.* **A biblioteca de verdade esta aqui.**

O QUE ESTA SONDA FAZ
=============================================================================
1. **copia** o `000003.log` para um temporario - *leitura pura, o original nao e
   tocado;*
2. **extrai as chaves e os valores** do LevelDB - *o formato e
   `<charset> <len> <key> <len> <value>`, e eu leio os dois;*
3. e **imprime o que interessa para os itens 8, 9 e 10:**

       8) qual campo guarda a capa, e quais playlists o tem
       9) de onde a capa vem
      10) o que distingue uma curtida de uma baixada

**E ela nao interpreta sozinha:** *mostra os NOMES DOS CAMPOS de cada playlist, e eu
leio.* **Se o campo que separa curtidas de baixadas nao existir, isso vai aparecer na
lista.**
"""

import io
import os
import re
import shutil
import sys
import tempfile

PERFIL = r"C:\Users\ferna\AppData\Roaming\roquetify"
LOG = os.path.join(PERFIL, "Local Storage", "leveldb", "000003.log")


def extrair(caminho):
    """Le pares chave/valor do log do LevelDB.

    O formato do log do Chromium: blocos com um cabecalho, e dentro deles
    registros `PUT`: `<tipo> <len varint> <chave> <len varint> <valor>`.

    **Esta nao e uma leitura completa do LevelDB** - *e uma leitura do LOG, que e
    onde as escritas recentes ficam.* *Para 5 KB, ela basta.*
    """
    dados = io.open(caminho, "rb").read()
    pares = []
    # **as chaves do Chromium comecam com um byte de charset e terminam em NUL**
    for m in re.finditer(rb"[\x00-\x02](_https?://[^\x00]+|roquetify[^\x00]*)\x00", dados):
        bruto = m.group(1)
        try:
            chave = bruto.decode("utf-8", "replace")
        except Exception:
            continue
        # o valor comeca depois do NUL da chave
        inicio = m.end()
        # **ele comeca com um byte de charset e um varint de tamanho**
        if inicio + 1 >= len(dados):
            continue
        charset = dados[inicio]
        if charset not in (0, 1):
            continue
        # varint
        i = inicio + 1
        tamanho = 0
        desloc = 0
        while i < len(dados) and desloc < 28:
            b = dados[i]
            tamanho |= (b & 0x7F) << desloc
            i += 1
            desloc += 7
            if not (b & 0x80):
                break
        if tamanho <= 0 or i + tamanho > len(dados):
            continue
        valor = dados[i:i + tamanho]
        pares.append((chave, valor))
    return pares


def main():
    if not os.path.exists(LOG):
        print(f"  ** NAO ACHEI: {LOG}")
        return 2

    print("=" * 78)
    print("  O QUE A BIBLIOTECA DO OPERADOR GUARDA")
    print("=" * 78)
    print()
    print(f"  o arquivo: {LOG}")
    print(f"  tamanho:   {os.path.getsize(LOG)} bytes")
    print()

    # **a copia** - leitura pura
    tmp = tempfile.mkdtemp(prefix="roquetify-perfil-")
    copia = os.path.join(tmp, "000003.log")
    shutil.copy2(LOG, copia)
    print(f"  copiado para: {copia}")
    print()

    pares = extrair(copia)
    if not pares:
        print("  --- nenhum par chave/valor legivel ---")
        print("  *o log pode estar compactado, ou o formato mudou.*")
        print()
        # **mesmo assim, mostra as chaves que eu consigo ver como texto**
        dados = io.open(copia, "rb").read()
        for m in re.finditer(rb"roquetify:[a-z0-9:_-]{3,60}", dados):
            print(f"    {m.group(0).decode('utf-8', 'replace')}")
        return 1

    print(f"  --- {len(pares)} par(es) chave/valor ---")
    for chave, valor in pares:
        print(f"    {chave[:60]:62} {len(valor):>7} bytes")
    print()

    # -----------------------------------------------------------------------
    # E O CONTEUDO DE CADA UM
    # -----------------------------------------------------------------------
    for chave, valor in pares:
        texto = valor.decode("utf-8", "replace")
        print("=" * 78)
        print(f"  {chave}")
        print("=" * 78)
        if len(texto) > 4000:
            print(f"    ({len(texto)} chars - mostrando os primeiros 4000)")
            texto = texto[:4000]
        print("    " + texto[:4000].replace("\n", "\n    "))
        print()
    return 0


if __name__ == "__main__":
    sys.exit(main())
