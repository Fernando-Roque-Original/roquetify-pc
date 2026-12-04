"""AS TRES LINHAS DO MINI PLAYER - onde cada uma esta, e qual sumiu.

O QUE O PRINT MOSTROU (e os numeros nao)
=============================================================================
    a CAPA ....... limpa, a esquerda (ok — o texto saiu de cima dela)
    o TEXTO ...... so "busca direta" aparece
    **"Fran's Cafe" e "Froid · YouTube" NAO APARECEM**

> ***O texto saiu de cima da arte — e duas das tres linhas sairam do quadro.***

O QUE ESTA SONDA MEDE
=============================================================================
**Cada linha, separadamente:**

    #player-title       <- "Fran's Cafe"
    #player-artist      <- "Froid · YouTube · busca direta"
    o `<span>` da fonte <- "busca direta"

*E para cada uma: a posicao, o tamanho, **e se esta dentro do quadro**.*

**A PROVA NEGATIVA:** *ela compara a caixa de cada linha com a caixa do PAI
(`.player-copy`) e com a janela.* *Uma linha que existe no DOM mas esta **fora**
do pai e um defeito que "existe" nao pega.*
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

JS = """JSON.stringify((() => {
  const r = (e) => {
    if (!e) return null;
    const b = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    return { x: Math.round(b.x), y: Math.round(b.y),
             w: Math.round(b.width), h: Math.round(b.height),
             dir: Math.round(b.right), base: Math.round(b.bottom),
             display: cs.display, vis: cs.visibility, op: cs.opacity,
             overflow: cs.overflow, txt: (e.textContent || '').trim().slice(0, 30) };
  };
  const copy = document.querySelector("#player-dock .player-copy, .player-dock .player-copy");
  const linhas = [...document.querySelectorAll(
    "#player-dock .player-copy > *, .player-dock .player-copy > *")];
  const janela = { w: innerWidth, h: innerHeight };
  return {
    janela,
    copy: r(copy),
    linhas: linhas.map((e) => ({ tag: e.tagName + (e.id ? '#' + e.id : ''),
                                 id: e.id || null,
                                 caixa: r(e),
                                 // **dentro do pai?**
                                 dentroDoPai: (() => {
                                   if (!copy) return null;
                                   const p = copy.getBoundingClientRect(), b = e.getBoundingClientRect();
                                   return b.top >= p.top - 1 && b.bottom <= p.bottom + 1;
                                 })(),
                                 // **dentro da janela?**
                                 dentroDaJanela: (() => {
                                   const b = e.getBoundingClientRect();
                                   return b.top >= 0 && b.bottom <= innerHeight + 1;
                                 })(),
                                 cor: getComputedStyle(e).color }));
  };
})())"""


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
    print("  AS TRES LINHAS DO MINI PLAYER - onde cada uma esta")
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
        print("  ** instrumento nao voltou apos o reload")
        return 1
    print("  instrumento ok")
    print()

    c.ev("""(async () => {
      document.body.classList.add('is-mini-player');
      window.dispatchEvent(new Event('resize'));
      const d = window.roquetifyDesktop;
      if (d && typeof d.setMiniPlayer === 'function') { try { await d.setMiniPlayer(true); } catch {} }
      return true;
    })()""", await_p=True)
    time.sleep(2.5)

    d = json.loads(c.ev(JS))
    print(f"  janela: {d['janela']['w']}x{d['janela']['h']}")
    cp = d.get("copy")
    print(f"  `.player-copy` ... {cp}" if cp else "  `.player-copy` ** nao existe")
    print()

    print("  --- AS LINHAS ---")
    if not d.get("linhas"):
        print("    ** nenhuma linha encontrada dentro do `.player-copy`")
    for l in d["linhas"]:
        cx = l["caixa"]
        if not cx:
            print(f"    {l['tag']:24} ** nao existe")
            continue
        marcas = []
        if not l["dentroDoPai"]:
            marcas.append("FORA DO PAI")
        if not l["dentroDaJanela"]:
            marcas.append("FORA DA JANELA")
        if not (cx["w"] and cx["h"]):
            marcas.append("ZERO")
        aviso = ("   <<< " + ", ".join(marcas)) if marcas else ""
        print(f"    {l['tag']:24} y={cx['y']:>4} {cx['w']:>4}x{cx['h']:<4} "
              f"txt={cx['txt']!r}{aviso}")
    print()

    r = c.cmd("Page.captureScreenshot", format="png")
    dd = (r.get("result") or {}).get("data")
    if dd:
        open(PRINT, "wb").write(base64.b64decode(dd))
        print(f"  print -> sondas\\{os.path.basename(PRINT)}")
    print()
    print("=" * 78)
    fora = [l for l in d.get("linhas", []) if l["caixa"] and not l["dentroDoPai"]]
    if fora:
        print(f">>> {len(fora)} linha(s) FORA do `.player-copy`:")
        for l in fora:
            print(f"    {l['tag']}  y={l['caixa']['y']}")
    else:
        print(">>> todas as linhas estao dentro do `.player-copy`.")
    print("=" * 78)
    c.ws.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
