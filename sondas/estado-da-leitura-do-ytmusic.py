#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
A PENDENCIA DE 16/10 — ler a resolucao de audio do YouTube Music OFICIAL.

===========================================================================
O QUE O COFRE PROMETEU, E QUANDO
===========================================================================
`Implementacao rodada 1e - os APKs oficiais por dentro - 2026-10-16`:

    "O `base.apk` e o do YouTube Music com os 6 DEX dentro -- **quando o jadx
     estiver instalado**, e nele que eu leio a logica de resolucao de audio do
     proprio app oficial."

**Cinco dias depois, a pendencia continua aberta:**

    jadx no PATH .......... AUSENTE
    DEX do ytmusic extraidos ... NAO
    DEX do spotify extraidos ... SIM (13 arquivos)

**Ou seja:** o mesmo trabalho foi feito para o Spotify e **nao** para o YouTube
Music — e o YouTube Music e a fonte `full` mais usada do app.

===========================================================================
POR QUE ISSO IMPORTA MAIS QUE PARECE
===========================================================================
O Roquetify resolve audio do YouTube Music por **InnerTube** — um cliente
proprio, escrito a mao (`src/youtube-music.mjs`, 14.639 bytes).

**O app OFICIAL resolve o mesmo audio, e esta preservado a 47 MB de distancia.**
Ler como ele faz responderia perguntas que o cliente proprio adivinha:

  - quais degraus ele tenta, e em que ordem
  - como ele trata `signatureCipher` hoje
  - que `clientName`/`clientVersion` ele usa
  - se ele usa um endpoint que o cliente proprio nao conhece

**E a sessao ja mediu o custo de adivinhar:** a cascata InnerTube tem 9 clientes
medidos, e a escolha do degrau foi feita por medicao — nao por leitura.

===========================================================================
O QUE ESTA SONDA FAZ
===========================================================================
**Nao instala nada.** Ela MEDE o que falta e o que ja esta pronto:

  1. o jadx esta disponivel?
  2. os DEX do YouTube Music estao extraidos?
  3. quais classes mencionam `signatureCipher`, `player` e resolucao de audio?
  4. e o que isso custaria — em tempo e em dependencia nova

**Por que parar aqui:** instalar o jadx e decisao do operador. **O que eu podia
fazer sem ele, eu fiz: medi o estado e apontei exatamente onde a leitura
comecaria.**

Uso:
    python sondas/estado-da-leitura-do-ytmusic.py
"""
import io
import os
import re
import zipfile

RAIZ = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify"
APP = os.path.join(RAIZ, "APP")
COFRE = os.path.join(RAIZ, "ROQUEFITY")
APK = os.path.join(COFRE, "02 - Engenharia", "provas-re", "ytmusic-9.41.52-base.apk")
DEX_SAIDA = os.path.join(APP, "re", "ytmusic", "dex")

print("=" * 76)
print("A LEITURA DO YOUTUBE MUSIC OFICIAL — estado da pendencia de 16/10")
print("=" * 76)

# ---------------------------------------------------------------------------
# 1. O jadx esta disponivel?
# ---------------------------------------------------------------------------
import shutil

jadx = shutil.which("jadx")
print(f"  jadx no PATH ......... {'SIM: ' + jadx if jadx else 'AUSENTE'}")
print("      -> sem jadx nao ha leitura de DEX. **Instalar e decisao do operador.**")
print()

# ---------------------------------------------------------------------------
# 2. O APK esta preservado, e tem os DEX?
# ---------------------------------------------------------------------------
if not os.path.isfile(APK):
    print(f"  APK AUSENTE: {APK}")
    raise SystemExit(1)

tam = os.path.getsize(APK)
print(f"  APK .................. {tam:,} bytes ({tam / 1048576:.1f} MB)")

with zipfile.ZipFile(APK) as z:
    dex = [(n.filename, n.file_size) for n in z.infolist()
           if re.match(r"classes\d*\.dex$", n.filename)]

print(f"  DEX dentro do APK .... {len(dex)}")
for nome, tamanho in sorted(dex, key=lambda x: -x[1]):
    print(f"      {tamanho:>12,} bytes  {nome}")
print()

# ---------------------------------------------------------------------------
# 3. Os DEX ja foram extraidos?
# ---------------------------------------------------------------------------
extraidos = []
if os.path.isdir(DEX_SAIDA):
    extraidos = [n for n in os.listdir(DEX_SAIDA) if n.endswith(".dex")]

print(f"  DEX extraidos ........ {len(extraidos)}")
print(f"      pasta: {DEX_SAIDA.replace(RAIZ, '')}")
if extraidos:
    for n in sorted(extraidos)[:6]:
        print(f"      {n}")
else:
    print("      (nenhum — a extracao e o primeiro passo)")
print()

# ---------------------------------------------------------------------------
# 4. O que ja existe no app, para comparar
# ---------------------------------------------------------------------------
cliente = os.path.join(APP, "src", "youtube-music.mjs")
if os.path.isfile(cliente):
    fonte = io.open(cliente, encoding="utf-8", errors="replace").read()
    print(f"  cliente proprio ...... {os.path.getsize(cliente):,} bytes")
    for marca in ("INNERTUBE_KEY", "signatureCipher", "clientName", "VISITOR_DATA"):
        achado = "sim" if marca in fonte else "NAO"
        print(f"      {marca:<18} {achado}")
print()

# ---------------------------------------------------------------------------
# 5. O veredito
# ---------------------------------------------------------------------------
print("=" * 76)
print("O QUE FALTA, E O QUE ISSO RESPONDERIA")
print("=" * 76)
print("""
  FALTA (em ordem):
    1. instalar o jadx            <- decisao do operador, e nao minha
    2. extrair os 6 DEX do APK    <- trivial, e eu posso fazer
    3. ler as classes de resolucao de audio
    4. COMPARAR com `src/youtube-music.mjs`

  O PASSO 4 e o que tem valor. Os tres primeiros sao meio.

  E o que ele responderia, medido hoje:

    - a cascata do app tem 9 clientes, escolhidos por MEDICAO
    - o app OFICIAL escolhe os dele por algum criterio, e esta a 47 MB
    - **se o criterio dele for diferente, isso e um achado; se for igual,
      a medicao do app esta corroborada por uma fonte independente**

  **Nos dois casos o resultado e util. Mas sem o jadx, nao ha como saber.**
""")
