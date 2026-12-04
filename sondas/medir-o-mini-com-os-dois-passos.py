"""O MINI PLAYER, OS DOIS PASSOS, E A MEDICAO FINAL.

O QUE EU APRENDI A FORCA NESTA SESSAO
=============================================================================
**O mini player precisa de DOIS passos, e cada um tem a sua via:**

    1. `setMiniPlayer(true)` pela PONTE  ->  encolhe a JANELA  (o `main.mjs`)
    2. `document.body.classList.add(...)` no RENDERER  ->  poe a CLASSE

**E `b.click()` nem sempre faz os dois** — *depende do estado salvo e do
`localStorage`.*

**E ha um terceiro detalhe que me pegou:** *se a janela JA for pequena, o
`setSize` nao muda nada, e o `setMiniPlayer` "funciona" sem encolher.*

ESTA SONDA
=============================================================================
**Os dois passos, explicitos, e a conferencia de cada um:**

    1. `setMiniPlayer(true)` pela ponte   -> confere `innerWidth x innerHeight`
    2. `classList.add` + `resize`          -> confere `is-mini-player`
    3. so entao mede a imagem, o pai, e o `elementFromPoint`

**A PROVA NEGATIVA:** *ela imprime os DOIS estados, e **para** se algum falhar.*
*Medir com a classe posta e a janela grande (ou o contrario) foi o erro que me
custou seis medicoes hoje.*
"""

import io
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
        while time.time() - t0 < 15:
            if i in self.resp:
                return self.resp.pop(i)
            time.sleep(0.03)
        return {}

    def ev(self, expr, await_p=False):
        r = self.cmd("Runtime.evaluate", expression=expr, returnByValue=True,
                     awaitPromise=await_p, userGesture=True)
        res = r.get("result") or {}
        if res.get("exceptionDetails"):
            ex = res["exceptionDetails"]
            partes = [str(ex.get("text") or "")]
            if ex.get("exception"):
                partes.append(str(ex["exception"].get("description") or ""))
            return "** " + " | ".join(p for p in partes if p)[:300]
        return (res.get("result") or {}).get("value")


MEDIR = (
    "(function(){"
    "  try {"
    "    var s = [];"
    "    var img = document.querySelector('#player-dock img, .player-dock img');"
    "    var pai = img ? img.parentElement : null;"
    "    if (!img) return 'img=AUSENTE';"
    "    var b = img.getBoundingClientRect();"
    "    var c = getComputedStyle(img);"
    "    s.push('A IMAGEM: natural=' + img.naturalWidth + 'x' + img.naturalHeight +"
    "      '  desenhada=' + Math.round(b.width) + 'x' + Math.round(b.height) +"
    "      '  em(' + Math.round(b.x) + ',' + Math.round(b.y) + ')' +"
    "      '  bottom=' + Math.round(b.bottom));"
    "    s.push('  width=' + c.width + ' height=' + c.height +"
    "      ' max-h=' + c.maxHeight + ' align-self=' + c.alignSelf + ' pos=' + c.position);"
    "    if (pai) {"
    "      var cp = getComputedStyle(pai);"
    "      var bp = pai.getBoundingClientRect();"
    "      s.push('O PAI: ' + Math.round(bp.width) + 'x' + Math.round(bp.height) +"
    "        '  altura=' + cp.height +"
    "        '  rows=[' + cp.gridTemplateRows + ']  cols=[' + cp.gridTemplateColumns + ']' +"
    "        '  overflow=' + cp.overflow);"
    "    }"
    "    var t = document.getElementById('player-toggle');"
    "    if (t) {"
    "      var bt = t.getBoundingClientRect();"
    "      var cx = Math.round(bt.x + bt.width / 2), cy = Math.round(bt.y + bt.height / 2);"
    "      var quem = document.elementFromPoint(cx, cy);"
    "      s.push('O PLAY: ' + Math.round(bt.width) + 'x' + Math.round(bt.height) +"
    "        ' em(' + Math.round(bt.x) + ',' + Math.round(bt.y) + ')');"
    "      s.push('  QUEM ESTA NO CENTRO: ' + (quem ? (quem.id ? '#' + quem.id : quem.tagName) : 'nada') +"
    "        (quem === t ? '  (ELE MESMO — VISIVEL E CLICAVEL)' : '  <<< OUTRO POR CIMA'));"
    "    }"
    "    return s.join('\\n');"
    "  } catch (e) { return 'ERRO: ' + String(e).slice(0, 200); }"
    "})()"
)


def main():
    print("=" * 78)
    print("  O MINI PLAYER — os dois passos, e a medicao final")
    print("=" * 78)
    print()

    alvos = json.loads(urllib.request.urlopen(f"{CDP}/json/list", timeout=8).read())
    alvo = next((a for a in alvos
                 if a.get("type") == "page" and "sw.js" not in a.get("url", "")), None)
    if not alvo:
        print("  ** sem pagina na 9333")
        return 1

    c = Cdp(alvo["webSocketDebuggerUrl"])
    c.cmd("Runtime.enable")
    for _ in range(25):
        if c.ev("1+1") == 2:
            break
        time.sleep(0.6)
    else:
        print("  ** instrumento nao respondeu")
        return 1
    print("  instrumento ok")
    print()

    # **PASSO 1 — a ponte**
    print("  --- PASSO 1: `setMiniPlayer(true)` pela ponte (encolhe a JANELA) ---")
    r = c.ev("""(async () => {
      const d = window.roquetifyDesktop;
      if (!d || typeof d.setMiniPlayer !== 'function') return 'SEM PONTE';
      try { return 'ok: ' + JSON.stringify(await d.setMiniPlayer(true)); }
      catch (e) { return 'erro: ' + String(e).slice(0, 90); }
    })()""", await_p=True)
    print(f"    {r}")
    time.sleep(4)
    print(f"    a janela: {c.ev('innerWidth')}x{c.ev('innerHeight')}")
    print()

    # **PASSO 2 — a classe, no renderer**
    print("  --- PASSO 2: a classe, no renderer ---")
    c.ev("(function(){ document.body.classList.add('is-mini-player');"
         " window.dispatchEvent(new Event('resize')); return 1; })()")
    time.sleep(2.5)
    mini = c.ev("document.body.classList.contains('is-mini-player')")
    dataMini = c.ev("document.body.dataset.mini || '-'")
    print(f"    is-mini-player = {mini}   data-mini = {dataMini}")
    print()

    if mini is not True or c.ev("innerHeight") > 400:
        print("  ** um dos dois passos falhou — nao concluo **")
        c.ws.close()
        return 1

    print("  --- A MEDICAO, com os dois passos confirmados ---")
    for linha in str(c.ev(MEDIR)).split("\n"):
        print(f"    {linha}")
    print()
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
