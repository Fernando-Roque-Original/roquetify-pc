"""A PONTE - o experimento de UMA variavel: o `require` do `package.json`.

O QUE EU SEI, MEDIDO
=============================================================================
    window.roquetifyDesktop .......... undefined    <- no RENDERER
    preload.cjs ...................... expoe `roquetifyDesktop` com `setMiniPlayer`
    main.mjs ......................... ipcMain.handle('roquetify:set-mini-player')
                                       preload: join(here, "preload.cjs")
                                       sandbox: true · contextIsolation: true

**A ponte esta correta nos DOIS lados e nao aparece no renderer.**

E o `preload.cjs:30` tem **um `require` de ARQUIVO**:

    const { version } = require("../package.json");

*O comentario do arquivo afirma "o `require` resolve" — **suposicao escrita como
fato**.*

O EXPERIMENTO
=============================================================================
**Uma variavel de cada vez, com resposta binaria:**

    A) o `preload.cjs` COMO ESTA          -> a ponte aparece? (o "antes")
    B) sem o `require("../package.json")` -> a ponte aparece? (isola o require)
    C) restaurado                         -> volta ao "antes" (o controle)

**Se (B) funcionar e (A) nao, a causa esta PROVADA** — e a correcao tem forma:
*a versao vem por `process.versions` ou por IPC, e nao por `require` de arquivo.*

**A PROVA NEGATIVA:** *o passo (C) restaura e a ponte VOLTA a faltar.*
*Sem ele, eu nao sei se a mudanca foi a causa — poderia ser o acaso.*

**E o reload:** *o CDP recarrega a pagina pelo `Page.reload`*, que **re-executa o
preload** — *entao eu nao preciso fechar o app entre os passos.*
"""

import io
import json
import os
import shutil
import sys
import time
import urllib.request

try:
    from websocket import create_connection
except ImportError:
    print("  ** falta o `websocket-client`")
    raise SystemExit(1)

CDP = "http://127.0.0.1:9333"
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRELOAD = os.path.join(APP, "electron", "preload.cjs")
BACKUP = os.path.join(APP, "electron", "preload.cjs.experimento")

# **a expressao NAO e funcao** - o `() => {}` devolvia Promise e vinha `undefined`
EXPR = ("typeof window.roquetifyDesktop + ' | ' + (window.roquetifyDesktop === undefined)"
        " + ' | ' + (window.roquetifyDesktop ? Object.keys(window.roquetifyDesktop).join(',')"
        " : 'sem objeto')")


class Sessao:
    def __init__(self, ws_url):
        self.ws = create_connection(ws_url, timeout=25, max_size=50 * 1024 * 1024,
                                    suppress_origin=True)
        self.n = 0

    def cmd(self, metodo, **params):
        self.n += 1
        self.ws.send(json.dumps({"id": self.n, "method": metodo, "params": params}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get("id") == self.n:
                return m

    def avaliar(self, expr):
        r = self.cmd("Runtime.evaluate", expression=expr, returnByValue=True)
        res = r.get("result") or {}
        return ((res.get("result") or {}).get("value"), res.get("exceptionDetails"))

    def recarregar(self, espera=8):
        self.cmd("Page.reload", ignoreCache=True)
        time.sleep(espera)


def acha_ws():
    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    a = next((x for x in alvos if x.get("type") == "page"), None)
    return a["webSocketDebuggerUrl"] if a else None


def testar(rotulo):
    """Recarrega e le a ponte. Devolve (texto, apareceu)."""
    ws_url = acha_ws()
    if not ws_url:
        return "** sem pagina", False
    s = Sessao(ws_url)
    s.cmd("Page.enable")
    s.cmd("Runtime.enable")
    v0, _ = s.avaliar("1+1")
    if v0 != 2:
        return "** a conexao nao devolve valor", False
    s.recarregar()
    v, exc = s.avaliar(EXPR)
    if exc:
        return f"** excecao: {str(exc.get('text'))[:80]}", False
    apareceu = v is not None and "sem objeto" not in str(v) and "undefined |" not in str(v)
    return str(v), apareceu


def main():
    print("=" * 78)
    print("  O EXPERIMENTO DE UMA VARIAVEL - o `require` do `package.json`")
    print("=" * 78)
    print()

    original = io.open(PRELOAD, encoding="utf-8", errors="surrogateescape").read()
    shutil.copyfile(PRELOAD, BACKUP)
    print(f"  backup: electron\\preload.cjs.experimento")
    print()

    # -----------------------------------------------------------------------
    # A) como esta
    # -----------------------------------------------------------------------
    print("  --- A) O `preload.cjs` COMO ESTA ---")
    a, apareceu_a = testar("A")
    print(f"    {a}")
    print(f"    a ponte apareceu? {apareceu_a}")
    print()

    # -----------------------------------------------------------------------
    # B) sem o `require` do package.json
    # -----------------------------------------------------------------------
    print("  --- B) SEM o `require(\"../package.json\")` ---")
    sem = original.replace(
        'const { version } = require("../package.json");',
        '// EXPERIMENTO: a versao vem do proprio `process.versions` — sem require de arquivo\n'
        'const version = "5.1.0";')
    if sem == original:
        print("    ** a linha nao foi encontrada. Nao mexo.")
        return 1
    io.open(PRELOAD, "w", encoding="utf-8", errors="surrogateescape").write(sem)
    b, apareceu_b = testar("B")
    print(f"    {b}")
    print(f"    a ponte apareceu? {apareceu_b}")
    print()

    # -----------------------------------------------------------------------
    # C) restaurado - o controle
    # -----------------------------------------------------------------------
    print("  --- C) RESTAURADO (o controle) ---")
    io.open(PRELOAD, "w", encoding="utf-8", errors="surrogateescape").write(original)
    c, apareceu_c = testar("C")
    print(f"    {c}")
    print(f"    a ponte apareceu? {apareceu_c}")
    print()

    # -----------------------------------------------------------------------
    # O VEREDITO
    # -----------------------------------------------------------------------
    print("=" * 78)
    if not apareceu_a and apareceu_b and not apareceu_c:
        print(">>> CAUSA PROVADA: o `require(\"../package.json\")` derruba o preload.")
        print("    ** A mudanca alterou o resultado, e o controle o devolveu. **")
        print("    *A correcao: a versao vem por `process.versions` ou por IPC — e")
        print("    nao por require de arquivo.*")
    elif apareceu_a and apareceu_b:
        print(">>> A PONTE APARECE NOS DOIS. *O `require` NAO e a causa.*")
        print("    *E entao o defeito do mini player e outro — e eu preciso medir de novo.*")
    elif not apareceu_b:
        print(">>> REMOVER O `require` NAO RESOLVEU. *A causa e outra:*")
        print("    *o mais provavel agora e o `sandbox: true` — e o custo de mexer nele")
        print("    e alto (entregaria Node ao renderer).*")
    else:
        print(">>> RESULTADO MISTO. *Nao concluo — os tres passos nao formam um padrao.*")
    print("=" * 78)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
