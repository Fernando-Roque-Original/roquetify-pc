"""O QUE ESTA **POR CIMA** - a pergunta que o `getBoundingClientRect` nao responde.

O QUE A MEDICAO DISSE, E O PRINT CONTRADISSE
=============================================================================
    copy .... 22,1  420x82
    titulo .. 34,31  396x22   txt="Fran's Cafe"     visivel=true  dentroDoPai=true
    artista . 34,55  396x18   txt="Froid · YouTube · busca direta"  visivel=true

    ** tudo cabe, tudo visivel, tudo dentro do pai **

**E o print mostra so "busca direta".**

> ***As duas leituras nao podem estar certas.*** *E eu preciso saber **qual** esta.*

A PERGUNTA QUE FALTAVA
=============================================================================
**O `getBoundingClientRect` devolve a CAIXA — e nao diz o que esta **por cima**.**

    document.elementFromPoint(x, y)   <- quem esta NESSE ponto, no topo da pilha

**E o teste e direto:** *no ponto medio do titulo, o navegador devolve o `<strong>`
— ou devolve a `<img>` da capa?*

    devolve o <strong>  -> o texto esta VISIVEL, e o print e que estava velho
    devolve a <img>     -> a CAPA COBRE o texto, e a minha correcao nao funcionou

**A PROVA NEGATIVA:** *ela faz o mesmo teste num ponto **fora** da capa (x=300),
e espera o `<strong>` nos dois se o texto estiver livre.*
"""

import json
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

# **expressoes simples** - sem `() => {}`
EXPR = (
    "(function(){"
    "  function quemEm(x, y) {"
    "    var e = document.elementFromPoint(x, y);"
    "    if (!e) return 'nada';"
    "    return e.tagName + (e.id ? '#' + e.id : '') +"
    "           (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/)[0] : '');"
    "  }"
    "  var t = document.getElementById('player-title');"
    "  var a = document.getElementById('player-artist');"
    "  var c = document.querySelector('#player-dock .player-copy, .player-dock .player-copy');"
    "  var img = document.querySelector('#player-dock img, .player-dock img');"
    "  var saida = [];"
    "  function ponto(nome, el) {"
    "    if (!el) { saida.push(nome + '=AUSENTE'); return; }"
    "    var b = el.getBoundingClientRect();"
    "    var mx = Math.round(b.x + b.width / 2), my = Math.round(b.y + b.height / 2);"
    "    saida.push(nome + ' meio(' + mx + ',' + my + ')=' + quemEm(mx, my));"
    "    var ex = Math.round(b.x + 20);"
    "    saida.push(nome + ' esq(' + ex + ',' + my + ')=' + quemEm(ex, my));"
    "    var dx = Math.round(b.x + b.width - 20);"
    "    saida.push(nome + ' dir(' + dx + ',' + my + ')=' + quemEm(dx, my));"
    "  }"
    "  ponto('titulo', t);"
    "  ponto('artista', a);"
    "  if (c) { var bc = c.getBoundingClientRect();"
    "    saida.push('copy z=' + getComputedStyle(c).zIndex + ' pos=' + getComputedStyle(c).position); }"
    "  if (img) { var bi = img.getBoundingClientRect();"
    "    saida.push('img x=' + Math.round(bi.x) + '..' + Math.round(bi.right) +"
    "               ' y=' + Math.round(bi.y) + '..' + Math.round(bi.bottom) +"
    "               ' z=' + getComputedStyle(img).zIndex + ' pos=' + getComputedStyle(img).position); }"
    "  return saida.join(' || ');"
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
    print("  O QUE ESTA POR CIMA - o `elementFromPoint` no meio de cada linha")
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
    print("  --- quem esta em cada ponto ---")
    for parte in str(v).split(" || "):
        print(f"    {parte}")
    print()

    print("=" * 78)
    if "titulo" in str(v):
        # **o veredito**
        titulo_meio = [p for p in str(v).split(" || ") if p.startswith("titulo meio")]
        if titulo_meio and "player-title" in titulo_meio[0]:
            print(">>> O TEXTO ESTA POR CIMA — o print e que estava velho.")
        elif titulo_meio and ("img" in titulo_meio[0]):
            print(">>> **A CAPA ESTA POR CIMA DO TEXTO** — a correcao NAO funcionou.")
        else:
            print(f">>> resultado inesperado: {titulo_meio}")
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
