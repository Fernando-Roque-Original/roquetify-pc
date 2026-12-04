"""O PRINT FINAL DO MINI PLAYER - com nome NOVO, para nao sobrescrever.

POR QUE UM NOME NOVO
=============================================================================
**Eu comparei dois prints hoje e os dois eram o MESMO ARQUIVO** — *a sonda nova
sobrescreveu o anterior, e eu concluí sobre um estado lendo a imagem do outro.*

> *Os dois tinham o mesmo `sha256`. **Um hash teria denunciado em um segundo.***

**Este script:**
1. **tira o print para um nome NOVO** (`mini-player-final.png`);
2. **imprime o `sha256`** — *para eu poder comparar com os anteriores*;
3. e **mede de novo o `elementFromPoint`**, para o print e a medicao serem do
   mesmo instante.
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
PRINT = os.path.join(APP, "sondas", "mini-player-final.png")

EXPR = (
    "(function(){"
    "  function quem(x,y){var e=document.elementFromPoint(x,y);"
    "    return e ? e.tagName+(e.id?'#'+e.id:'') : 'nada';}"
    "  var t=document.getElementById('player-title'), a=document.getElementById('player-artist');"
    "  var img=document.querySelector('#player-dock img, .player-dock img');"
    "  var np=document.querySelector('#player-dock .now-playing, .player-dock .now-playing');"
    "  var s=[];"
    "  function pt(n,e){if(!e){s.push(n+'=AUSENTE');return;}"
    "    var b=e.getBoundingClientRect();"
    "    s.push(n+'=('+Math.round(b.x)+','+Math.round(b.y)+' '+Math.round(b.width)+'x'+Math.round(b.height)+')'"
    "           +' ptr='+quem(Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)));}"
    "  pt('titulo',t); pt('artista',a); pt('capa',img); pt('nowPlaying',np);"
    "  s.push('display_do_nowPlaying='+(np?getComputedStyle(np).display:'?'));"
    "  s.push('cols='+(np?getComputedStyle(np).gridTemplateColumns:'?'));"
    "  s.push('posicao_da_capa='+(img?getComputedStyle(img).position:'?'));"
    "  s.push('versoes_css='+((document.querySelector('link[href*=\"styles.css\"]')||{}).href||'').slice(-12));"
    "  return s.join(' || ');"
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
    print("  O PRINT FINAL DO MINI PLAYER")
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
    time.sleep(3)

    v = c.ev(EXPR)
    print("  --- a medicao e o print, do MESMO instante ---")
    for parte in str(v).split(" || "):
        print(f"    {parte}")
    print()

    r = c.cmd("Page.captureScreenshot", format="png")
    d = (r.get("result") or {}).get("data")
    if d:
        png = base64.b64decode(d)
        open(PRINT, "wb").write(png)
        h = hashlib.sha256(png).hexdigest()
        print(f"  print .. {len(png)} bytes")
        print(f"  sha256 . {h}")
        print(f"  arquivo  sondas\\{os.path.basename(PRINT)}")
        print()
        # **compara com os anteriores, para nao repetir o erro de hoje**
        for antigo in ("mini-player-corrigido.png", "mini-player-linhas.png",
                       "mini-player-app-real.png"):
            p = os.path.join(APP, "sondas", antigo)
            if os.path.exists(p):
                ha = hashlib.sha256(open(p, "rb").read()).hexdigest()
                igual = "** IDENTICO **" if ha == h else "diferente"
                print(f"    vs {antigo:34} {igual}")
    print()
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
