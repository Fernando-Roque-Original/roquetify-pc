"""AS DUAS LINHAS DO MINI PLAYER - com EXPRESSAO, e nao funcao.

A ARMADILHA EM QUE EU CAI DE NOVO
=============================================================================
    json.decoder.JSONDecodeError: Expecting value: line 1 column 1 (char 0)

**A minha expressao era `JSON.stringify((() => {...})())`** — *e o `() => {}`
devolve **Promise**, que o `returnByValue` serializa como `undefined`.*

> ***E essa e a armadilha nº 4 das sete que eu DOCUMENTEI meia hora antes.***
> *Documentar nao impede cair; **o controle `1+1` impede** — e ele passou, porque
> a armadilha nao esta no `1+1`. Ela esta na FORMA da expressao.*

**A correcao:** *uma expressao que devolve **string**, sem funcao.*

O QUE O HTML JA DISSE (e por que isto importa)
=============================================================================
    index.html:275
      <div class="player-copy">
        <strong id="player-title">Nenhuma faixa</strong>
        <span id="player-artist"></span>
      </div>

**Sao DUAS linhas, e nao tres.**

*E o `app.js` monta UMA string para o artista:*
    `playerArtist.textContent = creator + " · " + nomeDaFonte(track)`
*— "Froid · YouTube · busca direta" e **uma** linha, cortada por ellipsis.*

**A PROVA NEGATIVA:** *ela mede a LARGURA DO TEXTO (`scrollWidth`) contra a
largura da CAIXA.* *Se o texto for mais largo que a caixa, ele esta **cortado** —
e ela diz **por quanto**.*
"""

import base64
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
PRINT = os.path.join(APP, "sondas", "mini-player-linhas.png")

# **EXPRESSAO, e nao funcao** - e ela devolve tudo numa string
EXPR = (
    "'janela=' + innerWidth + 'x' + innerHeight + "
    "' | copy=' + (function(){"
    "  var c = document.querySelector('#player-dock .player-copy, .player-dock .player-copy');"
    "  if (!c) return 'AUSENTE';"
    "  var b = c.getBoundingClientRect();"
    "  return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)].join(',');"
    "})() + "
    "' | titulo=' + (function(){"
    "  var e = document.getElementById('player-title'); if (!e) return 'AUSENTE';"
    "  var b = e.getBoundingClientRect(); var p = e.parentElement.getBoundingClientRect();"
    "  return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)].join(',') +"
    "    ' txt=' + JSON.stringify((e.textContent||'').trim().slice(0,26)) +"
    "    ' scrollW=' + e.scrollWidth + ' clienteW=' + e.clientWidth +"
    "    ' cabe=' + (e.scrollWidth <= e.clientWidth + 1) +"
    "    ' dentroDoPai=' + (b.top >= p.top - 1 && b.bottom <= p.bottom + 1) +"
    "    ' visivel=' + (b.width > 0 && b.height > 0);"
    "})() + "
    "' || artista=' + (function(){"
    "  var e = document.getElementById('player-artist'); if (!e) return 'AUSENTE';"
    "  var b = e.getBoundingClientRect(); var p = e.parentElement.getBoundingClientRect();"
    "  return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)].join(',') +"
    "    ' txt=' + JSON.stringify((e.textContent||'').trim().slice(0,34)) +"
    "    ' scrollW=' + e.scrollWidth + ' clienteW=' + e.clientWidth +"
    "    ' cabe=' + (e.scrollWidth <= e.clientWidth + 1) +"
    "    ' dentroDoPai=' + (b.top >= p.top - 1 && b.bottom <= p.bottom + 1) +"
    "    ' visivel=' + (b.width > 0 && b.height > 0);"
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
    print("  AS DUAS LINHAS DO MINI PLAYER - a largura do texto contra a caixa")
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

    c.ev("(function(){ document.body.classList.add('is-mini-player');"
         " window.dispatchEvent(new Event('resize'));"
         " var d = window.roquetifyDesktop;"
         " if (d && typeof d.setMiniPlayer === 'function') { try { d.setMiniPlayer(true); } catch(e){} }"
         " return true; })()")
    time.sleep(2.5)

    v = c.ev(EXPR)
    print(f"  {v}")
    print()
    print("=" * 78)
    print("  *`cabe=False` significa texto cortado por ellipsis.*")
    print("  *`dentroDoPai=False` significa que a linha saiu do bloco de texto.*")
    print("=" * 78)

    r = c.cmd("Page.captureScreenshot", format="png")
    d = (r.get("result") or {}).get("data")
    if d:
        open(PRINT, "wb").write(base64.b64decode(d))
        print(f"  print -> sondas\\{os.path.basename(PRINT)}")
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
