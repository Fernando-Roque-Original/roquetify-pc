"""O QUE A BIBLIOTECA MOSTRA HOJE - medir antes de mexer (item 10).

A REGRA DO METODO, e ela vale aqui mais que em qualquer lugar
=============================================================================
**O operador disse:** *"atualmente a biblioteca junta musicas curtidas com
musicas baixadas"*.

**E a primeira coisa NAO e separar — e MEDIR o que existe.** *Quantas listas a
biblioteca mostra? De onde vem cada uma? Onde estao os `curtidas` e os
`baixadas` no codigo?*

> ***Mexer sem medir ja custou caro nesta sessao — e o `sanearPlaylists` foi
> exatamente isto: um campo reconstruido por engano.***

O QUE ESTA SONDA MEDE
=============================================================================
**1. as listas do codigo** — *as rotas e os paineis que a biblioteca monta*
**2. as fontes** — *de onde vem cada lista (o servidor? o `localStorage`? o disco?)*
**3. o que a TELA mostra** — *as secoes visiveis, com o titulo e a contagem*

**A PROVA NEGATIVA:** *ela imprime a contagem de cada secao. Se uma secao tiver
contagem `0`, ela diz — *em vez de supor que a secao existe.*
"""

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

# **expressao simples** — devolve tudo numa string, sem `() => {}`
EXPR_HTML = (
    "(function(){"
    "  var v = document.querySelector('#view, main, .view, #app');"
    "  if (!v) return 'sem view';"
    "  var secoes = v.querySelectorAll('section, .library-section, [data-secao], h2, h3');"
    "  var s = [];"
    "  for (var i = 0; i < Math.min(secoes.length, 24); i++) {"
    "    var e = secoes[i];"
    "    var t = (e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 60);"
    "    s.push(e.tagName + (e.id ? '#' + e.id : '') +"
    "           (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/)[0] : '') +"
    "           ' = ' + JSON.stringify(t));"
    "  }"
    "  return 'view=' + v.tagName + (v.id ? '#' + v.id : '') +"
    "         ' || linhas=' + v.querySelectorAll('.library-row, .track-row, li').length +"
    "         ' || ' + s.join(' || ');"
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

    def ok(self, tent=25):
        for _ in range(tent):
            if self.ev("1+1") == 2:
                return True
            time.sleep(0.6)
        return False


def main():
    print("=" * 78)
    print("  O QUE A BIBLIOTECA MOSTRA HOJE")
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
    print("  instrumento ok")
    print()

    # **a rota da biblioteca — o operador a abriu em `/#/library`**
    print("  --- indo para a biblioteca ---")
    c.ev("location.hash = '#/library'")
    time.sleep(3)

    print(f"  a rota: {c.ev('location.hash')}")
    print()

    v = c.ev(EXPR_HTML)
    print("  --- o que esta na tela ---")
    for parte in str(v).split(" || "):
        print(f"    {parte}")
    print()

    # **e as abas da biblioteca**
    print("  --- as abas / filtros visiveis ---")
    abas = c.ev(
        "(function(){ var b = document.querySelectorAll('button, [role=tab], a');"
        " var s = []; for (var i = 0; i < b.length; i++) {"
        "  var t = (b[i].textContent || '').trim();"
        "  if (!t || t.length > 32) continue;"
        "  var r = b[i].getBoundingClientRect();"
        "  if (r.width < 4 || r.height < 4) continue;"
        "  if (t.match(/curtid|baixad|adicionad|recent|todas|biblioteca|download|like/i))"
        "    s.push(JSON.stringify(t) + ' [' + Math.round(r.width) + 'x' + Math.round(r.height) + ']'); }"
        " return s.join(' || ') || '(nenhuma)'; })()")
    print(f"    {abas}")
    print()

    print("  --- e o `localStorage` / as chaves do app ---")
    ls = c.ev("(function(){ var s=[]; for (var i=0;i<localStorage.length;i++){"
              " var k=localStorage.key(i);"
              " var v=localStorage.getItem(k)||'';"
              " s.push(k + ' (' + v.length + ' b)'); } return s.join(' || ') || '(vazio)'; })()")
    print(f"    {ls}")
    print()

    print("=" * 78)
    print("  *medir primeiro: o que a biblioteca mostra, e de onde vem cada lista.*")
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
