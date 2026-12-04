"""O TETO DO GOOGLEVIDEO CAIU - verificado hoje, e a nota que o documento precisa.

POR QUE ESTA SONDA
=============================================================================
Eu li o `TETO-DO-GOOGLEVIDEO.txt` hoje e **conclui que o `youtube-music` mente**:
*ele declara `audioScope: "full"` e, segundo aquele arquivo, entrega ~768 KB e para
em ~40 segundos.*

**O operador me corrigiu:** *"nossas musicas ja tocam todas sem ser 40 seg"*.

**Medido, ele esta certo:**

    nfWlot6h_JM  bytes=3.751.853/3.751.853   o TETO mediu 917.504  (21%)
    QU8wLdomMv0  bytes=2.446.912/2.446.912   o TETO mediu 786.432  (32%)
    dQw4w9WgXcQ  bytes=3.433.755/3.433.755   o TETO mediu 100%
    kJQP7kiw5Fk  bytes=4.605.080/4.605.080   o TETO mediu 917.504  (17%)

**Quatro de quatro, integrais, `status=206`, `content-range` fechando no ultimo byte.**

E a causa esta no cofre: **o `visitorData`.**

    Implementacao rodada 4 - o teto do YouTube caiu com o visitorData - 2026-10-16
      VISIONOS sem visitorData -> LOGIN_REQUIRED, 0 formatos
      VISIONOS com visitorData -> OK, itag 251, 4031503 de 4031503 bytes, HTTP 206
      "3,8x alem do teto anterior"

O QUE ESTA SONDA FAZ
=============================================================================
Ela **mede as faixas que o `TETO` mediu**, e **compara** com o que ele registrou.
*O numero que decide e a razao entre o recebido e o declarado.*

**E ela cobre as 14 faixas que o TETO listou como limitadas** - *nao so as quatro
do cabecalho.* **Se hoje todas vierem inteiras, o documento esta vencido em 13 de 14.**

**A PROVA NEGATIVA:** *ela baixa com `Range: bytes=0-` e confere o
`content-range` do servidor.* *Se o servidor mentir, o `content-range` denuncia.*
"""

import json
import socket
import sys
import urllib.request

BASE = "http://127.0.0.1:4173"

# ===========================================================================
# AS FAIXAS DO `TETO-DO-GOOGLEVIDEO` - as 14 da tabela "O TETO E SEMPRE MULTIPLO
# DE 256 KB". O numero entre parenteses e o que ELE mediu.
# ===========================================================================
FAIXAS = [
    ("dQw4w9WgXcQ", 3433755, "100% COMPLETO - o unico que passou"),
    ("QU8wLdomMv0", 2446912, "32% - teto 768 KB"),
    ("Fg4MfA3BCyI", 5556753, "19% - teto 1024 KB"),
    ("Eyi-1APybjE", 6600201, "16% - teto 1024 KB"),
    ("kJQP7kiw5Fk", 4605080, "17% - teto 768 KB"),
    ("RgKAFK5djSk", 3795507, "21% - teto 768 KB"),
    ("OPf0YbXqDm0", 4275173, "18% - teto 768 KB"),
    ("9bZkp7q19f0", 3990497, "20% - teto 768 KB"),
    ("hT_nvWreIhg", 4539302, "17% - teto 768 KB"),
    ("4NRXx6U8ABQ", 4094821, "19% - teto 768 KB"),
    ("JGwWNGJdvx8", 4159651, "25% - teto 1024 KB"),
    ("fRh_vgS2dFE", 3271861, "24% - teto 768 KB"),
    ("nfWlot6h_JM", 3751853, "21% - teto 768 KB"),
    ("CevxZvSJLk8", 4173382, "19% - teto 768 KB"),
]


def main():
    print("=" * 78)
    print("  O TETO DO GOOGLEVIDEO CAIU - medido hoje")
    print("=" * 78)
    print()
    print("  *o `TETO-DO-GOOGLEVIDEO.txt` diz: 13 de 14 limitadas, ~768 KB.*")
    print("  *o operador disse: 'ja tocam todas sem ser 40 seg'.*")
    print()

    inteiras = 0
    limitadas = 0
    falhas = 0
    total_declarado = 0
    total_recebido = 0

    for vid, declarado_no_teto, nota in FAIXAS:
        try:
            req = urllib.request.Request(f"{BASE}/api/ytmusic-audio?videoId={vid}",
                                         headers={"accept": "application/json"})
            with urllib.request.urlopen(req, timeout=40) as r:
                d = json.loads(r.read().decode("utf-8", "replace"))
            url = d.get("url")
            if not url:
                print(f"    {vid:14} ** sem url")
                falhas += 1
                continue
            # **baixa e conta** - com Range explicito
            req2 = urllib.request.Request(url, headers={"Range": "bytes=0-"})
            try:
                with urllib.request.urlopen(req2, timeout=90) as r2:
                    corpo = r2.read()
                    faixa = r2.headers.get("content-range") or ""
                    status = r2.status
            except Exception as e:
                print(f"    {vid:14} ** download falhou: {str(e)[:56]}")
                falhas += 1
                continue

            # o total declarado pelo servidor vem no content-range
            total = None
            if "/" in faixa:
                try:
                    total = int(faixa.split("/")[-1])
                except ValueError:
                    total = None
            recebido = len(corpo)
            total_declarado += total or recebido
            total_recebido += recebido
            pct = (recebido / total * 100) if total else 0

            if total and recebido >= total:
                inteiras += 1
                marca = "INTEIRA"
            else:
                limitadas += 1
                marca = f"** LIMITADA ({pct:.0f}%)"
            print(f"    {vid:14} {recebido:>10,} / {str(total):>10}  ({pct:5.1f}%)  {marca}")
            print(f"        o TETO mediu: {declarado_no_teto:,}  --  {nota}")
        except Exception as e:
            print(f"    {vid:14} ** erro: {str(e)[:70]}")
            falhas += 1

    print()
    print("=" * 78)
    print(f"  INTEIRAS: {inteiras}    LIMITADAS: {limitadas}    FALHAS: {falhas}")
    if total_declarado:
        print(f"  bytes recebidos / declarados: {total_recebido:,} / {total_declarado:,} "
              f"= {total_recebido / total_declarado:.1%}")
    print()
    if inteiras == len(FAIXAS):
        print(">>> O DOCUMENTO ESTA VENCIDO EM TODAS AS 14 QUE ELE MEDIU.")
        print("    **13 de 14 eram 'limitadas' em 20/10, e hoje sao 14 de 14 inteiras.**")
        print()
        print("    *A causa esta documentada: o `visitorData` (Implementacao rodada 4).*")
        print("    ***E o proprio `TETO` escreveu 'Nao sei por que o dQw4w9WgXcQ passa' -")
        print("    a resposta era o visitorData, e veio depois.***")
    elif inteiras > 1:
        print(f">>> O TETO MUDOU: {inteiras} inteiras hoje, contra 1 no documento.")
    else:
        print(">>> O documento continua valido: quase nada passa inteiro.")
    print("=" * 78)


if __name__ == "__main__":
    main()
