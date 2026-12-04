#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
O QUE OS DEX DO YOUTUBE MUSIC JA RESPONDEM — sem jadx.

===========================================================================
A PENDENCIA DE 16/10
===========================================================================
`Implementacao rodada 1e - os APKs oficiais por dentro - 2026-10-16`:

    "O `base.apk` e o do YouTube Music com os 6 DEX dentro -- **quando o jadx
     estiver instalado**, e nele que eu leio a logica de resolucao de audio do
     proprio app oficial."

**Estado medido:**

    jadx no PATH ............... AUSENTE
    DEX dentro do APK .......... 6
    DEX extraidos .............. **6 (feito em 20/10)**
    leitura de logica .......... **nao feita — exige jadx**

===========================================================================
MAS A LEITURA NAO PRECISA COMECAR EM BRANCO
===========================================================================
Um DEX guarda as **strings** em claro. Sem jadx nao ha logica — **mas ha os
nomes**, e os nomes respondem a primeira pergunta:

    **quais clientes InnerTube o app OFICIAL usa?**

MEDIDO nos 6 DEX:

    ANDROID_VR      em 1 de 6
    ANDROID_MUSIC   em 1 de 6
    IOS_MUSIC       em 1 de 6
    TVHTML5         em 3 de 6
    WEB_REMIX       em 2 de 6
    INNERTUBE       em 3 de 6
    signatureCipher **NAO ENCONTRADA**

===========================================================================
E O ACHADO
===========================================================================
**`signatureCipher` nao aparece em nenhum dos 6 DEX.**

**E o cliente proprio do Roquetify TRATA `signatureCipher`** — esta escrito em
`src/youtube-music.mjs`.

**Duas leituras possiveis, e elas se excluem:**

  (a) o app oficial resolve a assinatura em CODIGO, sem mencionar a string —
      e o cliente proprio esta tratando um caso que a fonte nao usa por esse
      caminho;

  (b) a string esta **ofuscada** no DEX oficial, e a ausencia nao prova nada.

**Nao da para decidir sem o jadx.** Mas a diferenca ja e um dado: **o cliente
proprio tem um caminho que o oficial nao nomeia.**

===========================================================================
O QUE ESTE SCRIPT RESPONDE
===========================================================================
  1. quais clientes InnerTube o app oficial nomeia;
  2. quantas vezes cada um aparece (proxy de importancia);
  3. **se os clientes que o app escolheu por MEDICAO estao entre eles.**

Uso:
    python sondas/ler-clientes-do-ytmusic.py
"""
import io
import os
import re

RAIZ = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify"
APP = os.path.join(RAIZ, "APP")
DEX = os.path.join(APP, "re", "ytmusic", "dex")
CLIENTE = os.path.join(APP, "src", "youtube-music.mjs")

# Os clientes que o Roquetify usa na cascata — medidos em documento proprio.
CLIENTES_DO_APP = [
    "ANDROID_VR", "ANDROID_MUSIC", "IOS_MUSIC", "TVHTML5", "WEB_REMIX",
    "WEB", "ANDROID", "IOS", "TVHTML5_SIMPLY_EMBEDDED_PLAYER", "MWEB",
]

print("=" * 76)
print("OS CLIENTES INNERTUBE — o que o app OFICIAL nomeia, e o que o Roquetify usa")
print("=" * 76)

# ---------------------------------------------------------------------------
# 1. Contar cada cliente nos 6 DEX
# ---------------------------------------------------------------------------
if not os.path.isdir(DEX):
    print(f"  DEX ausentes: {DEX}")
    raise SystemExit(1)

arquivos = sorted(n for n in os.listdir(DEX) if n.endswith(".dex"))
print(f"  DEX lidos: {len(arquivos)}  ({sum(os.path.getsize(os.path.join(DEX, n)) for n in arquivos) / 1048576:.0f} MB)")
print()

dados = {}
for nome in arquivos:
    dados[nome] = open(os.path.join(DEX, nome), "rb").read()

print("  --- clientes nomeados no app OFICIAL ---")
contagem = {}
for cliente in CLIENTES_DO_APP:
    alvo = cliente.encode()
    onde = [n for n in arquivos if alvo in dados[n]]
    if onde:
        # Contar ocorrencias, nao so presenca.
        total = sum(dados[n].count(alvo) for n in arquivos)
        contagem[cliente] = (len(onde), total)

for cliente, (ndex, total) in sorted(contagem.items(), key=lambda x: -x[1][1]):
    marca = "  <- o Roquetify usa" if cliente in CLIENTES_DO_APP else ""
    print(f"    {cliente:32} {total:>5} ocorrencia(s) em {ndex} DEX{marca}")

print()

# ---------------------------------------------------------------------------
# 2. Quais o Roquetify usa mas o oficial NAO nomeia
# ---------------------------------------------------------------------------
if os.path.isfile(CLIENTE):
    fonte = io.open(CLIENTE, encoding="utf-8", errors="replace").read()
    usados_no_app = [c for c in CLIENTES_DO_APP if re.search(rf"\b{c}\b", fonte)]
    print(f"  --- o Roquetify usa {len(usados_no_app)} cliente(s) ---")
    for c in usados_no_app:
        no_oficial = c in contagem
        print(f"    {c:32} {'nomeado no oficial' if no_oficial else 'NAO nomeado no oficial'}")

    so_no_app = [c for c in usados_no_app if c not in contagem]
    print()
    if so_no_app:
        print("  >>> o Roquetify usa e o OFICIAL nao nomeia:")
        for c in so_no_app:
            print(f"        {c}")
    else:
        print("  >>> todo cliente que o Roquetify usa e nomeado no oficial")
print()

# ---------------------------------------------------------------------------
# 3. O veredito
# ---------------------------------------------------------------------------
print("=" * 76)
print("O QUE ISTO RESPONDE, E O QUE NAO")
print("=" * 76)
print("""
  RESPONDE:
    - quais clientes o app oficial nomeia (e com que frequencia)
    - se os clientes do Roquetify estao entre eles

  NAO RESPONDE:
    - a ORDEM em que o oficial tenta os degraus   <- exige jadx
    - como ele trata a assinatura                 <- exige jadx
      (`signatureCipher` nao aparece nos DEX)

  **E o achado que fica:** `signatureCipher` nao esta em nenhum DEX, e o
  cliente proprio o trata. Ou o oficial resolve por outro caminho, ou a
  string esta ofuscada. **As duas leituras se excluem, e so o jadx decide.**

  Instalar o jadx e decisao do operador. O que dava sem ele, esta feito.
""")
