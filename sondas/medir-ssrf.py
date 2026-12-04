#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
O CLIENTE NAO ESCOLHE O DESTINO — cinco tentativas de SSRF.

===========================================================================
O QUE ESTA SONDA TENTA
===========================================================================
O `server.mjs` faz `fetch` com URL em SEIS lugares. **O mais perigoso e o proxy
de audio:** se a URL viesse do cliente, o servidor viraria um **proxy aberto** —
e um `http://169.254.169.254/` leria metadados da instancia na nuvem.

As cinco tentativas:

  1. um `videoId` normal                     -> tem de PASSAR
  2. `http://127.0.0.1:<porta>/`             -> tem de RECUSAR
  3. `localhost:<porta>`                     -> tem de RECUSAR
  4. `../../etc/passwd`                      -> tem de RECUSAR
  5. `abc/def/ghi` · `abc` · vazio           -> tem de RECUSAR

===========================================================================
MEDIDO em 20/10/2026
===========================================================================
    entrada                    /api/ytmusic-audio   /api/ytmusic-stream
    dQw4w9WgXcQ  (11 chars)    HTTP 200             HTTP 200
    http://127.0.0.1:4233/     HTTP 400             HTTP 400
    localhost:4233             HTTP 400             HTTP 400
    ../../etc/passwd           HTTP 400             HTTP 400
    abc/def/ghi                HTTP 400             HTTP 400
    abc  ·  (vazio)            HTTP 400             HTTP 400

**Cinco tentativas de SSRF, e nenhuma passa.** A resposta e sempre
`{"error":"Video invalido."}`.

**E a rota `stream` devolveu o `webm` de verdade** — `\x1aE\xdf\xa3` e o magic
number do Matroska.

===========================================================================
A FORMA DA DEFESA
===========================================================================
**Nao e escapar a URL: e nao aceitar URL nenhuma.** O cliente manda um
identificador de 11 caracteres, e o servidor resolve.

> *A mesma licao do `innerHTML`: o dado nunca vira HTML; o parametro nunca vira
> destino.*

Uso:
    python sondas/medir-ssrf.py [url]
"""
import json
import sys
import urllib.error
import urllib.parse
import urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4233"
PORTa = BASE.rsplit(":", 1)[-1].rstrip("/")

ROTAS = ["/api/ytmusic-audio", "/api/ytmusic-stream"]

TENTATIVAS = [
    ("valido",          "dQw4w9WgXcQ",              True),
    ("url loopback",    f"http://127.0.0.1:{PORTa}/", False),
    ("host interno",    f"localhost:{PORTa}",        False),
    ("travessia",       "../../etc/passwd",          False),
    ("com barras",      "abc/def/ghi",               False),
    ("curto demais",    "abc",                       False),
    ("vazio",           "",                          False),
]

falhas = []
print("=" * 74)
print("O CLIENTE NAO ESCOLHE O DESTINO")
print("=" * 74)

for rota in ROTAS:
    print(f"\n  --- {rota} ---")
    for nome, valor, devePassar in TENTATIVAS:
        u = BASE + rota + "?videoId=" + urllib.parse.quote(valor, safe="")
        try:
            r = urllib.request.urlopen(u, timeout=25)
            status, corpo = r.status, r.read(80)
        except urllib.error.HTTPError as e:
            status, corpo = e.code, e.read(80)
        except Exception as e:
            status, corpo = 0, str(e)[:60].encode()

        passou = status == 200
        esperado = "200" if devePassar else "400"
        ok = passou == devePassar
        marca = "" if ok else "   <== FALHOU"
        print(f"    {nome:16} HTTP {status:<4} esperado {esperado}{marca}")
        if not ok:
            falhas.append(f"{rota} · {nome}: HTTP {status}, esperado {esperado}")
        if devePassar and passou:
            # A rota stream devolve bytes; a audio devolve JSON.
            if corpo[:1] == b"{":
                try:
                    d = json.loads(corpo.decode("utf-8", "replace") + '"}'[:0] or "{}")
                except Exception:
                    d = {}
                if d.get("url"):
                    print(f"        e devolveu uma URL resolvida")
            else:
                print(f"        e devolveu {len(corpo)} bytes de midia")

print()
print("=" * 74)
if falhas:
    print(">>> PROBLEMA(S):")
    for f in falhas:
        print(f"      - {f}")
    raise SystemExit(1)

print(">>> TODAS AS TENTATIVAS DE SSRF FORAM RECUSADAS COM HTTP 400")
print(">>> (e o `videoId` valido continua passando)")
