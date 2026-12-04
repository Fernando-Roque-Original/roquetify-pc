"""A BIBLIOTECA DO OPERADOR - no `WebStorage`, e com a chave filtrada.

ONDE EU ESTOU, E POR QUE AQUI
=============================================================================
O `Local Storage` do perfil tem 5 KB e **nenhuma playlist**:

    roquetify:recent-searches · roquetify:playback-history
    roquetify:playback-session · roquetify:youtube-api-key

**Mas o operador ve "Piratas Ninjas" (145 faixas), "TESTE" e "Musicas curtidas".**

**E o codigo diz onde procurar:**

    app.js:626   readPlaylists()  -> `roquetify:playlists`
    app.js:312   readFavorites()  -> `roquetify:favorites`
    app.js:638   readLibraryLists() -> bibliotecaCompleta(readPlaylists(), readFavorites())

**E o `WebStorage` do perfil tem 40 KB** - *oito vezes o `Local Storage`.*

A CHAVE DA API SAI DA SAIDA
=============================================================================
**A sonda anterior imprimiu a chave do YouTube em texto puro.** *Esta **filtra**:*

    *qualquer valor que comece com "AIza" vira "AIza...<REDIGIDO>"*

**E ela avisa quando filtra** - *para eu saber que havia uma chave ali, sem ver qual e.*
"""

import io
import os
import re
import shutil
import sys
import tempfile

PERFIL = r"C:\Users\ferna\AppData\Roaming\roquetify"

# **o que eu NUNCA mostro** - e o que eu mostro no lugar
def redigir(texto):
    return re.sub(r"AIza[0-9A-Za-z_\-]{8,}", "AIza…<REDIGIDO>", texto)


def ler_log(caminho):
    dados = io.open(caminho, "rb").read()
    pares = []
    for m in re.finditer(rb"[\x00-\x02]([a-zA-Z_][^\x00]{2,80})\x00", dados):
        chave = m.group(1).decode("utf-8", "replace")
        if not chave.startswith("roquetify:"):
            continue
        inicio = m.end()
        if inicio + 1 >= len(dados):
            continue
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
        pares.append((chave, dados[i:i + tamanho]))
    return pares


def main():
    print("=" * 78)
    print("  A BIBLIOTECA DO OPERADOR - no WebStorage")
    print("=" * 78)
    print()

    achou = False
    for sub in ["Local Storage/leveldb", "WebStorage", "Session Storage"]:
        base = os.path.join(PERFIL, sub.replace("/", os.sep))
        if not os.path.isdir(base):
            continue
        arquivos = [f for f in os.listdir(base)
                    if f.endswith(".log") or f.endswith(".ldb") or f.endswith(".sst")]
        if not arquivos:
            continue
        print(f"  ===== {sub} ({len(arquivos)} arquivo(s)) =====")
        tmp = tempfile.mkdtemp(prefix="roquetify-perfil-")
        for nome in arquivos:
            origem = os.path.join(base, nome)
            copia = os.path.join(tmp, nome)
            try:
                shutil.copy2(origem, copia)
            except Exception as e:
                print(f"    {nome}: nao copiei ({e})")
                continue
            pares = ler_log(copia)
            for chave, valor in pares:
                texto = redigir(valor.decode("utf-8", "replace"))
                tinha_chave = "AIza" in valor.decode("utf-8", "replace")
                marca = "  <<< TINHA UMA CHAVE (redigida)" if tinha_chave else ""
                print(f"    {nome}: {chave}{marca}")
                if "playlists" not in chave and "favorites" not in chave:
                    continue
                achou = True
                print(f"        {len(texto)} chars")
                # **e o que interessa para os itens 8, 9 e 10**
                try:
                    import json
                    dados = json.loads(texto)
                    lista = dados if isinstance(dados, list) else [dados]
                    print(f"        {len(lista)} item(ns)")
                    for item in lista[:6]:
                        if not isinstance(item, dict):
                            continue
                        faixas = item.get("faixas") or item.get("tracks") or []
                        capa = item.get("capa") or item.get("cover") or item.get("artworkUrl")
                        print(f"          nome={item.get('nome') or item.get('name')!r}")
                        print(f"              faixas={len(faixas) if isinstance(faixas, list) else '?'}"
                              f"  capa={'SIM' if capa else 'NAO'}"
                              f"  origem={(item.get('origin') or {}).get('url') if isinstance(item.get('origin'), dict) else item.get('origin')}")
                        print(f"              **campos: {', '.join(list(item.keys())[:14])}**")
                except Exception as e:
                    print(f"        (nao e JSON: {e})")
        print()

    if not achou:
        print("  ===== E A BIBLIOTECA NAO ESTA EM NENHUM DELES =====")
        print()
        print("    **Ou o app a recria do Spotify a cada abertura, ou ela vive")
        print("    em outro lugar.** *A proxima medicao e a tela: quantas playlists")
        print("    aparecem, e de onde o app diz que elas vieram.*")
    print("=" * 78)


if __name__ == "__main__":
    main()
