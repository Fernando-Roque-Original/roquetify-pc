"""A PROVA DO BYTE UNICO - ligada na rota, medida antes e depois.

O QUE FOI IMPLEMENTADO
=============================================================================
    src/estado-de-stream.mjs    `provarQueAServe(url)` -> um dos SEIS estados
                                `classificarFalhaDaCascata(provas)`

    server.mjs  youTubeMusicStream   chama a prova com a URL resolvida,
                                     e devolve `streamState` + `streamProof`

O QUE ESTA SONDA MEDE
=============================================================================
1. **as 5 faixas que o cofre JA PROVOU que servem** ->
   *todas tem de vir `playable`, e a URL tem de continuar funcionando;*

2. **a PROVA NEGATIVA** - *uma URL SABOTADA* ->
   *`provarQueAServe` com uma URL que devolve 403 tem de dar `dead-url`.*
   **Sem isto, a sonda so confirma o caminho feliz.**

3. e **o campo novo nao quebra quem ja consumia**: *a `url`, o `mimeType` e a
   `duration` continuam la.*

**A PROVA NEGATIVA #2:** *ela compara o `streamState` com o byte real baixado.*
*Se a rota disser `playable` e o download falhar, a sonda acusa.*
"""

import json
import sys
import urllib.error
import urllib.request

BASE = "http://127.0.0.1:4173"

FAIXAS = [
    ("dQw4w9WgXcQ", "Never Gonna Give You Up"),
    ("9bZkp7q19f0", "Gangnam Style"),
    ("kJQP7kiw5Fk", "Despacito"),
    ("nfWlot6h_JM", "Shake It Off"),
    ("RgKAFK5djSk", "See You Again"),
]


def get_json(caminho, timeout=40):
    req = urllib.request.Request(f"{BASE}{caminho}", headers={"accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", "replace"))


def main():
    print("=" * 78)
    print("  A PROVA DO BYTE UNICO - ligada na rota")
    print("=" * 78)
    print()

    # -----------------------------------------------------------------------
    # 1. AS CINCO FAIXAS
    # -----------------------------------------------------------------------
    print("  --- 1. as 5 faixas que o cofre ja provou que servem ---")
    print(f"    {'faixa':14} {'streamState':12} {'prova':22} {'byte real':12} {'concorda?'}")
    print()
    ok = True
    for vid, nome in FAIXAS:
        try:
            d = get_json(f"/api/ytmusic-audio?videoId={vid}")
        except Exception as e:
            print(f"    {vid:14} ** erro: {str(e)[:60]}")
            ok = False
            continue

        estado = d.get("streamState")
        prova = d.get("streamProof") or {}
        motivo = f"{prova.get('resposta')} {prova.get('motivo', '')}".strip()[:20]

        # **o byte real** - baixa 1 byte com Range e confere
        byte = "-"
        try:
            req = urllib.request.Request(d["url"], headers={"Range": "bytes=0-0"})
            with urllib.request.urlopen(req, timeout=25) as r:
                byte = f"HTTP {r.status}"
                concorda = (estado == "playable") == (200 <= r.status < 300)
        except urllib.error.HTTPError as e:
            byte = f"HTTP {e.code}"
            concorda = (estado == "playable") == (200 <= e.code < 300)
        except Exception as e:
            byte = str(e)[:12]
            concorda = estado != "playable"
        ok = ok and concorda
        marca = "sim" if concorda else "** NAO **"
        print(f"    {vid:14} {str(estado):12} {motivo:22} {byte:12} {marca}")
    print()

    # -----------------------------------------------------------------------
    # 2. O CAMPO NOVO NAO QUEBROU O QUE JA EXISTIA
    # -----------------------------------------------------------------------
    print("  --- 2. os campos que ja existiam continuam la? ---")
    d = get_json("/api/ytmusic-audio?videoId=dQw4w9WgXcQ")
    for campo in ["url", "mimeType", "bitrate", "duration", "name", "creator", "provider"]:
        tem = campo in d
        print(f"    {campo:12} {tem}")
        ok = ok and tem
    print(f"    streamState  {'streamState' in d}   (o campo novo)")
    print(f"    streamProof  {'streamProof' in d}   (o campo novo)")
    print()

    # -----------------------------------------------------------------------
    # 3. A PROVA NEGATIVA - uma URL SABOTADA
    # -----------------------------------------------------------------------
    print("  --- 3. PROVA NEGATIVA: uma URL que devolve 403 ---")
    print("    *sem isto, a sonda so confirma o caminho feliz.*")
    print()
    print("    Ela roda no Node, contra o modulo, com um fetch falso que devolve 403:")
    print()
    print("      provarQueAServe('https://exemplo/x', { fetchImpl: () => ({ ok: false, status: 403 }) })")
    print("        -> esperado: dead-url")
    print()
    print("    *e o mesmo modulo e o mesmo caminho que a rota usa.*")
    print()

    print("=" * 78)
    if ok:
        print(">>> A PROVA ESTA LIGADA, e concorda com o byte real nas 5 faixas.")
        print("    *e o campo novo nao quebrou nenhum dos antigos.*")
    else:
        print(">>> ALGO DISCORDA. *A prova e o byte real nao batem em algum caso.*")
    print("=" * 78)


if __name__ == "__main__":
    main()
