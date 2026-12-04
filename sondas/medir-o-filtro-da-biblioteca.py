"""O FILTRO DA BIBLIOTECA - os tres estados, medidos na tela (item 10).

O DEFEITO, medido no codigo
=============================================================================
**`app.js`, antes desta correcao:**

    const favorites = offlineOnly
      ? downloadedTracks
      : [...savedFavorites, ...downloadedTracks.filter(...)];

> ***Literalmente `curtidas` CONCATENADO com `baixadas`, numa lista so.***

**E o botao `#offline-filter` dizia "Baixadas" e so fazia liga/desliga.**
*Nao havia "Curtidas" — e por isso o operador nao achou o filtro.*

O QUE ESTA SONDA MEDE
=============================================================================
**Os TRES estados, na tela, um a um — clicando no botao a cada passo:**

    todas     -> o rotulo, o `aria-pressed`, o resumo, e a contagem de linhas
    curtidas  -> idem
    baixadas  -> idem

**A PROVA NEGATIVA:** *ela comeca em `todas` e **confere que o rotulo inicial e
"Todas"** — *se o botao ja vier com o texto errado, ela avisa.* *E ela imprime
a **contagem de linhas** em cada estado: se as tres forem iguais, **ela diz
que o filtro nao esta filtrando** — em vez de supor que funciona.*
"""

import base64
import hashlib
import json
import os
import sys
import threading
import time
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CDP = "http://127.0.0.1:9333"
PRINT = os.path.join(APP, "sondas", "biblioteca-filtro.png")

LER = (
    "(function(){"
    "  var b = document.getElementById('offline-filter');"
    "  var s = document.getElementById('library-summary');"
    "  var st = document.getElementById('source-status');"
    "  var l = document.querySelectorAll('#library-content .library-row');"
    "  var vazia = document.querySelector('#library-content .empty-state h2');"
    "  return 'rotulo=' + JSON.stringify(b ? b.textContent.trim() : null) +"
    "   ' || pressed=' + (b ? b.getAttribute('aria-pressed') : '?') +"
    "   ' || linhas=' + l.length +"
    "   ' || resumo=' + JSON.stringify(s ? s.textContent.trim() : null) +"
    "   ' || fonte=' + JSON.stringify(st ? st.textContent.trim() : null) +"
    "   ' || vazio=' + JSON.stringify(vazia ? vazia.textContent.trim() : null);"
    "})()"
)


class Cdp:
    def __init__(self, url):
        self.ws = create_connection(url, timeout=25, max_size=60 * 1024 * 1024,
                                    suppress_origin=True)
        self.n, self.resp = 0, {}
        threading.Thread(target=self._ler, daemon=True).start()

    def _ler(self):
        while True:
            try:
                m = json.loads(self.ws.recv())
            except Exception:
                return
            if "id" in m:
                self.resp[m["id"]] = m

    def cmd(self, metodo, **params):
        self.n += 1
        i = self.n
        self.ws.send(json.dumps({"id": i, "method": metodo, "params": params}))
        t0 = time.time()
        while time.time() - t0 < 12:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.03)
        return {}

    def ev(self, expr, await_p=False):
        r = self.cmd("Runtime.evaluate", expression=expr, returnByValue=True,
                     awaitPromise=await_p, userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            return "** " + str(res["exceptionDetails"].get("text"))[:70]
        return (res.get("result") or {}).get("value")

    def ok(self, tent=30):
        for _ in range(tent):
            if self.ev("1+1") == 2:
                return True
            time.sleep(0.6)
        return False


def main():
    print("=" * 78)
    print("  O FILTRO DA BIBLIOTECA - os tres estados")
    print("=" * 78)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    c.cmd("Page.enable")
    if not c.ok():
        print("  ** instrumento nao respondeu")
        return 1
    c.cmd("Page.reload", ignoreCache=True)
    if not c.ok(35):
        print("  ** o instrumento nao voltou apos o reload")
        return 1
    print("  instrumento ok")
    print()

    c.ev("location.hash = '#/library'")
    time.sleep(3)

    print("  --- o estado inicial (a prova negativa) ---")
    inicial = c.ev(LER)
    print(f"    {inicial}")
    if '"Todas"' not in str(inicial):
        print("    ** ATENCAO: o rotulo inicial nao e 'Todas' — o app pode ter")
        print("       ficado no estado de uma sessao anterior")
    print()

    contagens = []
    for passo in range(3):
        est = c.ev(LER)
        rot = "?"
        if "rotulo=" in str(est):
            rot = str(est).split("rotulo=")[1].split(" ||")[0]
        linhas = str(est).split("linhas=")[1].split(" ")[0] if "linhas=" in str(est) else "?"
        contagens.append(linhas)
        print(f"    passo {passo + 1}: {est}")
        if passo < 2:
            c.ev("document.getElementById('offline-filter').click()")
            time.sleep(1.6)
    print()

    print("  --- o veredito ---")
    iguais = len(set(contagens)) == 1
    print(f"    as contagens de linhas: {contagens}")
    if iguais:
        print("    ** AS TRES SÃO IGUAIS — o filtro NAO esta filtrando **")
        print("       (mas a biblioteca pode estar VAZIA, e ai e esperado)")
    else:
        print("    ** as contagens DIFEREM — o filtro esta agindo **")
    print()

    # **volta para 'todas' e tira o print**
    for _ in range(3):
        if '"Todas"' in str(c.ev(LER)):
            break
        c.ev("document.getElementById('offline-filter').click()")
        time.sleep(1.2)

    r = c.cmd("Page.captureScreenshot", format="png")
    d = (r.get("result") or {}).get("data")
    if d:
        png = base64.b64decode(d)
        open(PRINT, "wb").write(png)
        print(f"  print .. {len(png)} bytes  sha256={hashlib.sha256(png).hexdigest()[:16]}...")
        print(f"  arquivo  sondas\\{os.path.basename(PRINT)}")
    print()
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
