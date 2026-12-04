"""QUEM CACHEIA O CSS - o servidor, o service worker, ou o navegador?

O QUE EU MEDI, E NAO ENTENDI
=============================================================================
    o SERVIDO tem o `gap` do track-actions ....... False
    o SERVIDO tem a grade `auto-fill` ............ True
    servido: 127.427 chars    local: 124.830     <- o servido e 2.597 MAIOR

**O servico entrega a grade que eu escrevi PRIMEIRO, e nao os `gap` que eu escrevi
DEPOIS.** *E o arquivo servido e MAIOR que o do disco.*

**Ler do disco nao produz um arquivo maior.** *Entao alguem esta guardando.*

AS TRES HIPOTESES, E O TESTE QUE SEPARA CADA UMA
=============================================================================
    1. o `server.mjs` guarda o arquivo EM MEMORIA no boot
    2. o SERVICE WORKER (`sw.js`) serve o `?v=89` do cache dele
    3. o NAVEGADOR guarda a resposta HTTP

**E os tres se distinguem por onde eu pergunto:**

    A) um `fetch` cru, fora do navegador      -> separa o servidor do resto
    B) o navegador, SEM service worker        -> separa o sw.js do navegador
    C) o navegador, COM service worker        -> o que o operador ve

**Se A der o arquivo novo, o servidor esta limpo, e o problema e do 2 ou do 3.**
**Se A der o arquivo VELHO, e o `server.mjs` - e ai eu sei exatamente onde olhar.**
"""

import hashlib
import io
import os
import socket
import subprocess
import sys
import urllib.request

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
LOCAL = os.path.join(APP, "styles.css")
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

# **as tres marcas que eu escrevi, em ordem cronologica:**
# a grade veio primeiro, e os dois `gap` depois
MARCAS = [
    ("a grade auto-fill 200px", "auto-fill, minmax(200px, 1fr)"),
    ("o gap do track-actions", "gap: 8px;\n  opacity: 0;"),
    ("o gap do library-view-switch", "gap: 8px;\n  padding: 3px;"),
]


def porta_aberta(porta):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


def analisar(texto):
    return {nome: (termo in texto) for nome, termo in MARCAS}


BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/")

print("=" * 78)
print("  QUEM CACHEIA O CSS - tres perguntas, tres lugares")
print("=" * 78)
print()

# ---------------------------------------------------------------------------
# 0. o DISCO - a referencia
# ---------------------------------------------------------------------------
local = io.open(LOCAL, encoding="utf-8", errors="replace").read()
print("  --- 0. o DISCO (a referencia) ---")
print(f"    {len(local)} chars   sha={hashlib.sha256(local.encode()).hexdigest()[:12]}")
for nome, tem in analisar(local).items():
    print(f"      {nome:32} {tem}")
print()

# ---------------------------------------------------------------------------
# A) o SERVIDOR, sem navegador e sem service worker
# ---------------------------------------------------------------------------
print("  --- A) o SERVIDOR, por um fetch cru (sem navegador) ---")
try:
    servido = urllib.request.urlopen(f"{BASE}/styles.css", timeout=10).read().decode("utf-8", "replace")
    print(f"    {len(servido)} chars   sha={hashlib.sha256(servido.encode()).hexdigest()[:12]}")
    for nome, tem in analisar(servido).items():
        print(f"      {nome:32} {tem}")
    print(f"    ** igual ao disco: {servido == local} **")
except Exception as e:
    print(f"    erro: {e}")
    servido = ""
print()

# ---------------------------------------------------------------------------
# B e C: o navegador, com e sem service worker
# ---------------------------------------------------------------------------
try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print("  (sem playwright - so o A rodou)")
    sys.exit(0)

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, headless=True)

    # B) SEM service worker: um contexto novo, e o `fetch` direto no navegador
    print("  --- B) o NAVEGADOR, um contexto NOVO (sem service worker registrado) ---")
    ctx = b.new_context(viewport={"width": 1400, "height": 900})
    p = ctx.new_page()
    p.goto(f"{BASE}/#/home", wait_until="load")
    p.wait_for_timeout(4000)
    sw_antes = p.evaluate("() => !!navigator.serviceWorker?.controller")
    print(f"    o service worker controla: {sw_antes}")
    d = p.evaluate("""async () => {
      const r = await fetch('/styles.css', { cache: 'no-store' });
      const t = await r.text();
      return { chars: t.length, marcas: {
        grade: t.includes('auto-fill, minmax(200px, 1fr)'),
        track: t.includes('gap: 8px;\\n  opacity: 0;'),
        switch: t.includes('gap: 8px;\\n  padding: 3px;'),
      } };
    }""")
    print(f"    {d['chars']} chars")
    for k, v in d["marcas"].items():
        print(f"      {k:10} {v}")
    registrados = p.evaluate("""async () => {
      const rs = await navigator.serviceWorker.getRegistrations();
      return rs.map(r => r.active?.scriptURL || r.scriptURL);
    }""")
    print(f"    service worker(s) registrado(s): {registrados}")
    ctx.close()
    print()

    # C) e o que a PAGINA carrega de fato - o `document.styleSheets`
    print("  --- C) o que a PAGINA carrega (o que o operador ve) ---")
    ctx = b.new_context(viewport={"width": 1400, "height": 900})
    p = ctx.new_page()
    p.goto(f"{BASE}/#/home", wait_until="load")
    p.wait_for_timeout(6000)
    d = p.evaluate("""() => {
      let regras = 0, url = null, temGap = false;
      for (const ss of document.styleSheets) {
        if (!ss.href || !ss.href.includes('styles.css')) continue;
        url = ss.href;
        try { regras = ss.cssRules.length; } catch (e) {}
        // **procura a regra do track-actions e le o gap DELA**
        for (const r of (ss.cssRules || [])) {
          if (r.selectorText === '.track-actions') {
            temGap = r.style.gap || '(sem gap)';
          }
        }
      }
      return { url, regras, gapDoTrackActions: temGap,
               linhas: [...document.styleSheets].map(s => s.href ? s.href.split('/').pop() : '(inline)') };
    }""")
    print(f"    o CSS carregado: {d['url']}")
    print(f"    {d['regras']} regras")
    print(f"    **o `gap` que o NAVEGADOR le no `.track-actions`: {d['gapDoTrackActions']}**")
    ctx.close()
    b.close()

print()
print("=" * 78)
print("  *A separa o servidor; B separa o service worker; C e o que a pessoa ve.*")
print("=" * 78)
