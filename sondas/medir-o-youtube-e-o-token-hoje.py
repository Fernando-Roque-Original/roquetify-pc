"""O YOUTUBE HOJE - o teto caiu? a chave ainda e usada? e o token do Spotify?

POR QUE ESTA SONDA
=============================================================================
O operador disse tres coisas que contrariam o que esta escrito:

    1. "nossas musicas JA TOCAM TODAS sem ser 40 seg"
       -> o `TETO-DO-GOOGLEVIDEO` diz "~768 KB, para em ~40s"

    2. "acredito que NAO PUXAM MAIS musica do YouTube pela API"
       -> a chave liga o provedor `youtube` (Data API, partial, 1 MB)

    3. "aqueles TOKEN que conseguimos VARIAS COISAS"
       -> o `sp_dc` + TOTP + pathfinder, e o que ele entrega alem da lista

**Nenhuma das tres se responde lendo: as tres sao comportamento de hoje.**

O QUE ELA MEDE
=============================================================================
A) **o teto do YouTube**: baixa uma faixa inteira pelo `/api/ytmusic-stream` e
   compara o recebido com o declarado. *E o numero do `TETO` (768 KB) contra o
   numero de hoje.*

B) **quem resolveu a faixa**: o `/api/providers` diz quais estao `configured`, e a
   resposta de uma busca diz `source` de cada item. *Se o `youtube` (com chave)
   nao aparece, ele saiu do caminho -- e o operador tem razao.*

C) **o que o token do Spotify entrega**: a rota de importacao com
   `publicPreview` -- *e o `evidence`, o `sourceCount` e o `status` da completude.*

**Ela NAO grava nada, e NAO usa a conta do operador.**
"""

import json
import os
import socket
import subprocess
import sys
import urllib.parse
import urllib.request

BASE = "http://127.0.0.1:4173"

# **as faixas do TETO-DO-GOOGLEVIDEO** - as mesmas que ele mediu
FAIXAS_DO_TETO = [
    ("nfWlot6h_JM", "a que o TETO mediu em 917504 de 3751853 (21%)"),
    ("QU8wLdomMv0", "a que o TETO mediu em 786432 de 2446912 (32%)"),
    ("dQw4w9WgXcQ", "a UNICA que o TETO viu passar inteira (3433755)"),
    ("kJQP7kiw5Fk", "a que o TETO mediu em 917504 de 4605080 (17%)"),
]


def get_json(caminho, timeout=40):
    req = urllib.request.Request(f"{BASE}{caminho}", headers={"accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", "replace"))


def main():
    print("=" * 78)
    print("  O YOUTUBE HOJE - o teto caiu? a chave ainda e usada? e o token?")
    print("=" * 78)
    print()

    # -----------------------------------------------------------------------
    # B) QUEM ESTA CONFIGURADO - e o `youtube` com chave aparece?
    # -----------------------------------------------------------------------
    print("  --- B. os provedores, e a chave ---")
    try:
        prov = get_json("/api/providers")
        lista = prov.get("providers", prov)
        for p in lista:
            if p.get("id") in ("youtube", "youtube-music", "youtube-artista"):
                print(f"    {p['id']:16} configured={str(p.get('configured')):5} "
                      f"scope={p.get('audioScope'):8} seekable={p.get('seekable')} "
                      f"truncatedAt={p.get('truncatedAt')}")
        print()
        print("    *`configured=False` no `youtube` significa que a CHAVE nao esta no")
        print("    ambiente do processo -- mas ela vem por CABECALHO a cada busca.*")
        print("    *Entao a pergunta certa e: alguma busca devolve `source: youtube`?*")
    except Exception as e:
        print(f"    erro: {e}")
    print()

    # -----------------------------------------------------------------------
    # A) O TETO - baixar de verdade e contar
    # -----------------------------------------------------------------------
    print("  --- A. o teto do YouTube, medido agora ---")
    print("    *o `TETO-DO-GOOGLEVIDEO` diz ~768 KB. Se hoje vier o arquivo")
    print("    inteiro, o documento esta VELHO e o operador esta certo.*")
    print()
    for vid, nota in FAIXAS_DO_TETO:
        try:
            d = get_json(f"/api/ytmusic-audio?videoId={vid}", timeout=40)
            url = d.get("url")
            if not url:
                print(f"    {vid}  ** sem url: {str(d)[:80]}")
                continue
            # **baixa e conta** - e o unico numero que vale
            req = urllib.request.Request(url, headers={"Range": "bytes=0-"})
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    corpo = r.read()
                    faixa = r.headers.get("content-range")
                    status = r.status
            except Exception as e:
                print(f"    {vid}  ** o download falhou: {str(e)[:70]}")
                continue
            print(f"    {vid}  status={status}  bytes={len(corpo):,}  "
                  f"content-range={faixa}")
            print(f"        {nota}")
            print(f"        declarado={d.get('bitrate')} bps  duracao={d.get('duration')}s  "
                  f"nome={str(d.get('name'))[:34]!r}")
        except Exception as e:
            print(f"    {vid}  ** erro: {str(e)[:80]}")
    print()

    # -----------------------------------------------------------------------
    # C) O TOKEN DO SPOTIFY - o que a rota entrega
    # -----------------------------------------------------------------------
    print("  --- C. o token do Spotify, pela rota do app ---")
    corpo = json.dumps({
        "provider": "spotify",
        "id": "2Bu09mvyrvbfTGmcc6qKbm",
        "publicPreview": True,
    }).encode()
    req = urllib.request.Request(f"{BASE}/api/playlist-import", data=corpo,
                                 headers={"content-type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            d = json.loads(r.read().decode("utf-8", "replace"))
        faixas = d.get("tracks") or []
        comp = d.get("importCompleteness") or {}
        print(f"    nome ....... {d.get('name')!r}")
        print(f"    FAIXAS ..... {len(faixas)}")
        print(f"    completude . status={comp.get('status')} receivedCount={comp.get('receivedCount')} "
              f"sourceCount={comp.get('sourceCount')} evidence={comp.get('evidence')}")
        print(f"    origem ..... {(d.get('origin') or {}).get('url')}")
        if faixas:
            f0 = faixas[0]
            print(f"    1a faixa ... {str(f0.get('name'))[:40]!r} source={f0.get('source')!r}")
        print()
        print("    *'145' aqui = o pathfinder paginou. '100' = ainda o embed.*")
    except Exception as e:
        print(f"    erro: {str(e)[:120]}")
    print()

    print("=" * 78)
    print("  *tres perguntas, tres numeros: o teto em bytes, a fonte de cada")
    print("  faixa, e a contagem da playlist.*")
    print("=" * 78)


if __name__ == "__main__":
    main()
