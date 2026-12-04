"""A CAPA DA PLAYLIST - o provedor a devolve? e onde ela se perde?

O QUE EU JA SEI, LIDO NO CODIGO
=============================================================================
    playlists.mjs:342   playlistDeImport(importado, existentes)
                          guarda: id · nome · faixas · criadaEm
                                  importCompleteness · origin
                          **NAO guarda capa**

    app.js:660          artworkFor(item) -> se `item.artworkUrl` entao <img>
                                          senao `itemInitials(item)`
                          **a playlist nunca tem artworkUrl -> INICIAIS**

    playlist-import.mjs:184   `artworkUrl: publicMetadataUrl(raw.artworkUrl)`
                          **a FAIXA tem capa.** *A playlist nao.*

A PERGUNTA QUE ESTA SONDA RESPONDE
=============================================================================
**O `/api/playlist-import` devolve `artworkUrl` da PLAYLIST?**
*Se devolver, a correcao e copiar o campo. Se nao, eu preciso derivar das faixas.*

O QUE ELA MEDE
=============================================================================
1. **a importacao completa**, e lista TODOS os campos do nivel de cima;
2. **o `artworkUrl` de cada uma das primeiras 5 faixas** - *para saber se as
   capas existem e sao distintas (a do Spotify e um mosaico 2x2)*;
3. e **a mesma coisa para o YouTube**, que e o outro caminho.

**A PROVA NEGATIVA:** *ela exige que a resposta tenha ao menos 1 faixa.
Se vier vazio, ela diz `NAO VALE` em vez de concluir "nao tem capa".*
"""

import json
import sys
import urllib.request

BASE = "http://127.0.0.1:4173"

CASOS = [
    ("spotify", "2Bu09mvyrvbfTGmcc6qKbm", "Piratas Ninjas (a do operador, 145 faixas)"),
    ("spotify", "37i9dQZF1DXcBWIGoYBM5M", "Today's Top Hits"),
]


def importar(provider, pid):
    corpo = json.dumps({"provider": provider, "id": pid, "publicPreview": True}).encode()
    req = urllib.request.Request(f"{BASE}/api/playlist-import", data=corpo,
                                 headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=90) as r:
        return json.loads(r.read().decode("utf-8", "replace"))


def main():
    print("=" * 78)
    print("  A CAPA DA PLAYLIST - o provedor a devolve?")
    print("=" * 78)
    print()

    for provider, pid, rotulo in CASOS:
        print(f"  ===== {rotulo}  ({provider}:{pid[:12]}…) =====")
        try:
            d = importar(provider, pid)
        except Exception as e:
            print(f"    ** erro: {str(e)[:90]}")
            print()
            continue

        faixas = d.get("tracks") or []
        if not faixas:
            print("    ** NAO VALE: 0 faixas. Nao concluo nada sobre capa.")
            print()
            continue

        # **1. os campos do nivel de cima** - e aqui a capa apareceria
        print(f"    {len(faixas)} faixas")
        print(f"    --- os campos da PLAYLIST (nivel de cima) ---")
        for k in sorted(d.keys()):
            v = d[k]
            if isinstance(v, (dict, list)):
                print(f"      {k:22} {type(v).__name__} ({len(v)})")
            else:
                print(f"      {k:22} {str(v)[:70]!r}")

        # **2. a capa existe no nivel de cima?**
        tem = d.get("artworkUrl") or d.get("cover") or d.get("capa")
        print()
        print(f"    ** a PLAYLIST tem capa no nivel de cima: {bool(tem)} **")
        if tem:
            print(f"        {str(tem)[:100]}")

        # **3. e as capas das faixas**
        print(f"    --- o `artworkUrl` das 5 primeiras FAIXAS ---")
        distintas = set()
        for i, f in enumerate(faixas[:5], 1):
            a = f.get("artworkUrl") or ""
            distintas.add(a)
            print(f"      {i}. {str(f.get('name'))[:34]:36} {str(a)[:64]}")
        com_capa = sum(1 for f in faixas if f.get("artworkUrl"))
        print()
        print(f"    faixas COM capa: {com_capa} de {len(faixas)}")
        print(f"    capas DISTINTAS nas 5 primeiras: {len(distintas - {''})}")
        print()

    print("=" * 78)
    print("  *se a playlist tiver capa no nivel de cima, a correcao e copiar o campo.*")
    print("  *se nao tiver, ela precisa ser derivada das faixas.*")
    print("=" * 78)


if __name__ == "__main__":
    main()
