#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
O APP INSTALA COMO PWA? — e a limitacao do instrumento.

===========================================================================
O ERRO QUE ORIGINOU ESTA SONDA
===========================================================================
Medi o `beforeinstallprompt` num Chrome `headless`, e ele **nunca disparou**.
Concluí que faltava um criterio de instalabilidade.

**Errado. A resposta do proprio Chrome, via CDP:**

    Page.getInstallabilityErrors -> [{"errorId": "in-incognito"}]
    Page.getAppManifest          -> errors: []

**O Chrome `headless` roda em modo anonimo — e PWA NAO e instalavel em
anonimo, por definicao.**

> *O meu instrumento rodava no unico modo onde a coisa medida nao pode
> funcionar.*

**E o manifest esta VALIDO:** `errors: []`.

===========================================================================
O QUE ESTA SONDA FAZ
===========================================================================
**Ela nao mente sobre o que pode medir.** Separa o que e verificavel sem
interface grafica do que nao e:

  VERIFICAVEL aqui:
    - o manifest e servido, e e JSON valido
    - os icones declarados existem, com o tamanho certo
    - o service worker registra e CONTROLA a pagina
    - o Chrome nao reporta erro DE MANIFEST

  NAO VERIFICAVEL aqui:
    - o `beforeinstallprompt` disparar   -> exige janela com interface
    - o app abrir em `standalone`        -> exige instalacao real

**E ela DIZ isso**, em vez de reportar "nao instalavel".

Uso:
    python sondas/medir-instalabilidade-pwa.py [url]
"""
import json
import sys
import urllib.request

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4233"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

falhas = []
notas = []

# ---------------------------------------------------------------------------
# 1. O manifest e servido, e e valido?
# ---------------------------------------------------------------------------
print("=" * 74)
print("INSTALABILIDADE COMO PWA")
print("=" * 74)
print("\n  --- 1. o manifest ---")

try:
    bruto = urllib.request.urlopen(URL + "/manifest.webmanifest", timeout=10).read()
    m = json.loads(bruto)
    print(f"    servido ............. SIM ({len(bruto)} bytes)")
except Exception as e:
    print(f"    servido ............. NAO ({str(e)[:50]})")
    falhas.append("o manifest nao e servido")
    m = {}

for campo in ("name", "short_name", "start_url", "display"):
    valor = m.get(campo)
    print(f"    {campo:20} {valor}")
    if not valor:
        falhas.append(f"o manifest nao declara `{campo}`")

if m.get("display") not in ("standalone", "fullscreen", "minimal-ui"):
    falhas.append(f"`display: {m.get('display')}` — o Chrome exige standalone, fullscreen ou minimal-ui")

# ---------------------------------------------------------------------------
# 2. Os icones existem, e com o tamanho declarado?
# ---------------------------------------------------------------------------
print("\n  --- 2. os icones ---")
import re

for icone in m.get("icons", []):
    src = icone.get("src", "")
    url = URL + "/" + src.lstrip("./")
    try:
        r = urllib.request.urlopen(url, timeout=8)
        dados = r.read()
        # O tamanho real, lido do cabecalho do PNG.
        real = None
        if dados[:8] == b"\x89PNG\r\n\x1a\n":
            real = f"{int.from_bytes(dados[16:20],'big')}x{int.from_bytes(dados[20:24],'big')}"
        elif dados[:5] == b"<?xml" or b"<svg" in dados[:200]:
            real = "svg"
        declarado = icone.get("sizes", "?")
        bate = (real == declarado) or (real == "svg" and declarado == "any")
        print(f"    {src:32} declarado={declarado:9} real={real}  {'OK' if bate else 'DIVERGE'}")
        if not bate:
            falhas.append(f"{src}: declarado {declarado}, real {real}")
    except Exception as e:
        print(f"    {src:32} FALHOU ({str(e)[:34]})")
        falhas.append(f"{src}: nao e servido")

if not m.get("icons"):
    falhas.append("o manifest nao declara icone nenhum")

# ---------------------------------------------------------------------------
# 3. O service worker registra e CONTROLA?
# ---------------------------------------------------------------------------
print("\n  --- 3. o service worker ---")

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True)
    ctx = b.new_context(viewport={"width": 1400, "height": 900})
    p = ctx.new_page()
    cli = ctx.new_cdp_session(p)
    cli.send("Page.enable")

    p.goto(URL + "/#/home", wait_until="load")
    p.wait_for_timeout(9000)

    d = p.evaluate("""() => ({
      registrado: Boolean(navigator.serviceWorker),
      controlador: Boolean(navigator.serviceWorker?.controller),
      escopo: navigator.serviceWorker?.controller?.scriptURL || null,
    })""")
    print(f"    registrado .......... {d['registrado']}")
    print(f"    controla a pagina ... {d['controlador']}")
    print(f"    script .............. {d['escopo']}")
    if not d["controlador"]:
        falhas.append("o service worker nao controla a pagina — sem isso nao ha instalabilidade")

    # -----------------------------------------------------------------------
    # 4. O que o Chrome diz SOBRE O MANIFEST
    # -----------------------------------------------------------------------
    print("\n  --- 4. o que o Chrome reporta ---")
    erros_manifest = []
    try:
        r = cli.send("Page.getAppManifest")
        erros_manifest = r.get("errors") or []
        print(f"    erros de manifest ... {erros_manifest if erros_manifest else 'nenhum'}")
        if erros_manifest:
            falhas.append(f"o Chrome reporta erro de manifest: {erros_manifest}")
    except Exception as e:
        print(f"    getAppManifest falhou: {str(e)[:60]}")

    # -----------------------------------------------------------------------
    # 5. A LIMITACAO — declarada, e nao escondida
    # -----------------------------------------------------------------------
    print("\n  --- 5. a limitacao deste instrumento ---")
    try:
        r2 = cli.send("Page.getInstallabilityErrors")
        erros = r2.get("installabilityErrors") or []
        for e in erros:
            eid = e.get("errorId")
            if eid == "in-incognito":
                notas.append(
                    "o Chrome headless roda em modo ANONIMO, e PWA nao e instalavel "
                    "em anonimo — o `beforeinstallprompt` NAO dispara aqui por isso, "
                    "e nao por defeito no app")
                print("    in-incognito ........ ESPERADO — o headless e anonimo")
            else:
                print(f"    {eid} ........ erro real")
                falhas.append(f"erro de instalabilidade: {eid}")
    except Exception as e:
        notas.append(f"nao consegui ler os erros de instalabilidade: {str(e)[:60]}")

    ctx.close()
    b.close()

print("\n" + "=" * 74)
for n in notas:
    print(f"  NOTA: {n}")
if falhas:
    print("\n>>> PROBLEMA(S) VERIFICAVEIS:")
    for f in falhas:
        print(f"      - {f}")
    sys.exit(1)

print("\n>>> O QUE E VERIFICAVEL AQUI PASSA: manifest valido, icones servidos,")
print(">>> service worker controlando, e nenhum erro de manifest.")
print(">>> (o `beforeinstallprompt` exige janela com interface — nao medido aqui)")
