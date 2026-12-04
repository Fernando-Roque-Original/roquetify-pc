"""A sonda que responde 'o servidor está atual?' — e que faltava nesta sessão.

POR QUE ELA EXISTE
=============================================================================
Em 20/10/2026 eu respondi ao operador que o app dele estava atual, comparando
`vitrine.mjs` servido pela porta com o do disco. **Os dois batiam.**

Mas eu conferi um arquivo ESTÁTICO — servido do disco a cada requisição — e
concluí sobre um PROCESSO de longa duração. **O `server.mjs` carrega uma vez, no
boot**, e todos os módulos que ele importa também.

    estático    ->  o servidor LÊ do disco a cada requisição  -> sempre atual
    em memória  ->  o processo CARREGOU uma vez, no boot     -> congela no boot

> *Um servidor de desenvolvimento não é uma pasta: é um processo com data de
> nascimento.*

COMO ELA RESPONDE
=============================================================================
**Pelo COMPORTAMENTO, e não pela versão do arquivo.** O `pathfinder` do Spotify
tem um efeito colateral medível: a playlist de teste tem **145 faixas**, e o
caminho antigo (o embed) parava em **100**.

    100 faixas  ->  o processo serve o código ANTIGO
    145 faixas  ->  o processo está ATUAL

**Ela não olha hash, nem data, nem o que a porta devolve de um arquivo.** *Pergunta
ao servidor o que ele FAZ.*
"""

import json
import sys
import time
import urllib.error
import urllib.request

# A playlist de teste do operador. `totalCount: 145`, medido.
PLAYLIST = "2Bu09mvyrvbfTGmcc6qKbm"
ESPERADO = 145
ANTIGO = 100


def medir(base, timeout=45):
    corpo = json.dumps({"provider": "spotify", "id": PLAYLIST, "publicPreview": True}).encode()
    pedido = urllib.request.Request(
        f"{base}/api/playlist-import",
        data=corpo,
        headers={"content-type": "application/json"},
    )
    t0 = time.time()
    try:
        resposta = urllib.request.urlopen(pedido, timeout=timeout)
        dados = json.loads(resposta.read())
        total = len(dados.get("tracks") or [])
        return {"ok": True, "faixas": total, "segundos": round(time.time() - t0, 1)}
    except urllib.error.HTTPError as erro:
        return {"ok": False, "erro": f"HTTP {erro.code}"}
    except Exception as erro:  # noqa: BLE001 — a sonda relata, e nao lanca
        return {"ok": False, "erro": str(erro)[:70]}


def julgar(r):
    if not r["ok"]:
        return "SEM RESPOSTA", f"o servidor nao respondeu ({r['erro']})"
    n = r["faixas"]
    if n >= ESPERADO:
        return "ATUAL", f"{n} faixas — o processo carregou o codigo de agora"
    if n <= ANTIGO:
        return "ANTIGO", (
            f"{n} faixas — o processo esta com o codigo ANTIGO. "
            "**Reinicie o servidor:** feche o `npm run dev` e suba de novo. "
            "Editar o arquivo no disco nao muda o que ja esta na memoria."
        )
    return "PARCIAL", f"{n} faixas — entre o antigo ({ANTIGO}) e o esperado ({ESPERADO})"


def main():
    bases = sys.argv[1:] or ["http://127.0.0.1:4173"]
    print("=" * 74)
    print("  A SONDA DO PROCESSO - o servidor esta rodando o codigo de AGORA?")
    print("=" * 74)
    print()
    print("  Ela nao compara arquivo nem hash: pergunta ao servidor o que ele FAZ.")
    print(f"  A playlist de teste tem {ESPERADO} faixas; o caminho antigo parava em {ANTIGO}.")
    print()
    for base in bases:
        base = base.rstrip("/")
        r = medir(base)
        estado, motivo = julgar(r)
        marca = {"ATUAL": "  OK  ", "ANTIGO": " ANTIGO", "PARCIAL": "  ?   ", "SEM RESPOSTA": "  --  "}[estado]
        segundos = f" em {r['segundos']}s" if r.get("segundos") else ""
        print(f"  [{marca}] {base}{segundos}")
        print(f"           {motivo}")
        print()
    if any(julgar(medir(b.rstrip("/")))[0] == "ANTIGO" for b in bases):
        print("=" * 74)
        print("  >>> HA UM PROCESSO ANTIGO. O codigo no disco e o de agora;")
        print("      o que esta na memoria foi carregado antes das correcoes.")
        print("=" * 74)


if __name__ == "__main__":
    main()
