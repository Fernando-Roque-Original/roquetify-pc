"""O `require` DO `package.json` DERRUBA O PRELOAD? - agora com o contexto CERTO.

POR QUE ESTE EXPERIMENTO E DIFERENTE DO ANTERIOR
=============================================================================
**O anterior deu "A) undefined / B) object / C) undefined", e eu conclui que o
`require` era a causa.** *Mas ele nao fixava o `executionContextId`.*

**E depois eu descobri que ha DOIS contextos:**

    ctx 1  name=''                          <- a PAGINA (o app.js roda aqui)
    ctx 2  name='Electron Isolated Context' <- o ISOLADO (do preload)
    ctx 1: typeof roquetifyDesktop = object
    ctx 2: typeof roquetifyDesktop = undefined

> ***O "undefined" do experimento anterior podia ser o contexto 2 — e nao o
> `require`.*** *Um experimento de uma variavel que tinha duas.*

**Este fixa o contexto `1` em TODAS as medicoes.**

O DESENHO
=============================================================================
    A) o preload COMO ESTA      -> mede no ctx 1
    B) sem o `require`          -> mede no ctx 1
    C) restaurado (controle)    -> mede no ctx 1

**Se (A) e (C) derem `object`, o `require` NAO e a causa — e a minha correcao
foi desnecessaria.**
**Se (A) e (C) derem `undefined` e (B) der `object`, a causa esta provada.**
"""

import io
import json
import os
import shutil
import sys
import threading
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

EXPR = ("typeof window.roquetifyDesktop + ' | ' + "
        "(window.roquetifyDesktop ? Object.keys(window.roquetifyDesktop).join(',') : 'sem objeto')")


class Cdp:
    """Uma conexao, com leitor em thread - e o `cmd` NAO disputa o socket."""

    def __init__(self, url):
        self.ws = create_connection(url, timeout=25, max_size=50 * 1024 * 1024,
                                    suppress_origin=True)
        self.n = 0
        self.respostas = {}
        self.contextos = {}
        threading.Thread(target=self._ler, daemon=True).start()

    def _ler(self):
        while True:
            try:
                m = json.loads(self.ws.recv())
            except Exception:
                return
            if "id" in m:
                self.respostas[m["id"]] = m
            elif m.get("method") == "Runtime.executionContextCreated":
                c = m["params"]["context"]
                self.contextos[c["id"]] = c

    def cmd(self, metodo, **params):
        self.n += 1
        ident = self.n
        self.ws.send(json.dumps({"id": ident, "method": metodo, "params": params}))
        t0 = time.time()
        while time.time() - t0 < 10:
            if ident in self.respostas:
                return self.respostas.pop(ident)
            time.sleep(0.03)
        return {}

    def contexto_da_pagina(self):
        """O ctx cujo `name` e vazio - o da PAGINA, onde o app.js roda."""
        for cid, c in self.contextos.items():
            if not c.get("name"):
                return cid
        return None

    def avaliar_no_ctx(self, cid, expr):
        p = {"expression": expr, "returnByValue": True}
        if cid:
            p["contextId"] = cid
        r = self.cmd("Runtime.evaluate", **p)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            return "** erro: " + str(res["exceptionDetails"].get("text"))[:60]
        return (res.get("result") or {}).get("value")


def uma_medicao(rotulo):
    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos if a.get("type") == "page"), None)
    if not alvo:
        return "** sem pagina"
    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    c.cmd("Page.enable")
    time.sleep(1)
    cid = c.contexto_da_pagina()

    # **o controle, no ctx da pagina**
    if c.avaliar_no_ctx(cid, "1+1") != 2:
        return "** o instrumento nao respondeu no ctx da pagina"

    c.cmd("Page.reload", ignoreCache=True)
    time.sleep(7)
    time.sleep(0.5)   # os eventos `executionContextCreated` chegam depois

    cid = c.contexto_da_pagina()
    v = c.avaliar_no_ctx(cid, EXPR)
    # **e no outro contexto, para comparar**
    outro = next((k for k in c.contextos if k != cid), None)
    v2 = c.avaliar_no_ctx(outro, "typeof window.roquetifyDesktop") if outro else "n/a"
    c.ws.close()
    return {"pagina": f"ctx {cid}: {v}", "isolado": f"ctx {outro}: {v2}"}


def main():
    print("=" * 78)
    print("  O `require` DO `package.json` DERRUBA O PRELOAD? (contexto fixado)")
    print("=" * 78)
    print()

    original = io.open(PRELOAD, encoding="utf-8", errors="surrogateescape").read()
    shutil.copyfile(PRELOAD, PRELOAD + ".exp2")

    def passo(rotulo, conteudo):
        io.open(PRELOAD, "w", encoding="utf-8", errors="surrogateescape").write(conteudo)
        r = uma_medicao(rotulo)
        if isinstance(r, str):
            print(f"  {rotulo}: {r}")
            return None
        print(f"  --- {rotulo} ---")
        print(f"    NO CONTEXTO DA PAGINA ... {r['pagina']}")
        print(f"    no contexto isolado .... {r['isolado']}")
        print()
        return r["pagina"]

    # **A)** o estado atual (ja com a minha correcao por IPC)
    a = passo("A) como esta HOJE (versao por IPC)", original)

    # **B)** a versao ANTIGA, com o `require` de arquivo
    antigo = original.replace(
        'const versaoDoApp = ipcRenderer.invoke("roquetify:versao").catch(() => "");',
        'const { version } = require("../package.json");\nconst versaoDoApp = version;')
    if antigo == original:
        print("  ** nao consegui montar a versao antiga. Nao concluo.")
        io.open(PRELOAD, "w", encoding="utf-8", errors="surrogateescape").write(original)
        return 1
    b = passo("B) a versao ANTIGA (com o require)", antigo)

    # **C)** volta ao atual - o controle
    c = passo("C) de volta ao estado atual (controle)", original)

    print("=" * 78)
    def tem_ponte(v):
        return v is not None and "object" in str(v) and "sem objeto" not in str(v)

    if tem_ponte(a) and tem_ponte(c):
        print(">>> A CAUSA NAO ERA O `require`.")
        print(f"    *Com o `require`, a ponte apareceu? {tem_ponte(b)}*")
        print("    ** A minha correcao do preload foi sobre uma medicao de contexto")
        print("    errado — e ha uma decisao a tomar sobre mante-la ou reverte-la.**")
    elif not tem_ponte(a) and not tem_ponte(c) and tem_ponte(b):
        print(">>> A CAUSA ESTA PROVADA: o `require(\"../package.json\")`.")
    else:
        print(">>> RESULTADO MISTO. *Nao concluo — os passos nao formam padrao.*")
    print("=" * 78)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
